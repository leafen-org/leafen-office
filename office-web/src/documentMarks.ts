// A document's comments and suggestions as the word processor has them now, for the cards beside its pages
// (EditorMargin.tsx) and the box that goes through the suggestions (EditorReview.tsx): the file's own say no more than
// it was last saved with (docxMarks.ts). What one person changed at one place is one suggestion, as a card beside a
// document read has it: a word replaced is words put in right after words taken out, or the other way round, which the
// engine tells apart and would have accepted one without the other.
import type { Chosen, Spot } from "./chosenCells";
import { readMarks } from "./docxMarks";
import { elsewhere, together, type Call, type Control } from "./engineCalls";
import { asOne } from "./pageEngine";

type Written = { author: string; date: string; text: string };
/** What is in a document as no word of it, as the engine names it, a note one of the foot or of the end; and what is written in a note. */
export type Thing = { type: string; words?: string };
/** One of the engine's: words put in or taken out, or how they or their paragraph are written; `holds` what one with no words is of. */
export type Change = Written & { kind: string; start: Spot; end: Spot; props?: { prop: string; value: unknown }[]; holds?: Thing };
export type Suggestion = { key: string; author: string; date: string; parts: Change[] };
type Told = Written & { id: number; parent: number | null; resolved: boolean; anchor: Spot | null };
/** A comment, where it begins, with what was answered. */
export type Thread = Written & { key: string; id: number; anchor: Spot; resolved: boolean; replies: (Written & { id: number })[] };
/** Where something stands on its page, in the page's points. */
export type Placed = { page: number; x: number; y: number; h: number; pageWidth: number };
type Held = { type?: string; kind?: string; id?: number };
type Paragraph = { paragraph?: { text?: string; objects?: Held[] } } | null;

const key = ({ story, path }: Spot) => JSON.stringify([story, path]);
export const samePlace = (one: Spot, other: Spot) => one.off === other.off && key(one) === key(other);
/** Whether a place is before another of the same story, or there. */
function upTo(one: Spot, other: Spot): boolean {
  if (JSON.stringify(one.story) !== JSON.stringify(other.story)) return false;
  const [from, to] = [[...one.path, one.off], [...other.path, other.off]];
  const apart = from.findIndex((step, n) => step !== to[n]);
  return apart < 0 || (to[apart] ?? -1) >= from[apart];
}

/** A mark nobody sees — where a comment or a bookmark begins or ends — is a letter of the paragraph's, of this many bytes. */
const markBytes = 3;
const nobodySees = (type = "") => /^(?:comment|bookmark)/u.test(type);
/** The marks in a paragraph with their places, and whether there is nothing but marks between two places of it. */
function marksIn(read: Paragraph): { marks: (Held & { at: number })[]; only: (from: number, to: number) => boolean } {
  const { text = "", objects = [] } = read?.paragraph ?? {};
  const encoder = new TextEncoder();
  const marks: (Held & { at: number })[] = [];
  let at = 0;
  text.split("\uFFFC").forEach((words, n, all) => {
    at += encoder.encode(words).length;
    if (n < all.length - 1) marks.push({ at, ...objects[n] });
    at += markBytes;
  });
  const unseen = new Set(marks.filter(({ type }) => nobodySees(type)).map((mark) => mark.at));
  return { marks, only: (from, to) => Array.from({ length: (to - from) / markBytes }, (_, n) => from + n * markBytes).every((one) => unseen.has(one)) };
}

/** A place as it is once a comment is out of the document, with the marks of it before the place in its paragraph. */
export async function without(control: Control, id: number, { path, story, off }: Spot): Promise<Spot> {
  const { marks } = marksIn((await control.execute("document.paragraph", { path, story })) as Paragraph);
  return { path, story, off: off - markBytes * marks.filter((mark) => mark.id === id && mark.type?.startsWith("comment") && mark.at < off).length };
}

/** The most marks that may stand between two changes that are one. */
const mostBetween = 12;
const apartBy = (last: Change, next: Change) => (key(last.end) === key(next.start) ? next.start.off - last.end.off : NaN);
const sameWay = (one: Change, other: Change) => JSON.stringify(one.props ?? null) === JSON.stringify(other.props ?? null);

const ofWords = ({ kind }: Change) => kind !== "format";
/** What a mark in a paragraph is: a note's is its number, and what is written in it stands in a story of its own. */
async function thingsOf(control: Control, marks: (Held | undefined)[]): Promise<(Thing | undefined)[]> {
  const notes = [...new Set(marks.flatMap((mark) => (mark?.type === "noteRef" && mark.id !== undefined ? [mark.id] : [])))];
  const quiet: Control = { execute: (command, parameters) => control.execute(command, parameters).catch(() => null) };
  // Its words but those taken out of it; or these, where it went with them.
  const read = await together(quiet, notes.flatMap((part): Call[] => [["document.text", { story: { part } }], ["document.paragraph", { story: { part }, path: [0] }]]));
  const words = (text = "") => text.replace(/[\s\uFFFC]+/gu, " ").trim();
  const written = new Map(notes.map((id, n) => [id, words((read[2 * n] as { text?: string } | null)?.text) || words((read[2 * n + 1] as Paragraph)?.paragraph?.text)]));
  return marks.map((mark) => {
    if (mark?.type === "noteRef") return { type: mark.kind ?? "footnote", words: written.get(mark.id!) };
    return mark?.type && !nobodySees(mark.type) ? { type: mark.type === "shape" ? mark.kind ?? "shape" : mark.type } : undefined;
  });
}

