// The suggestions and comments of a document only read, beside its pages: a
// card each, at the line it is on — who made it, when, what it suggests or
// says, and that it came with the file — in the document's order, pushed down
// where the one above is still in the way; each suggestion in its maker's
// colour (docxMarks.ts) and each comment's words marked. View › Comments hides
// them, folds each to a round button at its line, or shows them whole: the page
// then stands to the left of its middle, room kept for them beside it. A card
// is chosen by pressing it, or the words it is on, or by going to it in Tools ›
// Review suggested edits (ReadingReview.tsx); nothing of it is changed, a
// viewer replying to none.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EditIcon, PersonIcon } from "@leafen/shared-web/icons";
import { changeGroups, commentRanges, markChanges, noteMark, pictured, readMarks, symbolMark, type Marks, type Unseen } from "./docxMarks";
import { spokenBundle, t, type MessageKey } from "./i18n";
import { cardEdge, cardGap, CardHead, cardsApart, cardTops, madeWhen, narrowestCard, suggestedWords, widestCard, type Side } from "./marginCards";
import type { Line } from "./menus/types";
import { toastFor } from "./motion";

export type MarginWay = "hidden" | "minimized" | "expanded";
type Card = { key: string; author: string; date: string; body: ReactNode; change: boolean; anchor: () => DOMRect | null };

/** What is kept beside the page for the cards, past it: the page stands in the middle of the rest. */
export const besideRoom = 306;
/** A folded card's round button, and the room between two. */
const bubble = 32;
const bubbleBetween = 14;
const highlightName = "doc-comments";

/** The one chosen, by any part of the page: the review box going to a suggestion chooses its card. */
const choosing = new EventTarget();
export const chooseChange = (first: HTMLElement | null) => choosing.dispatchEvent(new CustomEvent("choose", { detail: first }));

/** What nothing is drawn of, by its name in the menus, as the cards beside a document edited have it (EditorMarginCards.tsx). */
const unseen: Record<Unseen, MessageKey> = { page: "insert.pageBreak", column: "insert.columnBreak", line: "margin.paragraph", field: "param.field" };
/** One side of a suggestion, as the file has it, whole where a page ends in it: its words, and the notes and pictures among them, or else what nothing is drawn of. */
function sideOf(parts: HTMLElement[], marks: Marks): Side | undefined {
  if (!parts.length) return undefined;
  // What is written in a note is told with its number.
  const own = parts.filter((part) => part.dataset.within === undefined).map((part) => ({ part, held: marks.changes[Number(part.dataset.change)] }));
  const said = own.map(({ part, held }) => (held?.unseen && held.unseen !== "field" ? "\n" : !held || held.text.includes(symbolMark) ? part.textContent ?? "" : held.text.replaceAll(noteMark, "")));
  const { row } = parts[0].dataset;
  const words = (row ? said.filter((one) => one.trim()).join(" ") : said.join("")).replace(/^\n+|\n+$/gu, "");
  const things = own.flatMap(({ part, held }) => [...(held?.notes ?? []).map(({ kind, text }) => ({ name: t(`insert.${kind}`), words: text })), ...(pictured(part) ? [{ name: t("insert.image") }] : [])]);
  if (words.trim() || things.length) return { words, things };
  const nothing = (["field", "page", "column", "line"] as const).find((one) => own.some(({ held }) => held?.unseen === one));
  return { words: nothing ? "" : words, things: nothing ? [{ name: t(row ? "insert.table" : unseen[nothing]) }] : [], slight: nothing !== "field" };
}
/** A suggestion's card words: what it puts in, takes out, or what it replaces with what. */
function suggested(parts: HTMLElement[], marks: Marks): ReactNode {
  const [put, taken] = ["INS", "DEL"].map((side) => sideOf(parts.filter(({ tagName }) => tagName === side), marks));
  return suggestedWords({ put, taken });
}

