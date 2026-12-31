// A document's comments and suggestions as the word processor has them now, for the cards beside its pages
// (EditorMargin.tsx) and the box that goes through the suggestions (EditorReview.tsx): the file's own say no more than
// it was last saved with (docxMarks.ts). What one person changed at one place is one suggestion, as a card beside a
// document read has it: a word replaced is words put in right after words taken out, or the other way round, which the
// engine tells apart and would have accepted one without the other; and a note put in or taken out is one with what
// the same person wrote in it, or took out (noteChanges.ts).
import type { Chosen, Spot } from "./chosenCells";
import { readMarks } from "./docxMarks";
import { elsewhere, together, type Call, type Control } from "./engineCalls";
import { noteChanges } from "./noteChanges";
import { asOne } from "./pageEngine";

type Written = { author: string; date: string; text: string };
/** What is in a document as no word of it, as the engine names it, a note one of the foot or of the end; and which note it is of, with what is written in it. */
export type Thing = { type: string; note?: number; words?: string };
/** One of the engine's: words put in or taken out, or how they or their paragraph are written; `holds` what one with no words is of, and the notes and pictures among words. */
export type Change = Written & { kind: string; start: Spot; end: Spot; props?: { prop: string; value: unknown }[]; holds?: Thing[] };
/** `notes` what goes with it in the notes whose numbers are in it: the same person's, done the same way. */
export type Suggestion = { key: string; author: string; date: string; parts: Change[]; notes?: Change[] };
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
/** Whether a change has more than the words told of it: a note's number, a picture and the like are letters of its paragraph's that nobody writes. */
const more = ({ start, end, text }: Change) => key(start) === key(end) && end.off - start.off !== new TextEncoder().encode(text).length;
/** What is told of beside words: a field among them shows its own. */
const besideWords = /^(?:noteRef|image|graphic|shape|textBox)$/u;
/** What a mark in a paragraph is: a note's is its number, and what is written in it stands in a story of its own. */
async function thingsOf(control: Control, marks: (Held | undefined)[]): Promise<(Thing | undefined)[]> {
  const notes = [...new Set(marks.flatMap((mark) => (mark?.type === "noteRef" && mark.id !== undefined ? [mark.id] : [])))];
  const quiet: Control = { execute: (command, parameters) => control.execute(command, parameters).catch(() => null) };
  // Its words but those taken out of it; or these, where it went with them.
  const read = await together(quiet, notes.flatMap((part): Call[] => [["document.text", { story: { part } }], ["document.paragraph", { story: { part }, path: [0] }]]));
  const words = (text = "") => text.replace(/[\s\uFFFC]+/gu, " ").trim();
  const written = new Map(notes.map((id, n) => [id, words((read[2 * n] as { text?: string } | null)?.text) || words((read[2 * n + 1] as Paragraph)?.paragraph?.text)]));
  return marks.map((mark) => {
    if (mark?.type === "noteRef") return { type: mark.kind ?? "footnote", note: mark.id, words: written.get(mark.id!) };
    // Where a field over several runs, or a frame of the text's own, ends is no thing beside where it begins.
    if (!mark?.type || nobodySees(mark.type) || mark.type.endsWith("End")) return undefined;
    return { type: mark.type === "shape" ? mark.kind ?? "shape" : mark.type === "fieldStart" ? "field" : mark.type };
  });
}

/** The changes as suggestions: those of one person's right after one another. `within` what tells them from those of another list. */
async function grouped(control: Control, changes: Change[], within = ""): Promise<Suggestion[]> {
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
  // And what there is where one has no words, or more than words: a line's end has nothing of its own.
  const holding = changes.filter((change) => ofWords(change) && !samePlace(change.start, change.end) && (!change.text || more(change)));
  for (const { start } of holding) between.set(key(start), start);
  const spots = [...between];
  const read = await together(control, spots.map(([, { path, story }]): Call => ["document.paragraph", { path, story }]));
  const held = new Map(spots.map(([name], n) => [name, marksIn(read[n] as Paragraph)]));
  const inThem = holding.flatMap((change) => (held.get(key(change.start))?.marks ?? [])
    .filter(({ at, type = "" }) => at >= change.start.off && (key(change.start) !== key(change.end) || at < change.end.off) && (!change.text || besideWords.test(type))).map((mark) => ({ change, mark })));
  const things = await thingsOf(control, inThem.map(({ mark }) => mark));
  inThem.forEach(({ change }, n) => things[n] && (change.holds ??= []).push(things[n]!));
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
    const name = `s${within}${change.author}|${change.date}|${change.kind}`;
    if (!goesOn) names.set(name, (names.get(name) ?? -1) + 1);
    const mine = goesOn ?? { key: `${name}|${names.get(name)}`, author: change.author, date: change.date, parts: [change] };
    if (!goesOn) all.push(mine);
    found.set(change, mine);
  }
  return all;
}

/** The document's suggestions of what its body has: each as one, in its order, and those in its notes after them. */
async function withNotes(control: Control, body: Change[], file: Uint8Array | null, caret: Spot | null): Promise<Suggestion[]> {
  const [all, inNotes] = await Promise.all([grouped(control, body), noteChanges(control, file, caret)]);
  if (!inNotes.length) return all;
  // What is in a note goes with its number, where that was put in or taken out by the same person.
  const withIt = new Map(all.flatMap((one) => one.parts.flatMap(({ kind, holds = [] }) => holds.map(({ note }): [string, Suggestion] => [JSON.stringify([note, one.author, kind]), one]))));
  const alone = inNotes.filter((change) => {
    const its = withIt.get(JSON.stringify([(change.start.story as { part: number }).part, change.author, change.kind]));
    if (its) (its.notes ??= []).push(change);
    return !its;
  });
  return [...all, ...(await grouped(control, alone, "n"))];
}

