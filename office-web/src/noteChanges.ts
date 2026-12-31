// What is suggested in the notes of a document edited, at its pages' feet or its end. The word processor's list of
// changes has the body's alone (documentMarks.ts), but a paragraph of a note tells which of its words were put in or
// taken out, each by a number that stands for who did it and when — which it doesn't tell. The file as it was saved last
// does (docxMarks.ts), and what it hasn't was written here since, by the person.
import { loadSession } from "@leafen/shared-web/authSessionStore";
import type { Spot } from "./chosenCells";
import type { Change } from "./documentMarks";
import { readMarks, type Change as Kept } from "./docxMarks";
import { together, type Control } from "./engineCalls";

type By = { ins?: number; del?: number };
type Paragraph = { paragraph?: { text?: string; runs?: { len: number; props?: By }[]; mark?: By } } | null;
/** One in a note, and the number it has by who did it and when. */
type Found = Change & { by: string };
type Made = { author: string; date: string };
type Known = {
  /** The document's stories beside its body, by whether each is a note's; null till they were asked for. */
  stories: Map<number, boolean> | null;
  /** The notes something was suggested in, which an undo may bring back once it is gone. */
  notes: Set<number>;
  /** Who did each and when, as told last. */
  made: Map<string, Made & { here: boolean }>;
};

const known = new WeakMap<Control, Promise<Known>>();
const files = new WeakMap<Uint8Array, Promise<Kept[]>>();
/** What the file has in its notes, in the order it has them. */
function keptIn(file: Uint8Array | null): Promise<Kept[]> {
  if (!file) return Promise.resolve([]);
  const read = files.get(file) ?? readMarks(file).then(({ changes }) => changes.filter(({ area }) => area === "ol").sort((one, other) => one.note! - other.note!), () => []);
  files.set(file, read);
  return read;
}

/** The story beside the body a place is in, a note's or another. */
const noteAt = ({ story }: Spot): number | undefined => (typeof story === "object" && story ? (story as { part?: number }).part : undefined);

async function storiesOf(control: Control): Promise<Map<number, boolean>> {
  const { parts = [] } = ((await control.execute("document.inspect", { text: false }).catch(() => null)) ?? {}) as { parts?: { id: number; kind: string }[] };
  return new Map(parts.map(({ id, kind }) => [id, kind === "footnote" || kind === "endnote"]));
}

/** How many of a note's paragraphs are asked for at once: seldom has one more. */
const atOnce = 2;
/** The paragraphs of each note, those in a table of one left out. */
async function paragraphsOf(control: Control, notes: number[]): Promise<Map<number, Paragraph[]>> {
  const quiet: Control = { execute: (command, parameters) => control.execute(command, parameters).catch(() => null) };
  const read = new Map(notes.map((part): [number, Paragraph[]] => [part, []]));
  for (let left = notes; left.length; ) {
    const told = await together(quiet, left.flatMap((part) => Array.from({ length: atOnce }, (_, n) => ["document.paragraph", { story: { part }, path: [read.get(part)!.length + n] }] as [string, object])));
    left = left.filter((part, n) => {
      const its = told.slice(n * atOnce, (n + 1) * atOnce) as Paragraph[];
      const end = its.findIndex((one) => !one?.paragraph);
      read.get(part)!.push(...(end < 0 ? its : its.slice(0, end)));
      return end < 0;
    });
  }
  return read;
}

/** What was put in or taken out, as the engine's own list has it: words put in by one and taken out by another are put in. */
const wayOf = ({ ins, del }: By = {}): Pick<Found, "kind" | "by"> | null =>
  ins !== undefined ? { kind: "insert", by: `i${ins}` } : del !== undefined ? { kind: "delete", by: `d${del}` } : null;

function changesIn(part: number, paragraphs: Paragraph[]): Found[] {
  return paragraphs.flatMap((read, n) => {
    const { text = "", runs = [], mark } = read!.paragraph!;
    const letters = new TextEncoder().encode(text);
    const at = (off: number, path = n): Spot => ({ story: { part }, path: [path], off });
    const found: Found[] = [];
    let from = 0;
    for (const { len, props } of runs) {
      const way = wayOf(props), last = found.at(-1);
      const words = way ? new TextDecoder().decode(letters.slice(from, from + len)).replace(/\uFFFC/gu, "") : "";
      if (way && last?.by === way.by && last.end.off === from) Object.assign(last, { end: at(from + len), text: last.text + words });
      else if (way) found.push({ ...way, author: "", date: "", text: words, start: at(from), end: at(from + len) });
      from += len;
    }
    // A line's end goes with what is before it and after it.
    const ended = wayOf(mark);
    if (ended && n < paragraphs.length - 1) found.push({ ...ended, author: "", date: "", text: "\n", start: at(letters.length), end: at(0, n + 1) });
    return found;
  });
}

