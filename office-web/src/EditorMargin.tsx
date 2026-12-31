// The comments and suggestions of a document edited, beside its pages: a card each at the line it is on, as beside one
// read (ReadingMargin.tsx), in place of the cards the word processor draws, which it is asked not to (pageRow.ts) — it
// has none for what is suggested, its comments' own say what was done to them in part, and one being written was in the
// document already. What they are of and where is asked of it as the person has typed or pressed something
// (documentMarks.ts), and the cards go along with the pages as those move (menus/pagesShown.ts). The one the caret is in
// is chosen, or the one pressed. A comment resolved has no card: the word processor's own list of all of them
// (View › Comments › Show all comments) opens it again.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { useWhose } from "./commentWriters";
import { clockTimes, documentMarks, marksAreDone, samePlace, settleSuggestion, toThread, type DocumentMarks, type Placed, type Thread } from "./documentMarks";
import { scrollBy } from "./docPlace";
import { useDraft, useGoesIn } from "./drafts";
import { NewCard, SuggestionCard, ThreadCard, type Did } from "./EditorMarginCards";
import type { EngineControl } from "./engine";
import { drawn, type Call } from "./engineCalls";
import { spokenBundle, t } from "./i18n";
import { keysWait } from "./held";
import { keysToDocument } from "./keysBack";
import { cardsApart, cardTops, madeWhen } from "./marginCards";
import { commentsMayCome } from "./menus/pageClear";
import { usePagesShown, type Shown } from "./menus/pagesShown";
import type { Here } from "./menus/types";
import { chosenNow, commentsAsked, sendComment, takeOutEmpty, type On } from "./newComment";
import { cardsPast } from "./pagePlace";
import { cardsBeside } from "./pageRow";
import { Said } from "./refusals";
import { keepsTheirs, seenAs, type Seen } from "./theirComments";
import "./editor-margin.css";

/** A page's point on the screen at 100%. */
const pixels = 4 / 3;
/** Between two pages, till two have been seen one under the other. */
const pagesApart = 18;
/** How long there has to be no card before the page stands without them: one written over another suggestion is gone for a moment. */
const goneFor = 200;
/** How long the cards may take to have moved once the document is scrolled. */
const movesIn = 1000;
/** Lines this near one another are one, along which the cards are in the order of their words. */
const oneLine = 4;

/** The pages' heights as seen, at 100%, one not seen yet as high as the last that was; and what is between two. */
type Heights = { of: Map<number, number>; last: number; apart: number };
function topOf(page: number, zoom: number, { of, last, apart }: Heights): number {
  let top = 0;
  for (let before = 0; before < page; before += 1) top += (of.get(before) ?? last) * zoom + apart;
  return top;
}

/** `at` is null for a comment just begun, till the engine has told where the words it is on are. */
type Card = { key: string; at: Placed | null };
/** `opening` till it was seen in its place. */
type Draft = { on: Promise<On>; at: Placed | null; opening: boolean; words: string };

