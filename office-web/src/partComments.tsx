// The drive's comments on parts of a file read — words of a document, a deck or a Hangul file, or a part of a page the
// server draws —, one with those of the drive's preview: the same anchor, found by the same rules (shared-web
// commentParts.ts, commentStanding.ts). Each part is marked over the page, and a press on it opens its card beside the
// file (CommentsPanel.tsx), whose own press goes to the part. Words selected by one who may comment have a button at
// their page's edge, and are what the next comment is on however it is asked for: by that, the menus, the keys or the
// head's button. Nothing of the file is changed. A sheet's cells aren't picked for one, here nor in the preview.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { boxesOf, numberPages, pagesOf, partUnder, regionsIn, type Box, type Picked } from "@leafen/shared-web/commentParts";
import { useStanding, type Standing } from "@leafen/shared-web/commentStanding";
import { useFileComments, type Comment } from "./fileComments";
import { t } from "./i18n";
import { ToolMark } from "./menus/icons";
import "./part-comments.css";

/** What lays a document read out otherwise than its pages are, by the person's own choice (reading-doc.css). */
const FLOWED = ["compact", "marks", "changes-accepted", "changes-rejected"];
const none: Comment[] = [];
const unmarked = new Map<string, Box[]>();
/** The least between the button at the page's edge and the window's. */
const edge = 28;
/** What a person moves in the file by: a part being gone to isn't, past it. */
const theirs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** What CommentsPanel.tsx is given of them. */
export type PartComments = {
  /** How each stands to the version drawn. */
  standing: Map<string, Standing>;
  chosen: string | null;
  /** Goes to a comment's part. */
  go: (id: string) => void;
  /** What the comment being written is on, null for the whole file. */
  draft: Picked | null;
  letGo: () => void;
  pages: () => number;
  /** The comment on it is on its way, and was made, or wasn't: `done` tells. */
  sent: (part: Picked, done: Promise<string>) => void;
  /** The comments are put away; what the one being written is on stays with its words, where it is `begun`. */
  close: (begun: boolean) => void;
};

/** Reads the pages as they are laid out as printed, as every other screen of them has them. */
function asPages<T>(drawing: HTMLElement, read: () => T): T {
  const flowed = FLOWED.filter((name) => drawing.classList.contains(name)), top = drawing.scrollTop;
  drawing.classList.remove(...flowed);
  const found = read();
  drawing.classList.add(...flowed);
  if (flowed.length) drawing.scrollTop = top;
  return found;
}

/** The words selected in the pages drawn. */
function selectedIn(drawing: HTMLElement | null): { range: Range; words: string } | null {
  const selection = window.getSelection();
  if (!drawing || !selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!drawing.contains(range.startContainer) || !drawing.contains(range.endContainer)) return null;
  // The cards beside a document's pages are over the same drawing.
  if ([range.startContainer, range.endContainer].some((at) => (at instanceof Element ? at : at.parentElement)?.closest(".doc-margin"))) return null;
  const words = selection.toString().trim();
  return words ? { range: range.cloneRange(), words } : null;
}

