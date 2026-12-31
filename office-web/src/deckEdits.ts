// What changed in a presentation between two of its versions, place by place in the order of its slides: the words of a
// slide, and of its speaker notes, put in and taken out (edits.ts), and a slide drawn another way though no word of it
// changed — a shape moved, a picture another took the place of. For the version history (showEdits.ts, VersionDeck.tsx).
import { slideNotes, slideParts } from "./deckFile";
import { alike, editsOf, steps, type Edit, type Piece } from "./edits";

/** One place changed: in a slide's words, in its speaker notes, or, with neither, in how it is drawn; or a slide taken out (`cut`), at the one that stands where it did. */
export type DeckPlace = { slide: number; words?: { edit: Edit; text: string }; notes?: true; cut?: true };
/** A paragraph of a slide's speaker notes, or one gone from them, with the place it is among those changed. */
export type NoteLine = { pieces: Piece[]; place?: number };
export type DeckEdits = { places: DeckPlace[]; notes: NoteLine[][] };

type Words = { slide: number; text: string; box: string };
type Slide = { look: string; notes: string[]; words: string };

const every = (within: Document | Element, tag: string) => [...within.getElementsByTagNameNS("*", tag)];

/** The words of a slide, by paragraph, each with the box it is in: its table's cell, or its shape. */
function wordsIn(xml: string, slide: number): Words[] {
  const shown = new DOMParser().parseFromString(xml || "<none/>", "application/xml");
  const [tables, shapes] = [every(shown, "tbl"), every(shown, "sp")];
  const nth = (one: Element, tag: string) => [...one.parentElement!.children].filter(({ localName }) => localName === tag).indexOf(one);
  return every(shown, "p").flatMap((paragraph) => {
    const text = every(paragraph, "t").map((run) => run.textContent ?? "").join("");
    if (!text.trim()) return [];
    // The slides' shapes are as a table's cells, a slide a row: one put in moves those after it on.
    const [cell, shape] = [paragraph.closest("tc"), paragraph.closest("sp")];
    const row = cell?.parentElement;
    const box = row ? `${slide}/${tables.indexOf(cell.closest("tbl")!)}:${nth(row, "tr")}:${nth(cell, "tc")}` : shape ? `slides:${slide}:${shapes.indexOf(shape)}` : "";
    return [{ slide, text, box }];
  });
}

type Held = { words: Words[]; slides: Slide[] };
/** The versions read, for as long as their bytes are held: one is gone through for the slide looked at, and for what changed in it. */
const read = new WeakMap<Uint8Array, Promise<Held>>();
function held(bytes: Uint8Array): Promise<Held> {
  const known = read.get(bytes) ?? holding(bytes);
  read.set(bytes, known);
  return known;
}
async function holding(bytes: Uint8Array): Promise<Held> {
  const [parts, notes] = await Promise.all([slideParts(bytes), slideNotes(bytes)]);
  const words = parts.map(({ xml }, slide) => wordsIn(xml, slide));
  return { words: words.flat(), slides: parts.map(({ look }, at) => ({ look, notes: notes[at], words: [...words[at].map(({ text }) => text), ...notes[at]].join("\n").trim() })) };
}

/**
 * Which slide of the version before each is, or -1 for one put in: by what it says and draws, as the number a file gives
 * a slide is given anew by an editor as it saves. Of those that changed between two that didn't, as many as there were are
 * each the one that stood there; else each is the next that says mostly the same.
 */
function slidesPaired(before: Slide[], now: Slide[]): number[] {
  const pairs = now.map(() => -1);
  let gone: number[] = [];
  let came: number[] = [];
  const settle = () => {
    let next = 0;
    came.forEach((to, at) => {
      const from = gone.length === came.length ? at : gone.findIndex((one, index) => index >= next && alike(before[one].words, now[to].words) > 0.3);
      if (from < 0) return;
      pairs[to] = gone[from];
      next = from + 1;
    });
    gone = [];
    came = [];
  };
  for (const { how, from, to } of steps(before, now, (one, other) => one.look === other.look || (one.words !== "" && one.words === other.words))) {
    if (how === "removed") gone.push(from);
    else if (how === "added") came.push(to);
    else (settle(), (pairs[to] = from));
  }
  settle();
  return pairs;
}

/** A slide looked at, from 0: of the version it was looked at in, or, with none, of what the editor has. */
export type Looked = { at: number; bytes?: Uint8Array };
/** Which slide of a version it is, however many come before it there; the first where the version hasn't it. */
export async function slideIn(now: Uint8Array, { at, bytes }: Looked): Promise<number> {
  const [next, old] = await Promise.all([held(now), bytes && held(bytes)]);
  return old ? Math.max(0, slidesPaired(old.slides, next.slides).indexOf(at)) : at < next.slides.length ? at : 0;
}

/** What changed in the version `now` against the one before it. */
export async function deckEdits(before: Uint8Array, now: Uint8Array): Promise<DeckEdits> {
  const [old, next] = await Promise.all([held(before), held(now)]);
  const texts = (words: Words[]) => words.map(({ text }) => text);
  const boxes = (words: Words[]) => words.map(({ box }) => box);
  const pairs = slidesPaired(old.slides, next.slides);
  // Where each slide of the version before stands: itself, or, where it was taken out, the one after it.
  const last = Math.max(0, next.slides.length - 1);
  const standsAt = (was: number): DeckPlace => {
    const at = pairs.indexOf(was);
    if (at >= 0) return { slide: at };
    for (let after = was + 1; after < old.slides.length; after++) if (pairs.includes(after)) return { slide: pairs.indexOf(after), cut: true };
    return { slide: last, cut: true };
  };
  const inWords = editsOf(texts(old.words), texts(next.words), { before: boxes(old.words), now: boxes(next.words) })
    .map((edit): DeckPlace => {
      if (edit.gone) return { ...standsAt(old.words[edit.from!].slide), words: { edit, text: "" } };
      const { slide, text } = next.words[edit.to];
      return { slide, words: { edit, text } };
    })
    // A slide taken out is one place, however much it said.
    .filter(({ cut }) => !cut);
  old.slides.forEach((_, was) => pairs.includes(was) || inWords.push(standsAt(was)));
  const inNotes = next.slides.map(({ notes }, slide) => editsOf(old.slides[pairs[slide]]?.notes ?? [], notes));
  // An editor that writes a deck another made writes every slide of it its own way: how they are written tells what
  // changed only where one that didn't is written the same in both.
  const telling = next.slides.some(({ look }, slide) => old.slides[pairs[slide]]?.look === look);
  const places: DeckPlace[] = [];
  const lines = next.slides.map(({ notes, look }, slide): NoteLine[] => {
    const own = inWords.filter((one) => one.slide === slide);
    places.push(...own);
    const all: (NoteLine | null)[] = notes.map((text) => ({ pieces: [{ how: "same", text }] }));
    const put: { at: number; line: NoteLine }[] = [];
    for (const edit of inNotes[slide]) {
      const line = { pieces: edit.pieces, place: places.push({ slide, notes: true }) - 1 };
      if (edit.gone) put.push({ at: edit.to + (edit.after ? 1 : 0), line });
      else all[edit.to] = line;
    }
    const was = old.slides[pairs[slide]];
    if (own.every(({ cut }) => cut) && !inNotes[slide].length && (was ? telling && was.look !== look : true)) places.push({ slide });
    return [...all, null].flatMap((line, at) => [...put.filter((one) => one.at === at).map((one) => one.line), ...(line ? [line] : [])]);
  });
  return { places, notes: lines };
}
