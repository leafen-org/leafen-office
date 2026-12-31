// What a key that goes by letters does to a document's words where marks stand among them that nobody sees: where a
// comment begins and ends, and a bookmark, each a letter to the word processor (comment-marks.js, which asks it for the
// words and has it do what is said here). A comment stays on what is left of its words, wherever the caret or the ends of
// what is chosen were among them, and goes with the last of them; so of what is chosen the marks of a comment that goes
// on past it stay, and the words before and after such a mark are taken out apart.
export const erasing = new Set(["Backspace", "Delete"]);
export const moving = new Set(["ArrowLeft", "ArrowRight"]);

const markKinds = { commentStart: ["comment", true], commentEnd: ["comment", false], bookmarkStart: ["bookmark", true], bookmarkEnd: ["bookmark", false] };
const bytes = new TextEncoder();
const markBytes = bytes.encode("\uFFFC").length;
const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** A paragraph's letters and marks in their order, each with its place as the engine counts places, and the place after the last. */
export function piecesOf({ text, objects }) {
  const pieces = [];
  let at = 0, object = 0;
  for (const { segment } of letters.segment(text)) {
    // A letter that joins on to a mark is a letter of its own.
    for (const one of segment.split(/(\uFFFC)/u)) {
      if (!one) continue;
      const it = one === "\uFFFC" ? objects?.[object++] : null, [of, opens] = markKinds[it?.type] ?? [];
      pieces.push({ at, space: !one.trim(), ...(one === "\f" ? { breaks: true } : {}), ...(of ? { mark: { of, opens, id: it.id ?? it.name } } : {}) });
      at += bytes.encode(one).length;
    }
  }
  return { pieces, end: at };
}

/** Stands for the paragraphs between two that were too many to be read. */
export const unread = Symbol("unread");
/**
 * The paragraphs from one to another as one line of pieces, the end of each but the last a piece too: `reads` has each
 * paragraph with where it is, null for what isn't one, as a table, and `unread`.
 */
export function joinedPieces(reads) {
  const pieces = [];
  reads.forEach((read, n) => {
    if (read?.pieces) pieces.push(...read.pieces.map((piece) => ({ ...piece, where: read.where })));
    else pieces.push({ unread: read === unread });
    if (n < reads.length - 1) pieces.push({ at: read?.end ?? 0, where: read?.where, space: true });
  });
  const last = reads.at(-1);
  return { pieces, end: last.end, where: last.where };
}

/** Where a piece is, as the engine is told a place. */
export const placeOf = ({ pieces, end, where }, piece) => ({ ...(pieces[piece]?.where ?? where), off: pieces[piece]?.at ?? end });
export const pieceAt = ({ pieces }, place) => {
  const found = pieces.findIndex(({ at }) => at >= place);
  return found < 0 ? pieces.length : found;
};

/**
 * The piece a place comes before again, as it was counted before a comment was put around it (`id`): its two marks count for
 * nothing. Right at its words it is outside them, as what is written there is; and past one that is on no words.
 */
export function placeAround({ pieces }, id, place) {
  const its = (at) => (pieces[at]?.mark?.of === "comment" && pieces[at].mark.id === id ? pieces[at].mark : null);
  let own = 0;
  for (let at = 0; ; at += 1) {
    const mark = its(at), past = mark && (!mark.opens || its(at + 1));
    if (!pieces[at] || (pieces[at].at - own >= place && !past)) return at;
    if (mark) own += markBytes;
  }
}

/** Whether a key goes toward the paragraph's end. */
export const goesOn = ({ key }, rightward) => key === "Delete" || key === (rightward ? "ArrowLeft" : "ArrowRight");
/** Whether it goes by words, or a line. */
export const byWords = ({ ctrlKey, altKey, metaKey }) => ctrlKey || altKey || metaKey;

/**
 * What goes of the pieces from one to another, in stretches: the words, and the marks of what begins and ends among them;
 * and those of a comment all of whose words go, wherever they are, but where something is written in their place.
 */