/** `on`: the file is read; `version`: the one drawn; `open`: shows the comments beside it, `write` with the caret in a new one. */
export function usePartComments({ fileId, on, root, version, mayComment, open }: {
  fileId: string; on: boolean; root: RefObject<HTMLElement | null>; version: () => string | undefined; mayComment: boolean; open: (write?: boolean) => void;
}): { parts: PartComments | null; over: ReactNode; begin: () => boolean; /** Shows the comments, a new one begun on the words selected. */ comment: (write?: boolean) => void } {
  const { comments, read } = useFileComments(on ? fileId : null);
  const [at, setAt] = useState<{ drawn: number; version?: string; flowed: boolean; seen: boolean }>({ drawn: 0, flowed: false, seen: false });
  const [holder, setHolder] = useState<HTMLElement | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Picked | null>(null);
  const [going, setGoing] = useState<Picked | null>(null);
  const [selected, setSelected] = useState<ReturnType<typeof selectedIn>>(null);
  const [marks, setMarks] = useState(unmarked);
  const now = useRef({ version, selected, marks, mayComment, open });
  now.current = { version, selected, marks, mayComment, open };
  // Its pages numbered and measured as they are drawn, drawn anew and laid out otherwise.
  useEffect(() => {
    const drawing = on ? root.current : null;
    if (!drawing) return;
    const holder = Object.assign(document.createElement("span"), { className: "part-comments" });
    const sized = new ResizeObserver(() => again()), sizes = new WeakSet<Element>();
    let asked = 0;
    const read = () => {
      asked = 0;
      const seen = drawing.classList.contains("seen");
      if (!seen && !numberPages(drawing).length) return;
      if (!holder.isConnected) drawing.append(holder);
      for (const part of [drawing, ...drawing.children]) if (part !== holder && !sizes.has(part)) (sizes.add(part), sized.observe(part));
      setAt((was) => ({ drawn: was.drawn + 1, version: now.current.version(), flowed: FLOWED.some((name) => drawing.classList.contains(name)), seen }));
    };
    const again = () => void (asked ||= requestAnimationFrame(read));
    const moved = new MutationObserver((records) => records.some(({ target }) => !holder.contains(target)) && again());
    moved.observe(drawing, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    document.fonts.addEventListener("loadingdone", again);
    setHolder(holder);
    read();
    return () => {
      cancelAnimationFrame(asked);
      moved.disconnect();
      sized.disconnect();
      document.fonts.removeEventListener("loadingdone", again);
      holder.remove();
      setHolder(null);
      setSelected(null);
    };
  }, [on, root]);
  const shown = (comments ?? none).filter((comment) => !comment.resolved || comment.id === chosen);
  const shownNow = useRef(shown);
  if (JSON.stringify(shownNow.current) !== JSON.stringify(shown)) shownNow.current = shown;
  const standing = useStanding({ comments: shownNow.current, draft: draft ?? going, version: at.version, doc: root, words: !at.seen, pdf: null, drawn: at.drawn, flowed: at.flowed });
  useLayoutEffect(() => {
    const drawing = root.current;
    const next = new Map<string, Box[]>();
    if (drawing && holder) for (const [id, { regions, sought }] of standing) {
      const fine = (value: number) => Math.round(value * 100) / 100;
      const boxes = sought ? [] : boxesOf(drawing, regions).filter(({ width }) => width > 0)
        .map((box) => ({ left: fine(box.left + drawing.scrollLeft), top: fine(box.top + drawing.scrollTop), width: fine(box.width), height: fine(box.height) }));
      if (boxes.length) next.set(id, boxes);
    }
    setMarks((was) => (JSON.stringify([...was]) === JSON.stringify([...next]) ? was : next));
  }, [standing, at, holder, root]);
  // The words selected, once a press lets go of them. Those there as a press begins are held for what it asks for, which
  // may take them away as it comes down; a key asks for those there now.
  const held = useRef<typeof selected>(null);
  useEffect(() => {
    if (!holder || !mayComment) return;
    let [down, asked] = [false, 0];
    const look = () => {
      if (!down) asked ||= requestAnimationFrame(() => ((asked = 0), setSelected(selectedIn(root.current))));
    };
    const pressed = () => ((down = true), (held.current = now.current.selected));
    const letGo = () => ((down = false), look());
    const typed = () => void (held.current = null);
    document.addEventListener("selectionchange", look);
    window.addEventListener("keydown", typed, true);
    window.addEventListener("pointerdown", pressed, true);
    for (const end of ["pointerup", "pointercancel"]) window.addEventListener(end, letGo, true);
    return () => {
      cancelAnimationFrame(asked);
      document.removeEventListener("selectionchange", look);
      window.removeEventListener("keydown", typed, true);
      window.removeEventListener("pointerdown", pressed, true);
      for (const end of ["pointerup", "pointercancel"]) window.removeEventListener(end, letGo, true);
      setSelected(null);
    };
  }, [holder, mayComment, root]);
  /** Begins a comment on the words selected, where some are; answers whether it did. */
  const begin = useCallback((): boolean => {
    const drawing = root.current, from = selectedIn(drawing) ?? now.current.selected ?? held.current;
    if (!drawing || !from || !now.current.mayComment) return false;
    const found = asPages(drawing, () => regionsIn(drawing, from.range, from.words));
    held.current = null;
    setSelected(null);
    if (!found) return false;
    setDraft({ ...found, version: now.current.version() });
    setChosen(null);
    window.getSelection()?.removeAllRanges();
    now.current.open(true);
    return true;
  }, [root]);
  const comment = useCallback((write?: boolean) => void ((write && begin()) || now.current.open(write)), [begin]);
  // The part or the card of the one opened comes into sight, again as its page is drawn, till the person moves.
  const wanted = useRef<{ id: string; to: "part" | "card" } | null>(null);
  useEffect(() => {
    const letGo = () => void (wanted.current = null);
    theirs.forEach((kind) => window.addEventListener(kind, letGo, { capture: true, passive: true }));
    return () => theirs.forEach((kind) => window.removeEventListener(kind, letGo, true));
  }, []);
  useEffect(() => {
    const { id, to } = wanted.current ?? {};
    if (!id) return;
    if (to === "card") return void document.querySelector(`.comment[data-comment="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
    const mark = holder?.querySelector(`[data-part="${CSS.escape(id)}"]`), room = root.current?.getBoundingClientRect();
    if (!mark || !room) return;
    const { top, bottom } = mark.getBoundingClientRect();
    if (top < room.top || bottom > Math.min(room.bottom, window.innerHeight)) mark.scrollIntoView({ block: "center", inline: "nearest" });
  });
  const go = useCallback((id: string) => ((wanted.current = { id, to: "part" }), setChosen(id)), []);
  // A press in the pages opens the comment on what it is on, but one that selects words or is on a link there.
  useEffect(() => {
    const drawing = holder ? root.current : null;
    if (!drawing) return;
    let from = { x: 0, y: 0 };
    const down = ({ clientX: x, clientY: y }: PointerEvent) => (from = { x, y });
    const press = (event: MouseEvent) => {
      const { clientX: x, clientY: y, target } = event;
      if (event.shiftKey || Math.hypot(x - from.x, y - from.y) > 4 || (target as Element).closest("a, button, input, .doc-margin")) return;
      const box = drawing.getBoundingClientRect();
      const id = partUnder([...now.current.marks].filter(([key]) => key !== "draft"), x - box.left + drawing.scrollLeft, y - box.top + drawing.scrollTop);
      setChosen(id);
      if (!id) return;
      wanted.current = { id, to: "card" };
      now.current.open();
    };
    drawing.addEventListener("pointerdown", down);
    drawing.addEventListener("click", press);
    return () => (drawing.removeEventListener("pointerdown", down), drawing.removeEventListener("click", press));
  }, [holder, root]);
  const sent = useCallback((part: Picked, done: Promise<string>) => {
    setDraft(null);
    setGoing(part);
    void done.then(async (id) => (await read().catch(() => undefined), (wanted.current = { id, to: "card" }), setChosen(id)), () => setDraft((begun) => begun ?? part)).finally(() => setGoing(null));
  }, [read]);
  const letGo = useCallback(() => setDraft(null), []);
  const close = useCallback((begun: boolean) => {
    if (!begun) setDraft(null);
    setChosen(null);
  }, []);
  const drawing = root.current;
  /** Where the button stands: at the edge the page ends at, level with the words, in what is seen of the pages. */
  const stands = () => {
    if (!selected || !drawing) return null;
    const words = selected.range.getBoundingClientRect(), room = drawing.getBoundingClientRect();
    if (!words.width && !words.height) return null;
    const down = Math.max(room.top + edge, Math.min(room.bottom - edge, words.top + words.height / 2));
    const page = pagesOf(drawing).map((one) => one.getBoundingClientRect()).find((one) => one.bottom > down);
    if (!page) return null;
    const over = document.documentElement.dir === "rtl" ? page.left : page.right;
    const across = Math.max(room.left + edge, Math.min(room.left + drawing.clientWidth - edge, over));
    return { left: across - room.left + drawing.scrollLeft, top: down - room.top + drawing.scrollTop };
  };
  const place = stands();
  const over = holder && createPortal(<>
    <span aria-hidden="true">
      {[...marks].flatMap(([id, boxes]) => boxes.map((box, index) => (
        <i key={`${id} ${index}`} data-part={id} className={`${at.seen ? "area" : "words"}${id === chosen || id === "draft" ? " on" : ""}`} style={box} />
      )))}
    </span>
    {place && mayComment && (
      <button type="button" className="part-comment-add" style={place} aria-label={t("tool.addComment")} title={t("tool.addComment")}
        onPointerDown={(event) => event.preventDefault()} onClick={begin}><ToolMark name="comment" /></button>
    )}
  </>, holder);
  const pages = useCallback(() => (root.current ? pagesOf(root.current).length : 0), [root]);
  return { parts: on ? { standing, chosen, go, draft, letGo, pages, sent, close } : null, over, begin, comment };
}