/** `root` the document read once the light view has drawn it. */
export function useReadingMargin({ root: drawnRoot, bytes }: { root: HTMLElement | null; bytes: () => Uint8Array | null }) {
  const on = Boolean(drawnRoot);
  const language = spokenBundle() || "en";
  const [way, setWay] = useState<MarginWay>("expanded");
  const [marks, setMarks] = useState<Marks | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [told, setTold] = useState<{ at: number; was: MarginWay } | null>(null);
  const [holder, setHolder] = useState<HTMLElement | null>(null);
  const ranges = useRef<(Range | null)[]>([]);
  const groups = useRef<HTMLElement[][]>([]);
  const state = useRef({ way });
  state.current = { way };
  useEffect(() => {
    const file = on ? bytes() : null;
    // One resolved has no card, as in the editor.
    if (file) void readMarks(file).then((all) => setMarks({ ...all, comments: all.comments.filter(({ resolved }) => !resolved) }), () => setMarks(null));
  }, [on, bytes]);
  // The cards of what is drawn, read again as the light view draws or cuts its pages anew.
  useEffect(() => {
    const root = marks ? drawnRoot : null;
    if (!root || !marks) return;
    const box = document.createElement("div");
    // Its words are the screen's, in a file's page that reads as the file does (read.ts asTheFileReads).
    Object.assign(box, { className: "doc-margin", dir: document.documentElement.dir });
    let asked = 0;
    const read = () => {
      if (!root.querySelector("section.docx")) return;
      if (!box.isConnected) root.append(box);
      markChanges(root, marks);
      groups.current = changeGroups(root);
      ranges.current = commentRanges(root, marks.comments);
      const made: Card[] = groups.current.map((parts, index) => ({
        key: `s${index}`, author: parts[0].dataset.author ?? "", change: true, body: suggested(parts, marks),
        date: marks.changes[Number(parts[0].dataset.change)]?.date ?? "", anchor: () => parts.find((part) => part.getClientRects().length)?.getBoundingClientRect() ?? null,
      }));
      marks.comments.forEach((comment, index) => {
        const range = ranges.current[index];
        if (range) made.push({ key: `c${comment.id}`, author: comment.author, date: comment.date, body: comment.text, change: false, anchor: () => range.getBoundingClientRect() });
      });
      // In the order they stand: by their lines, and along a line.
      const where = (card: Card) => card.anchor() ?? new DOMRect();
      const order = (one: DOMRect, other: DOMRect) => (Math.abs(one.top - other.top) > 4 ? one.top - other.top : one.left - other.left);
      setCards(made.sort((one, other) => order(where(one), where(other))));
    };
    const again = () => (window.cancelAnimationFrame(asked), (asked = window.requestAnimationFrame(read)));
    const drawn = new MutationObserver((records) => records.some(({ target }) => !box.contains(target) && !(target as Element).closest?.(".part-comments")) && again());
    drawn.observe(root, { childList: true, subtree: true });
    setHolder(box);
    read();
    return () => {
      drawn.disconnect();
      window.cancelAnimationFrame(asked);
      box.remove();
      setHolder(null);
      setCards([]);
    };
  }, [drawnRoot, marks]);
  // Each comment's words marked while the comments show.
  useEffect(() => {
    const marked = "highlights" in CSS && typeof Highlight === "function";
    if (!marked || way === "hidden" || !cards.length) return;
    CSS.highlights.set(highlightName, new Highlight(...ranges.current.filter((range): range is Range => Boolean(range))));
    return () => void CSS.highlights.delete(highlightName);
  }, [way, cards]);
  useEffect(() => {
    drawnRoot?.classList.toggle("comments-hidden", way === "hidden");
    return () => drawnRoot?.classList.remove("comments-hidden");
  }, [drawnRoot, way]);
  // The cards at their lines, each below the one before, the one chosen at its own line and those before it above it.
  const stand = useCallback(() => {
    const root = drawnRoot;
    if (!root || !holder) return;
    const pages = [...root.querySelectorAll<HTMLElement>("section.docx")];
    const frame = root.getBoundingClientRect();
    const right = Math.max(0, ...pages.map((page) => page.getBoundingClientRect().right)) - frame.left + root.scrollLeft;
    const left = right + cardGap;
    const width = Math.min(widestCard, Math.max(narrowestCard, root.clientWidth - left - cardEdge));
    const shown = [...holder.children] as HTMLElement[];
    const at = cards.map((card) => card.anchor());
    const lines = at.map((place, index) => (place ?? at.slice(0, index).filter(Boolean).at(-1))?.top ?? frame.top).map((top) => top - frame.top + root.scrollTop);
    // One whose words aren't shown, as a header's with the print layout off, isn't either.
    shown.forEach((card, index) => (card.style.display = at[index] ? "" : "none"));
    const folded = state.current.way === "minimized";
    const height = (index: number) => (!at[index] ? 0 : folded && cards[index].key !== chosen ? bubble : shown[index]?.offsetHeight ?? 0);
    const tops = cardTops(lines, cards.map((_, index) => height(index)), cards.findIndex((card) => card.key === chosen), folded ? bubbleBetween : cardsApart);
    shown.forEach((card, index) => {
      card.style.insetBlockStart = `${tops[index] ?? 0}px`;
      card.style.left = `${left}px`;
      if (!card.classList.contains("margin-bubble")) card.style.inlineSize = `${width}px`;
    });
  }, [drawnRoot, holder, cards, chosen]);
  useLayoutEffect(stand, [stand, way]);
  // The words a card is on mark it chosen; pressing elsewhere in the page lets it go.
  useEffect(() => {
    const root = drawnRoot;
    if (!root) return;
    const pick = (first: HTMLElement | null) => {
      const index = first ? groups.current.findIndex((parts) => parts.includes(first)) : -1;
      setChosen(index >= 0 ? `s${index}` : null);
    };
    const pressed = (event: MouseEvent) => {
      if (holder?.contains(event.target as Node)) return;
      const change = (event.target as Element).closest?.<HTMLElement>("ins[data-change], del[data-change]");
      if (change) return pick(groups.current.find((parts) => parts.some((part) => part === change || part.dataset.change === change.dataset.change))?.[0] ?? null);
      const caret = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      const index = caret ? ranges.current.findIndex((range) => range?.isPointInRange(caret.startContainer, caret.startOffset)) : -1;
      setChosen(index >= 0 && marks ? `c${marks.comments[index].id}` : null);
    };
    const chosenBy = (event: Event) => pick((event as CustomEvent<HTMLElement | null>).detail);
    root.addEventListener("click", pressed);
    choosing.addEventListener("choose", chosenBy);
    return () => (root.removeEventListener("click", pressed), choosing.removeEventListener("choose", chosenBy));
  }, [drawnRoot, holder, marks]);
  // The words of the suggestion chosen marked.
  useEffect(() => {
    const index = chosen?.startsWith("s") ? Number(chosen.slice(1)) : -1;
    const parts = groups.current[index] ?? [];
    for (const part of parts) part.classList.add("change-chosen");
    return () => parts.forEach((part) => part.classList.remove("change-chosen"));
  }, [chosen, cards]);
  useEffect(() => {
    if (!told) return;
    const timer = window.setTimeout(() => setTold(null), toastFor);
    return () => window.clearTimeout(timer);
  }, [told]);
  const show = useCallback((next: MarginWay) => {
    const was = state.current.way;
    setWay(next);
    setTold(next === "hidden" && was !== "hidden" ? { at: Date.now(), was } : null);
  }, []);
  const lines = useMemo((): Line[] => [
    { label: "view.hideComments", keys: "Mod+Alt+Shift+J", on: () => state.current.way === "hidden", do: () => show("hidden") },
    { label: "view.minimizeComments", keys: "Mod+Alt+Shift+W Mod+Alt+Shift+M", on: () => state.current.way === "minimized", do: () => show("minimized") },
    { label: "menu.expandComments", keys: "Mod+Alt+Shift+W Mod+Alt+Shift+E", on: () => state.current.way === "expanded", do: () => show("expanded") },
  ], [show]);
  // In no span, paragraph or table: the file's own drawing sets how those read all through the page it is in, the cards too.
  const drawnCards = way === "hidden" ? [] : cards.map((card) => {
    const folded = way === "minimized" && card.key !== chosen;
    const said = t(card.change ? "margin.suggestionBy" : "margin.commentBy", { name: card.author });
    if (folded) return (
      <button key={card.key} type="button" className="margin-bubble" aria-label={said} title={said} onClick={() => setChosen(card.key)}>
        {card.change ? <EditIcon size={18} /> : <PersonIcon size={18} />}
      </button>
    );
    return (
      <div key={card.key} className={`margin-card${card.key === chosen ? " chosen" : ""}`} role="group" aria-label={said} onClick={() => setChosen(card.key)}>
        <CardHead author={card.author} when={madeWhen(card.date, language)} />
        <div data-own-words={card.change ? undefined : ""} className={card.change ? "margin-card-said suggestion" : "margin-card-said"}>{card.body}</div>
        <div className="margin-card-from">{t("margin.imported")}</div>
      </div>
    );
  });
  const node = (
    <>
      {holder && createPortal(drawnCards, holder)}
      {told && (
        <div key={told.at} className="toast mode-toast" role="status">
          {t("margin.hidden")}
          <button type="button" onClick={() => show(told.was)}>{t("menu.undo")}</button>
        </div>
      )}
    </>
  );
  return { way, lines, node, stand, beside: way !== "hidden" && cards.length > 0 ? besideRoom : 0 };
}

