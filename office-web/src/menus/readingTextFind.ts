// ⌘F in a document or a deck only read: every match of what is sought, painted
// where it is drawn — all of them tinted and the one shown darker, by the
// browser's highlights, which change nothing of what is read — and the one
// shown brought into view; closing the box leaves it chosen. A document read is
// drawn whole, and is sought in with what is round its text: a header or a
// footer once, however many pages have it, and each note. A deck draws a slide
// only as it comes near, so its matches are counted from the slides' own words
// in the file, and painted as their slides are drawn.
import { slideWords } from "../deckFile";
import { finderOf } from "./accents";
import type { Found } from "./FindBox";

const shown = () => document.querySelector<HTMLElement>(".office-stage > main.light:not([hidden])");
const slideOf = (index: number) => shown()?.querySelector<HTMLElement>(`[data-slide-index="${index}"]`) ?? null;
type Highlights = { set: (name: string, ranges: unknown) => void; delete: (name: string) => void };
const highlights = (): Highlights | null => (globalThis.CSS as unknown as { highlights?: Highlights } | undefined)?.highlights ?? null;
const Painted = (globalThis as unknown as { Highlight?: new () => { add: (range: Range) => void } }).Highlight;
/** A highlight of `ranges`, put in one by one: a letter sought in a long document is at more places than a call takes. */
function highlightOf(ranges: Range[]): unknown {
  const all = new Painted!();
  for (const range of ranges) all.add(range);
  return all;
}

/** Words with each hyphen that joins its words as any other. */
const joined = (words: string) => words.replaceAll("\u2011", "-");
/** Where `sought` begins and ends in `words`, case and the marks on letters aside, as the editors find it. */
const placesIn = (words: string, sought: string): [from: number, to: number][] =>
  (sought ? [...joined(words).matchAll(finderOf(joined(sought)))].map(({ 0: { length }, index }) => [index, index + length]) : []);

/** What isn't sought in: the words a suggestion takes out — or, read without its suggestions, those it puts in — and a page's number, of its page alone. */
const taken = "main:not(.changes-rejected) del, .changes-rejected ins, [data-counts]";
/** A text sought in: whether a paragraph begins at it, and where it is among what the pages have, each its header, text, notes and footer. */
type Piece = { text: Text; begins: boolean; at: number };

/** The texts of `part`, a page's text or what stands round it, at `at` among what the pages have. */
function* piecesIn(part: Element, at: number): Generator<Piece> {
  const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  let last: Element | null = null;
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    const paragraph = text.parentElement?.closest("p") ?? null;
    if (text.parentElement?.closest(taken)) continue;
    // A note begins with its own number, which is none of its words.
    if (!last && part.matches("li") && text.parentElement?.closest("sup")) continue;
    // A paragraph a page ends within goes on at the next one's top (light-breaks.js).
    yield { text, begins: paragraph !== last && !paragraph?.dataset.continued, at };
    last = paragraph;
  }
}

/**
 * What is sought in under `root`, a slide drawn or a document read: nothing is found across two of them. Of a document,
 * its text, over all its pages, and what each page has round it: its header and footer, where they show, and its notes;
 * not the cards beside the pages, nor a style's rules.
 */
function partsOf(root: Element): Piece[][] {
  if (root.matches("[data-slide-index]")) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const pieces: Piece[] = [];
    while (walker.nextNode()) pieces.push({ text: walker.currentNode as Text, begins: false, at: 0 });
    return [pieces];
  }
  const body: Piece[] = [], round: Piece[][] = [];
  root.querySelectorAll("section.docx").forEach((page, index) => {
    for (const part of page.children) {
      const place = ["HEADER", "ARTICLE", "OL", "FOOTER"].indexOf(part.tagName), at = index * 4 + place;
      if (part.tagName === "ARTICLE") body.push(...piecesIn(part, at));
      else if (part.tagName === "OL") round.push(...[...part.querySelectorAll(":scope > li")].map((note) => [...piecesIn(note, at)]));
      else if (place >= 0 && part.checkVisibility()) round.push([...piecesIn(part, at)]);
    }
  });
  return [body, ...round];
}

/** Where `sought` is in what is drawn: each place it is counted at, in the order they are read, and where a header or a footer has it again on another page. */
type Matches = { ranges: Range[]; again: Range[] };

/** The matches of `sought` in the words drawn under `root`, across the pieces they are drawn in. */
function matchesOf(root: Element, sought: string): Matches {
  const found: { range: Range; at: number }[] = [], again: Range[] = [], seen = new Set<string>();
  for (const pieces of partsOf(root)) {
    if (!pieces.length) continue;
    const starts: number[] = [];
    let words = "";
    for (const { text, begins } of pieces) {
      // Nothing is found across two paragraphs.
      if (begins) words += "\n";
      starts.push(words.length);
      words += text.data;
    }
    // The piece an offset of the words falls in.
    const pieceAt = (offset: number) => {
      let [low, high] = [0, starts.length - 1];
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (starts[middle] <= offset) low = middle;
        else high = middle - 1;
      }
      return low;
    };
    const ranges = placesIn(words, sought).map(([from, to]) => {
      const range = document.createRange();
      const [first, last] = [pieceAt(from), pieceAt(to - 1)];
      range.setStart(pieces[first].text, from - starts[first]);
      range.setEnd(pieces[last].text, to - starts[last]);
      return { range, at: pieces[first].at };
    });
    // The header and the footer of many pages are one, whatever number each says of its page.
    const { tagName } = pieces[0].text.parentElement?.closest("header, footer") ?? {};
    if (tagName && seen.has(tagName + words)) again.push(...ranges.map(({ range }) => range));
    else for (const one of ranges) found.push(one);
    if (tagName) seen.add(tagName + words);
  }
  return { ranges: found.sort((one, other) => one.at - other.at).map(({ range }) => range), again };
}