/** The cards over the engine's canvas past its pages, each at its line; they are drawn by whoever has them, and only moved here as the pages are. */
function Beside({ control, cards, chosen, rulers, zoom, children }: { control: EngineControl; cards: Card[]; chosen: string | null; rulers: boolean; zoom: unknown; children: ReactNode }) {
  const stage = document.querySelector<HTMLElement>(".office-stage");
  const shown = usePagesShown({ control, on: cards.length > 0, rulers, zoom, again: cards });
  const box = useRef<HTMLDivElement>(null);
  const heights = useRef<Heights>({ of: new Map(), last: 1123, apart: pagesApart });
  const seen = shown?.pages.size ? shown : null;
  const { left, width } = seen ? cardsPast(Math.max(...[...seen.pages.values()].map(([from, , wide]) => from + wide)), seen.view[0] + seen.view[2]) : { left: 0, width: 0 };
  // The pages' heights are learnt as they come in sight.
  const learnt = useMemo(() => (seen ? learn(heights.current, seen) : ""), [seen]);
  const stand = useCallback(() => {
    if (!box.current || !seen) return;
    const placed = cards.flatMap(({ key, at }) => (at ? [{ key, at }] : []));
    const nodes = placed.map(({ key }) => box.current!.querySelector<HTMLElement>(`[data-card="${CSS.escape(key)}"]`));
    const lines = placed.map(({ at }) => topOf(at.page, seen.zoom, heights.current) + at.y * pixels * seen.zoom);
    const tops = cardTops(lines, nodes.map((node) => node?.offsetHeight ?? 0), placed.findIndex(({ key }) => key === chosen), cardsApart);
    nodes.forEach((node, index) => node && (node.style.insetBlockStart = `${tops[index]}px`));
  }, [cards, chosen, seen?.zoom, learnt, Boolean(seen)]); // eslint-disable-line react-hooks/exhaustive-deps
  // A card grows as it is written in, or chosen: where they stand is worked out as they are drawn now.
  const latest = useRef(stand);
  useLayoutEffect(() => {
    latest.current = stand;
    stand();
  }, [stand, width, children]);
  useEffect(() => {
    if (!box.current) return;
    const grown = new ResizeObserver(() => latest.current());
    for (const card of box.current.children) grown.observe(card);
    return () => grown.disconnect();
  }, [children]);
  // The wheel over a card is the document's, but in a box that has more than it shows.
  const over = Boolean(seen && stage && cards.length);
  useEffect(() => {
    const cardsBox = box.current;
    if (!cardsBox || !over) return;
    const wheel = (event: WheelEvent) => {
      const field = (event.target as Element).closest("textarea");
      if (field && field.scrollHeight > field.clientHeight + 1) return;
      event.preventDefault();
      event.stopPropagation();
      // The engine hears of a mouse only over what is its own there: the cards are out of its way while it is told.
      cardsBox.style.pointerEvents = "none";
      stage?.querySelector("canvas:not([hidden])")?.dispatchEvent(new WheelEvent("wheel", event));
      cardsBox.style.pointerEvents = "";
    };
    cardsBox.addEventListener("wheel", wheel, { passive: false });
    return () => cardsBox.removeEventListener("wheel", wheel);
  }, [over, stage]);
  // What is written in a card scrolled away from brings it in sight again, as a browser does with a box of its own: the engine is what scrolls these.
  useEffect(() => {
    const cardsBox = box.current;
    if (!cardsBox || !over) return;
    let coming = false;
    const written = async ({ target }: Event) => {
      const [on, view] = [target as Element, cardsBox.parentElement!].map((one) => one.getBoundingClientRect());
      if (coming || (on.top >= view.top && on.bottom <= view.bottom)) return;
      coming = true;
      await scrollBy(control, view.top + view.height / 2 - on.top - on.height / 2).catch(() => undefined);
      // Asked again before it has moved, it went as far once more.
      for (const end = Date.now() + movesIn; Math.abs((target as Element).getBoundingClientRect().top - on.top) < 1 && Date.now() < end;) await drawn();
      coming = false;
    };
    cardsBox.addEventListener("input", written);
    return () => cardsBox.removeEventListener("input", written);
  }, [over, control]);
  // One being written has the keys before anything is known of its place, and keeps its box whatever the engine shows meanwhile.
  if (!stage || !(over || cards.some(({ key }) => key === "new"))) return null;
  const [viewLeft, viewTop, viewWidth, viewHeight] = seen?.view ?? [0, 0, 0, 0];
  const [first, place] = [...(seen?.pages ?? [])][0] ?? [0, null];
  const down = seen && place ? place[1] - viewTop - topOf(first, seen.zoom, heights.current) : 0;
  return createPortal(
    <div className={`editor-margin${seen ? "" : " unplaced"}`} style={{ transform: `translate(${viewLeft}px, ${viewTop}px)`, inlineSize: viewWidth, blockSize: viewHeight }}>
      {/* Its words are the screen's, over pages laid out from the left whichever way it reads. */}
      <div ref={box} className="doc-margin" dir={document.documentElement.dir}
        style={{ transform: `translate(${left - viewLeft}px, ${down}px)`, "--card": `${width}px` } as React.CSSProperties}>{children}</div>
    </div>, stage);
}