export function cutsOf(pieces, from, to, writes = false) {
  const inside = (at) => at >= from && at < to, pairs = new Map(), gone = new Set();
  pieces.forEach(({ mark }, at) => {
    if (!mark) return;
    const name = `${mark.of} ${mark.id}`;
    if (!pairs.has(name)) pairs.set(name, []);
    pairs.get(name)[mark.opens ? 0 : 1] = at;
  });
  const gap = pieces.findIndex((piece) => piece.unread);
  for (const [name, [begins, ends]] of pairs) {
    if (begins === undefined || ends === undefined) {
      // The other is before or after what was read, unless it may be in what is chosen and wasn't.
      const at = begins ?? ends;
      if (gap >= 0 && inside(at) && (begins === undefined ? at > gap : at < gap)) gone.add(at);
      continue;
    }
    const words = pieces.slice(begins, ends).flatMap(({ mark }, n) => (mark ? [] : [begins + n]));
    if (inside(begins) && inside(ends) || !writes && name.startsWith("comment") && words.length && words.every(inside)) gone.add(begins).add(ends);
  }
  const cuts = [];
  for (let at = Math.min(from, ...gone); at < Math.max(to, ...[...gone].map((one) => one + 1)); at += 1) {
    if (pieces[at].mark ? !gone.has(at) : !inside(at)) continue;
    if (cuts.at(-1)?.[1] === at) cuts.at(-1)[1] = at + 1;
    else cuts.push([at, at + 1]);
  }
  return cuts;
}

/**
 * What the key has to find chosen to do to letters what it says, or, erasing, the stretches to be taken out in its place
 * (`cuts`) where they are more than one; null where it does it as it is. `anchor` and `focus` are pieces of the line's.
 */
export function aimed({ pieces }, { anchor, focus, rightward }, event) {
  const mark = (piece) => pieces[piece]?.mark, on = goesOn(event, rightward);
  const past = (piece) => {
    while (on ? mark(piece) : mark(piece - 1)) piece += on ? 1 : -1;
    return piece;
  };
  const changed = (from, to) => (from === anchor && to === focus ? null : { anchor: from, focus: to });
  if (moving.has(event.key)) {
    // With something chosen an arrow alone goes to its edge.
    if (anchor !== focus && !event.shiftKey) return null;
    const to = past(focus);
    return changed(anchor === focus ? to : anchor, to);
  }
  const from = Math.min(anchor, focus), to = Math.max(anchor, focus);
  let cuts = cutsOf(pieces, from, to);
  if (!cuts.length) {
    const caret = past(anchor === focus ? focus : from), letter = on ? caret : caret - 1;
    // By words, or a line, or on to the next paragraph, the engine says itself how far the key goes.
    if (byWords(event) || !pieces[letter]) return changed(caret, caret);
    cuts = cutsOf(pieces, letter, letter + 1);
    if (cuts.length === 1 && cuts[0][1] - cuts[0][0] === 1) return changed(caret, caret);
  }
  if (cuts.length > 1) return { cuts };
  return cuts[0][0] === from && cuts[0][1] === to ? null : { anchor: cuts[0][0], focus: cuts[0][1] };
}

/** How many times over the key can come yet, a letter or a word at a time, before it is at a mark, or at the last letter by one it takes, or leaves the paragraph. */
export function roomFor({ pieces }, piece, event, rightward) {
  if (event.metaKey) return 0;
  const step = goesOn(event, rightward) ? 1 : -1, words = event.ctrlKey || event.altKey;
  // At a break its paragraph ends in, it is asked about again (page-break.js).
  let room = step > 0 && pieces.at(-1)?.breaks ? -1 : 0, space = true, at = step > 0 ? piece : piece - 1;
  for (; pieces[at] && !pieces[at].mark; at += step) {
    if (!words || space && !pieces[at].space) room += 1;
    ({ space } = pieces[at]);
  }
  return Math.max(0, room - (pieces[at] && erasing.has(event.key) ? 2 : 1));
}