/** What the box found and shows; null once it is closed. */
let marks: { sought: string; now: Range | null; deck: boolean } | null = null;
/**
 * The matches of what is drawn, by the piece of the page they are in — the document read, or a slide of a deck —:
 * found as the piece is first painted and kept till it is drawn anew, so that a scroll paints them again without
 * reading the words again.
 */
let held = new WeakMap<Element, Matches>();
let watched: MutationObserver | null = null;

/** Paints the matches drawn — in a deck, those of the slides drawn —, the one shown darker. */
function paint(): void {
  const painted = highlights();
  if (!painted || !Painted) return;
  const read = shown();
  if (!marks || !read) {
    painted.delete("leafen-found");
    painted.delete("leafen-found-now");
    return;
  }
  const { sought, now } = marks;
  const roots = marks.deck ? [...read.querySelectorAll("[data-slide-index]")] : [read];
  const ranges = roots.flatMap((root) => {
    const found = held.get(root) ?? matchesOf(root, sought);
    held.set(root, found);
    return [...found.ranges, ...found.again];
  });
  painted.set("leafen-found", highlightOf(ranges.filter((range) => !now || range.compareBoundaryPoints(Range.START_TO_START, now) !== 0)));
  if (now) painted.set("leafen-found-now", highlightOf([now]));
  else painted.delete("leafen-found-now");
}

let painting = 0;
/** Paints again once what is drawn has changed — a deck drawing more of itself as it is scrolled —, the pieces changed read again. */
const drawn = (changes: MutationRecord[]) => {
  for (const { target } of changes) {
    const at = target instanceof Element ? target : target.parentElement;
    const piece = marks?.deck ? at?.closest("[data-slide-index]") : shown();
    if (piece) held.delete(piece);
  }
  window.cancelAnimationFrame(painting);
  painting = window.requestAnimationFrame(paint);
};
/** Watches what is read for what is drawn anew while the box is open. */
function watch(read: HTMLElement | null): void {
  watched?.disconnect();
  held = new WeakMap();
  watched = read ? new MutationObserver(drawn) : null;
  watched?.observe(read!, { childList: true, subtree: true, characterData: true });
}

const frame = () => new Promise((next) => window.requestAnimationFrame(next));

/** ⌘F's search in the document or the deck read: how many matches, and how the one at an index is shown. */
export async function findInText(text: string, deck: Uint8Array | null): Promise<Found> {
  const read = shown();
  watch(read);
  if (!deck) {
    const found = read && text ? matchesOf(read, text) : { ranges: [], again: [] }, { ranges } = found;
    if (read) held.set(read, found);
    marks = { sought: text, now: null, deck: false };
    paint();
    return {
      count: ranges.length, first: ranges.length ? 0 : -1,
      go: async (at) => {
        if (!marks) return;
        marks.now = ranges[at] ?? null;
        paint();
        marks.now?.startContainer.parentElement?.scrollIntoView({ block: "center", inline: "nearest" });
      },
    };
  }
  const words = text ? await slideWords(deck).catch(() => []) : [];
  // Each match as its slide and which of the slide's it is.
  const found = words.flatMap((slide, index) => placesIn(slide, text).map((_, nth) => [index, nth] as const));
  marks = { sought: text, now: null, deck: true };
  paint();
  return {
    count: found.length, first: found.length ? 0 : -1,
    go: async (at) => {
      if (!marks) return;
      const [index, nth] = found[at];
      // Only the deck scrolls to the slide: the stage round it hides what overflows it, and would move with a slide brought into view.
      const [deck, shownSlide] = [shown(), slideOf(index)];
      if (deck && shownSlide) deck.scrollTo({ top: shownSlide.offsetTop - (deck.clientHeight - shownSlide.offsetHeight) / 2 });
      // Drawn as it comes into view: the match is painted once it is.
      for (const until = performance.now() + 3_000; !slideOf(index)?.querySelector(":scope > div > *") && performance.now() < until; ) await frame();
      const slide = slideOf(index);
      marks.now = slide ? (matchesOf(slide, text).ranges[nth] ?? null) : null;
      paint();
    },
  };
}

/** The box is closed: the match shown is chosen, and nothing stays painted. */
export function stopTextFinding(): void {
  const now = marks?.now;
  watch(null);
  marks = null;
  paint();
  if (!now) return;
  const chosen = window.getSelection();
  chosen?.removeAllRanges();
  chosen?.addRange(now);
}