/** The changes as suggestions: those of one person's right after one another. */
async function grouped(control: Control, changes: Change[]): Promise<Suggestion[]> {
  // Where there may be marks between two, the paragraph says whether there is anything else.
  const between = new Map<string, Spot>();
  const pairs = (each: (last: Change, next: Change) => void) => {
    const last: Partial<Record<"words" | "format", Change>> = {};
    for (const next of changes) {
      const of = ofWords(next) ? "words" : "format", before = last[of];
      if (before?.author === next.author) each(before, next);
      last[of] = next;
    }
  };
  pairs((last, next) => {
    const apart = apartBy(last, next);
    if (apart > 0 && apart % markBytes === 0 && apart <= mostBetween * markBytes) between.set(key(last.end), last.end);
  });
  // And what there is where one has no words: a line's end has nothing of its own.
  const wordless = changes.filter((change) => ofWords(change) && !change.text && !samePlace(change.start, change.end));
  for (const { start } of wordless) between.set(key(start), start);
  const spots = [...between];
  const read = await together(control, spots.map(([, { path, story }]): Call => ["document.paragraph", { path, story }]));
  const held = new Map(spots.map(([name], n) => [name, marksIn(read[n] as Paragraph)]));
  const things = await thingsOf(control, wordless.map(({ start }) => held.get(key(start))?.marks.find(({ at }) => at === start.off)));
  wordless.forEach((change, n) => things[n] && (change.holds = things[n]));
  const joined = new Map<Change, Change>();
  pairs((last, next) => {
    const apart = apartBy(last, next);
    // A line's end the engine puts in with a table has nothing of its own to be told, nor a place right after it.
    const nothing = ofWords(next) && !next.text && samePlace(next.start, next.end);
    if (nothing || ((ofWords(next) || sameWay(last, next)) && (apart === 0 || (apart > 0 && held.get(key(last.end))?.only(last.end.off, next.start.off))))) joined.set(next, last);
  });
  const found = new Map<Change, Suggestion>();
  const names = new Map<string, number>();
  const all: Suggestion[] = [];
  for (const change of changes) {
    const last = joined.get(change);
    const goesOn = last && found.get(last);
    if (goesOn) goesOn.parts.push(change);
    // Named by who made it and when, which stays as what is before it changes.
    const name = `s${change.author}|${change.date}|${change.kind}`;
    if (!goesOn) names.set(name, (names.get(name) ?? -1) + 1);
    const mine = goesOn ?? { key: `${name}|${names.get(name)}`, author: change.author, date: change.date, parts: [change] };
    if (!goesOn) all.push(mine);
    found.set(change, mine);
  }
  return all;
}

/** The document's suggestions, each as one, in its order. */
export const suggestionsOf = async (control: Control): Promise<Suggestion[]> => grouped(control, ((await control.execute("review.changes")) ?? []) as Change[]);

const startOf = ({ parts }: Suggestion) => parts[0].start;
const endOf = ({ parts }: Suggestion) => parts.at(-1)!.end;

/** How many paragraphs up the page a comment that goes on past its first may have begun. */
const mostUp = 30;
/** The comment whose words a place is in, the last begun of them; `read` its paragraph. */
async function threadAt(control: Control, threads: Thread[], at: Spot, read: Paragraph): Promise<Thread | undefined> {
  const { marks } = marksIn(read);
  const near = threads.filter(({ anchor }) => upTo(anchor, at) && (key(anchor) === key(at) || (anchor.path.length === at.path.length && at.path[0] - anchor.path[0] <= mostUp)));
  const above = new Map(near.filter(({ anchor }) => key(anchor) !== key(at)).map(({ anchor }) => [key(anchor), anchor]));
  const places = [...above];
  const reads = await together(control, places.map(([, { path, story }]): Call => ["document.paragraph", { path, story }]));
  const heldIn = new Map(places.map(([name], n) => [name, marksIn(reads[n] as Paragraph).marks]));
  const ends = (found: (Held & { at: number })[], id: number) => found.find((mark) => mark.type === "commentEnd" && mark.id === id)?.at;
  return near.filter(({ id, anchor }) => {
    if (key(anchor) !== key(at) && ends(heldIn.get(key(anchor)) ?? [], id) !== undefined) return false;
    const end = ends(marks, id);
    // In a paragraph between its first and its last there is no mark of it.
    return end === undefined || at.off <= end;
  }).at(-1);
}

export type DocumentMarks = {
  threads: Thread[];
  suggestions: Suggestion[];
  /** Where each stands, by its key; none for one that is on no page. */
  places: Map<string, Placed>;
  /** Where the person is, and the key of what they are in the words of. */
  caret: Spot | null;
  within: string | null;
};