/** Words as the engine and the file both have them: without what one of them has as another letter, or as none. */
const bare = (words: string) => words.replace(/[\s\u00AD\u2011\uE000-\uF8FF\uFFFC\uFFFD]+/gu, "");
/** Says who did each and when: a number is one of the file's, by the words of it, or else what the person has written here since. */
function tell(found: Found[], kept: Kept[], before: Known["made"]): Known["made"] {
  const words = new Map<string, string[]>();
  for (const { by, text } of found) words.set(by, [...(words.get(by) ?? []), ...(bare(text) ? [bare(text)] : [])]);
  const files = new Map<string, Made & { way: string; texts: string[] }>();
  for (const { kind, author, date, text } of kept) {
    const name = JSON.stringify([kind, author, date]);
    const one = files.get(name) ?? { author, date, way: kind === "ins" ? "i" : "d", texts: [] };
    files.set(name, one);
    if (bare(text)) one.texts.push(bare(text));
  }
  const made: Known["made"] = new Map();
  const left = new Set(files.values());
  // Those told before first, as they were told: what is new since may have the same words.
  const asked = [...words].sort(([one], [other]) => Number(before.has(other)) - Number(before.has(one)));
  // Those with the words just as they are first, then those written in since the file was saved.
  for (const same of [(one: string, other: string) => one === other, (one: string, other: string) => one.includes(other) || other.includes(one)]) {
    for (const [by, its] of asked) {
      const was = before.get(by);
      // One with no words, a line's end or a picture's, is the next such of the file as the document is come to, and new here after.
      const fits = made.has(by) ? [] : [...left].filter(({ way, texts }) => by.startsWith(way) && (its.length ? its.every((one) => texts.some((other) => same(one, other))) : !before.size && !texts.length));
      const mine = fits.find(({ author, date }) => author === was?.author && date === was.date) ?? fits[0];
      if (!mine) continue;
      left.delete(mine);
      // What was written here keeps the time it was first seen: the file's is another way to say it.
      made.set(by, was?.here && was.author === mine.author ? was : { author: mine.author, date: mine.date, here: false });
    }
  }
  for (const { by } of found) if (!made.has(by)) made.set(by, before.get(by) ?? { author: loadSession()?.user.name ?? "", date: new Date().toISOString(), here: true });
  return made;
}

/** What there is as the document is come to: one with nothing suggested in its notes is asked for none of them, till the person comes to one. */
async function begun(control: Control, file: Uint8Array | null): Promise<Known> {
  if (!(await keptIn(file)).length) return { stories: null, notes: new Set(), made: new Map() };
  const stories = await storiesOf(control);
  const read = await paragraphsOf(control, [...stories].flatMap(([part, note]) => (note ? [part] : [])));
  return { stories, notes: new Set([...read].flatMap(([part, paragraphs]) => (changesIn(part, paragraphs).length ? [part] : []))), made: new Map() };
}

/** Has the notes read anew, as in a document come to: something was suggested in them by no hand of the person's. */
export const notesAgain = (control: Control): void => void known.delete(control);

/** What is suggested in the document's notes, in their order; `caret` where the person is, who may be writing in one. */
export async function noteChanges(control: Control, file: Uint8Array | null, caret: Spot | null): Promise<Change[]> {
  if (!known.has(control)) known.set(control, begun(control, file));
  const now = await known.get(control)!;
  const here = caret ? noteAt(caret) : undefined;
  if (here !== undefined && !now.stories?.has(here)) now.stories = await storiesOf(control);
  const asked = [...new Set([...now.notes, ...(here !== undefined && now.stories?.get(here) ? [here] : [])])].sort((one, other) => one - other);
  if (!asked.length) return [];
  const read = await paragraphsOf(control, asked);
  const found = asked.flatMap((part) => changesIn(part, read.get(part)!));
  if (!found.length) return [];
  for (const { start } of found) now.notes.add(noteAt(start)!);
  now.made = tell(found, await keptIn(file), now.made);
  return found.map(({ by, ...change }) => {
    const { author, date } = now.made.get(by)!;
    return { ...change, author, date };
  });
}