/** Takes in the heights of the pages in sight; answers what tells them from other heights. */
function learn(heights: Heights, { pages, zoom }: Shown): string {
  const all = [...pages];
  all.forEach(([page, [, top, , height]], n) => {
    heights.of.set(page, height / zoom);
    heights.last = height / zoom;
    const next = all[n + 1];
    if (next && next[0] === page + 1 && next[1][1] > top) heights.apart = next[1][1] - top - height;
  });
  return `${heights.last.toFixed(1)} ${heights.apart.toFixed(1)} ${[...heights.of].filter(([, height]) => Math.abs(height - heights.last) > 0.5).join(" ")}`;
}

/** `off` while something else is shown over the document; `ran` has the page look again where the person is, once something was done to it. */
export function EditorMargin({ control, here, bytes, off, ran, onFailed }: {
  control: EngineControl; here: Here; bytes: () => Uint8Array | null; off: boolean; ran: () => void; onFailed: (error: unknown) => void;
}) {
  const language = spokenBundle() || "en";
  const me = loadSession()?.user.name ?? "";
  const whose = useWhose();
  const latest = useRef({ whose, onFailed });
  latest.current = { whose, onFailed };
  const [marks, setMarks] = useState<DocumentMarks | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** One written is on its way into the document, and has no card till it is read there. */
  const [sending, setSending] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const written = [draft?.words ?? "", ...Object.values(answers)].some((words) => words.trim());
  useDraft(written);
  // The clock of a file's own times, read once: what is made here since has its universal time.
  const [clock, setClock] = useState<Set<string> | null>(null);
  useEffect(() => {
    const file = bytes();
    if (file) void clockTimes(file).then(setClock, () => setClock(new Set()));
    else setClock(new Set());
  }, [control, bytes]);

  // What there is, each time the person has typed or pressed something; what the caret is in the words of is chosen as it comes there.
  const asked = useRef(0);
  const known = useRef<DocumentMarks | null>(null);
  const pressed = useRef(false);
  /** What there was with the engine's own list open, in which everyone's is anyone's. */
  const seen = useRef<Seen | null>(null);
  /** What was done in the engine's list to another's comment, while it is undone: nothing is read meanwhile. */
  const keeping = useRef<Promise<DocumentMarks | null>>(Promise.resolve(null));
  /** Whether the engine's own list of all the comments is there; and the comment opened again in it, which is chosen once it goes. */
  const listed = useRef(false);
  const reopened = useRef<string | null>(null);
  /** Whether a card was pressed since: it is chosen wherever the caret is, and was before. */
  const picked = useRef(false);
  // The comments with no words that stay: a file's own, and those taken out once, which are back by an undo. The engine
  // gives the number of one that is gone to the next.
  const empty = useRef<Set<string> | null>(null);
  const read = useCallback(async (): Promise<void> => {
    const turn = ++asked.current;
    await keeping.current;
    let now = await documentMarks(control, bytes()).catch(() => null);
    if (!now || turn !== asked.current) return;
    const none = now.threads.filter(({ text, replies }) => !text && !replies.length), named = ({ id, date }: Thread) => `${id} ${date}`;
    empty.current ??= new Set(none.map(named));
    const left = none.find((one) => !empty.current!.has(named(one)));
    if (left) {
      empty.current.add(named(left));
      if (await takeOutEmpty(control, left.id).catch(() => false)) return read();
      empty.current.delete(named(left));
      if (turn !== asked.current) return;
    }
    const was = known.current;
    // One taken away as the list opened is gone before anything was read with the list there: what was read last had it.
    const before = seen.current ?? (was && { marks: was, words: null });
    if (before) {
      const kept = await (keeping.current = keepsTheirs(control, before, now, latest.current.whose, bytes).catch(() => null));
      if (kept) latest.current.onFailed(new Said(t("comments.notYours")));
      if (turn !== asked.current) return;
      now = kept ?? now;
    }
    const all = listed.current ? await seenAs(control, now).catch(() => null) : null;
    if (turn !== asked.current) return;
    seen.current = all;
    known.current = now;
    const { within } = now;
    if (listed.current) reopened.current = now.threads.find(({ key, resolved }) => !resolved && was?.threads.find((one) => one.key === key)?.resolved)?.key ?? reopened.current;
    setMarks((before) => (before && JSON.stringify([before.threads, before.suggestions, [...before.places]]) === JSON.stringify([now.threads, now.suggestions, [...now.places]]) ? before : now));
    const stayed = was?.caret && now.caret && samePlace(was.caret, now.caret);
    if (!picked.current && (!stayed || pressed.current || was.within !== within)) setChosen(within);
    pressed.current = picked.current = false;
  }, [control, bytes]);
  useEffect(() => void read(), [read, here]);
  useEffect(() => marksAreDone(() => void read()), [read]);
  useEffect(() => {
    const press = (event: PointerEvent) => {
      // Scrolled by its bar, the document is no more pressed than by the wheel.
      if (control.onBar?.(event)) return;
      if (event.target instanceof HTMLCanvasElement && event.target.closest(".office-stage")) [pressed.current, picked.current] = [true, false];
      // A comment with nothing written yet goes as anything else is pressed.
      if (!(event.target instanceof Element && event.target.closest(".editor-margin [data-card=new]"))) setDraft((now) => (now?.words.trim() ? now : null));
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [control]);

  // The words of what is said show marked while something said is open: the engine marks what is resolved, too.
  const openThreads = useMemo(() => (marks?.threads ?? []).filter(({ resolved }) => !resolved), [marks]);
  const marked = !marks?.threads.length || openThreads.length > 0;
  useEffect(() => void control.execute("review.trackingOptions", { comments: marked }).catch(() => undefined), [control, marked]);

  // The engine's own list of all the comments takes their room, and has them.
  listed.current = here.view.commentsPane === true;
  const hidden = off || here.view.readMode === true || here.view.showMarkup === false || listed.current;
  useEffect(() => {
    if (hidden || !reopened.current) return;
    setChosen(reopened.current);
    [picked.current, reopened.current] = [true, null];
  }, [hidden]);
  useEffect(() => commentsAsked(() => {
    const found = (async () => {
      // Hidden, or listed instead, they show again as one is written.
      const { showMarkup, commentsPane } = ((await control.execute("view.state")) ?? {}) as { showMarkup?: boolean; commentsPane?: boolean };
      if (showMarkup === false) await control.execute("review.markup");
      if (commentsPane) await control.execute("view.commentsPane", { value: false });
      const { at, ...on } = await chosenNow(control);
      const { places } = (await control.execute("document.layout", { at: [at] })) as { places?: (Placed | null)[] };
      return { on, at: places?.[0] ?? null };
    })();
    // Its box has the keys at once: what was typed before the engine had said where the words are was written over them.
    const mine: Draft = { on: found.then(({ on }) => on), at: null, opening: true, words: "" };
    mine.on.catch(() => undefined);
    flushSync(() => setDraft((now) => (now?.words.trim() ? { ...now, opening: true } : mine)));
    // One begun before, with words in it, is gone on with.
    document.querySelector<HTMLElement>(".editor-margin [data-card=new] textarea")?.focus({ preventScroll: true });
    const placed = (at: Placed | null) => setDraft((now) => (now?.on !== mine.on ? now : at ? { ...now, at } : null));
    void found.then(({ at }) => placed(at), (error: unknown) => (placed(null), onFailed(error))).finally(ran);
  }), [control, ran, onFailed]);
  useEffect(() => {
    if (draft?.at && draft.opening && !hidden) setDraft((now) => now && { ...now, opening: false });
  }, [draft?.at, draft?.opening, hidden]);

  const cards = useMemo(() => {
    const all: Card[] = hidden || !marks ? [] : [...openThreads, ...marks.suggestions].flatMap(({ key }) => (marks.places.has(key) ? [{ key, at: marks.places.get(key)! }] : []));
    if (draft && (draft.opening || !hidden)) all.push({ key: "new", at: draft.at });
    // One with no place yet is the last: put among the others then, it is they that are moved in the page, and its box keeps the keys.
    return all.sort(({ at: one }, { at: other }) => (!one || !other ? Number(!one) - Number(!other)
      : one.page - other.page || (Math.abs(one.y - other.y) > oneLine ? one.y - other.y : one.x - other.x)));
  }, [marks, openThreads, Boolean(draft), draft?.at, draft?.opening, hidden]); // eslint-disable-line react-hooks/exhaustive-deps
  // The page makes room for the first of them, and stands in the middle again once the last goes, not as they are listed
  // by the engine instead. Till they are read it stands as it was opened (pageRow.ts).
  const any = Boolean(draft) || sending || (marks && [...openThreads, ...marks.suggestions].some(({ key }) => marks.places.has(key)));
  useLayoutEffect(() => {
    if (any === null) return;
    const tell = () => (cardsBeside(any), commentsMayCome());
    if (any) return tell();
    const later = window.setTimeout(tell, goneFor);
    return () => window.clearTimeout(later);
  }, [any]);
  useEffect(() => () => cardsBeside(false), []);

  // The keys are the document's at once, and what is typed on is written once the thing is done: over a card gone they were nobody's, and then wrote over the words just commented on.
  const does = useCallback((work: () => Promise<unknown>) => (keysToDocument(), keysWait(work()).then(ran, onFailed).then(read)), [ran, read, onFailed]);
  // What is typed next is the document's, where its caret still is, unless words of the card were chosen to copy.
  const choose = useCallback((key: string) => {
    setChosen(key);
    picked.current = true;
    if (window.getSelection()?.isCollapsed !== false) keysToDocument();
    void read();
  }, [read]);
  const send = useCallback(async ({ on, words }: Draft) => {
    if (!words.trim()) return;
    setDraft(null);
    setSending(true);
    await does(async () => sendComment(control, await on, words.trim())).finally(() => setSending(false));
  }, [control, does]);
  const answer = useCallback((key: string, id: number, text: string) => {
    setAnswers(({ [key]: _, ...left }) => left);
    return does(() => toThread(control, ["review.reply", { id, text }]));
  }, [control, does]);
  useGoesIn(written, async () => {
    if (draft) await send(draft);
    for (const { key, id } of openThreads) if (answers[key]?.trim()) await answer(key, id, answers[key].trim());
  });
  const when = useCallback((date: string, author: string) => (clock ? madeWhen(clock.has(`${author}|${date}`) ? date.replace(/Z$/u, "") : date, language) : ""), [clock, language]);
  const now = draft ? "new" : chosen;
  const drawn = useMemo(() => {
    const act = (...calls: Call[]) => does(() => toThread(control, ...calls));
    const threads = new Map(openThreads.map((thread) => [thread.key, thread]));
    const suggestions = new Map((marks?.suggestions ?? []).map((one) => [one.key, one]));
    return cards.map(({ key }) => {
      if (key === "new") return draft && (
        <NewCard key={key} author={me} placed={draft.at !== null} opening={draft.opening} words={draft.words} onWords={(words) => setDraft((it) => it && { ...it, words })} onLeave={() => setDraft(null)}
          onSend={() => void send(draft)} />
      );
      const one = suggestions.get(key);
      if (one) return (
        <SuggestionCard key={key} one={one} when={when(one.date, one.author)} chosen={key === now} onChoose={() => choose(key)}
          onSettle={(way) => void does(() => settleSuggestion(control, one, way))} />
      );
      const thread = threads.get(key);
      const did: Did = {
        resolve: () => act(["review.resolveComment", { id: thread!.id, value: true }]),
        answer: (text) => answer(key, thread!.id, text),
        rewrite: (id, text) => act(["review.editComment", { id, text }]),
        remove: (id) => act(["review.deleteComment", { id }]),
      };
      return thread && <ThreadCard key={key} thread={thread} when={when} chosen={key === now} whose={whose} did={did} onChoose={() => choose(key)}
        answer={answers[key] ?? ""} onAnswer={(words) => setAnswers((all) => ({ ...all, [key]: words }))} />;
    });
  }, [cards, openThreads, marks, draft, now, me, whose, when, answers, control, does, send, answer, choose]);
  return <Beside control={control} cards={cards} chosen={now} rulers={here.view.ruler !== false} zoom={here.view.zoom}>{drawn}</Beside>;
}