const done = new EventTarget();
/** Has the cards look at the document again after what was done to it by no key or press of the person's, as marking a comparison is. */
export const marksDone = (): void => void done.dispatchEvent(new Event("done"));
/** Has `look` called as that is; answers how to stop. */
export function marksAreDone(look: () => void): () => void {
  done.addEventListener("done", look);
  return () => done.removeEventListener("done", look);
}

/** What the document has now, all of it asked for in a few of the engine's frames, however much there is. */
export async function documentMarks(control: Control): Promise<DocumentMarks> {
  const [told, changes, chosen] = (await together(control, [["review.comments"], ["review.changes"], ["document.selection"]])) as [Told[] | null, Change[] | null, Chosen | null];
  const all = told ?? [];
  const threads = all.filter((one): one is Told & { anchor: Spot } => one.parent === null && one.anchor !== null)
    .map(({ id, author, date, text, anchor, resolved }): Thread => ({ key: `c${id}`, id, author, date, text, anchor, resolved, replies: [] }));
  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  for (const { id, parent, author, date, text } of all) if (parent !== null) byId.get(parent)?.replies.push({ id, author, date, text });
  const suggestions = await grouped(control, changes ?? []);
  const spots = [...threads.map((thread): [string, Spot] => [thread.key, thread.anchor]), ...suggestions.map((one): [string, Spot] => [one.key, startOf(one)])];
  const caret = chosen?.focus ?? null;
  if (!spots.length) return { threads, suggestions, places: new Map(), caret, within: null };
  const [layout, read] = (await together(control, [["document.layout", { at: spots.map(([, at]) => at) }], ...(caret ? [["document.paragraph", { path: caret.path, story: caret.story }] as Call] : [])])) as
    [{ places?: (Placed | null)[] } | null, Paragraph];
  const places = new Map(spots.flatMap(([name], n) => (layout?.places?.[n] ? [[name, layout.places[n]!]] : [])));
  const suggested = caret && suggestions.find((one) => upTo(startOf(one), caret) && upTo(caret, endOf(one)));
  const within = suggested ? suggested.key : caret ? (await threadAt(control, threads.filter(({ resolved }) => !resolved), caret, read))?.key ?? null : null;
  return { threads, suggestions, places, caret, within };
}

/**
 * The times of the file's comments and suggestions that are what the clock of who made them said, though they end in Z as
 * universal times do: by who made them and when, as the engine tells both. What is made here has its universal time.
 */
export async function clockTimes(bytes: Uint8Array): Promise<Set<string>> {
  const { changes, comments } = await readMarks(bytes);
  return new Set([...changes, ...comments].filter(({ date }) => date && !/(?:Z|[+-]\d\d:\d\d)$/u.test(date)).map(({ author, date }) => `${author}|${date}Z`));
}

/** What a suggestion's parts choose, from the last to the first: one done, those before it are where they were. */
function stretches({ parts }: Suggestion): { anchor: Spot; focus: Spot }[] {
  const found: { anchor: Spot; focus: Spot }[] = [];
  for (const { start, end } of parts) {
    const last = found.at(-1);
    if (last && (samePlace(last.focus, start) || (key(last.focus) === key(start) && start.off - last.focus.off <= mostBetween * markBytes))) last.focus = end;
    else found.push({ anchor: start, focus: end });
  }
  return found.reverse();
}

/** Accepts or rejects a suggestion, all of it by one undo; the caret is left where it is. */
export async function settleSuggestion(control: Control, suggestion: Suggestion, way: "accept" | "reject"): Promise<void> {
  await together(asOne(control), [...stretches(suggestion).flatMap((stretch): Call[] => [["select.range", stretch], [`review.${way}`]]), ["select.collapse", { end: true }]]);
}

/** The suggestion chosen, or the caret is in. */
export async function suggestionHere(control: Control): Promise<{ all: Suggestion[]; at: number; next: number; before: number }> {
  const chosen = (await control.execute("document.selection")) as Chosen;
  const all = await suggestionsOf(control);
  const [from, to] = upTo(chosen.anchor, chosen.focus) ? [chosen.anchor, chosen.focus] : [chosen.focus, chosen.anchor];
  const at = all.findIndex((one) => upTo(startOf(one), from) && upTo(to, endOf(one)));
  const after = all.findIndex((one) => upTo(to, startOf(one)) && !(at >= 0 && all[at] === one));
  const next = at >= 0 ? (at + 1) % all.length : Math.max(0, after);
  const before = at >= 0 ? (at - 1 + all.length) % all.length : (after < 0 ? all.length : after) - 1;
  return { all, at, next, before: before < 0 ? all.length - 1 : before };
}

/** Goes to a suggestion: all of it chosen, and brought in sight. */
export const goToSuggestion = (control: Control, one: Suggestion): Promise<unknown> => control.execute("select.range", { anchor: startOf(one), focus: endOf(one) });

/** Does something to a comment by its number, by one undo: what is looked at and where the caret is stay. */
export const toThread = (control: Control, ...calls: Call[]): Promise<unknown[]> => elsewhere({ execute: asOne(control).execute, still: control.still }, calls);