/** The document's suggestions, each as one; `file` as it was saved last, which tells whose those in its notes are. */
export async function suggestionsOf(control: Control, file: Uint8Array | null): Promise<Suggestion[]> {
  const [changes, chosen] = (await together(control, [["review.changes"], ["document.selection"]])) as [Change[] | null, Chosen | null];
  return withNotes(control, changes ?? [], file, chosen?.focus ?? null);
}

const startOf = ({ parts }: Suggestion) => parts[0].start;
const endOf = ({ parts }: Suggestion) => parts.at(-1)!.end;
/** Which of them a stretch of the document is in, or else in what goes with one in a note; -1 for none. */
function around(all: Suggestion[], from: Spot, to: Spot): number {
  const holds = ({ start, end }: { start: Spot; end: Spot }) => upTo(start, from) && upTo(to, end);
  const own = all.findIndex((one) => holds({ start: startOf(one), end: endOf(one) }));
  return own >= 0 ? own : all.findIndex(({ notes }) => notes?.some(holds));
}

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

/** What the document has now, all of it asked for in a few of the engine's frames, however much there is; `file` as it was saved last. */
export async function documentMarks(control: Control, file: Uint8Array | null): Promise<DocumentMarks> {
  const [told, changes, chosen] = (await together(control, [["review.comments"], ["review.changes"], ["document.selection"]])) as [Told[] | null, Change[] | null, Chosen | null];
  const all = told ?? [];
  const threads = all.filter((one): one is Told & { anchor: Spot } => one.parent === null && one.anchor !== null)
    .map(({ id, author, date, text, anchor, resolved }): Thread => ({ key: `c${id}`, id, author, date, text, anchor, resolved, replies: [] }));
  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  for (const { id, parent, author, date, text } of all) if (parent !== null) byId.get(parent)?.replies.push({ id, author, date, text });
  const caret = chosen?.focus ?? null;
  const suggestions = await withNotes(control, changes ?? [], file, caret);
  const spots = [...threads.map((thread): [string, Spot] => [thread.key, thread.anchor]), ...suggestions.map((one): [string, Spot] => [one.key, startOf(one)])];
  if (!spots.length) return { threads, suggestions, places: new Map(), caret, within: null };
  const [layout, read] = (await together(control, [["document.layout", { at: spots.map(([, at]) => at) }], ...(caret ? [["document.paragraph", { path: caret.path, story: caret.story }] as Call] : [])])) as
    [{ places?: (Placed | null)[] } | null, Paragraph];
  const places = new Map(spots.flatMap(([name], n) => (layout?.places?.[n] ? [[name, layout.places[n]!]] : [])));
  const suggested = caret && suggestions[around(suggestions, caret, caret)];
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

/** What a suggestion's parts choose, from the last to the first: one done, those before it are where they were. `between` how much may stand between two chosen as one, where it is known to be marks. */
function stretches(parts: Change[], between: number): { anchor: Spot; focus: Spot }[] {
  const found: { anchor: Spot; focus: Spot }[] = [];
  for (const { start, end } of parts) {
    const last = found.at(-1);
    if (last && (samePlace(last.focus, start) || (key(last.focus) === key(start) && start.off - last.focus.off <= between))) last.focus = end;
    else found.push({ anchor: start, focus: end });
  }
  return found.reverse();
}

/** Accepts or rejects a suggestion, all of it by one undo; the caret is left where it is. What goes with it in a note is first, for the note may go with its number; someone else's may stand among that. */
export async function settleSuggestion(control: Control, { parts, notes = [] }: Suggestion, way: "accept" | "reject"): Promise<void> {
  await together(asOne(control), [...[...stretches(notes, 0), ...stretches(parts, mostBetween * markBytes)].flatMap((stretch): Call[] => [["select.range", stretch], [`review.${way}`]]), ["select.collapse", { end: true }]]);
}

/** The suggestion chosen, or the caret is in. */
export async function suggestionHere(control: Control, file: Uint8Array | null): Promise<{ all: Suggestion[]; at: number; next: number; before: number }> {
  const chosen = (await control.execute("document.selection")) as Chosen;
  const all = await suggestionsOf(control, file);
  const [from, to] = upTo(chosen.anchor, chosen.focus) ? [chosen.anchor, chosen.focus] : [chosen.focus, chosen.anchor];
  const at = around(all, from, to);
  const follows = all.findIndex((one) => upTo(to, startOf(one)) && !(at >= 0 && all[at] === one));
  // Past the body's last are those of its notes.
  const after = follows >= 0 || to.story !== "body" ? follows : all.findIndex((one) => startOf(one).story !== "body");
  const next = at >= 0 ? (at + 1) % all.length : Math.max(0, after);
  const before = at >= 0 ? (at - 1 + all.length) % all.length : (after < 0 ? all.length : after) - 1;
  return { all, at, next, before: before < 0 ? all.length - 1 : before };
}

/** Goes to a suggestion: all of it chosen, and brought in sight. */
export const goToSuggestion = (control: Control, one: Suggestion): Promise<unknown> => control.execute("select.range", { anchor: startOf(one), focus: endOf(one) });

/** Does something to a comment by its number, by one undo: what is looked at and where the caret is stay. */
export const toThread = (control: Control, ...calls: Call[]): Promise<unknown[]> => elsewhere({ execute: asOne(control).execute, still: control.still }, calls);
