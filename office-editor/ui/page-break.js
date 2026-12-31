// A page broken in a document ends the paragraph it is in, as word processors have it end. The engine puts the break in
// the paragraph and leaves the words on both sides of it one: a heading made of the first line of the new page made one of
// the last line of the page before, the two were aligned and listed together, and until something was typed the caret
// stood on under the words it had left. So the break and the paragraph's end are put in together, by whichever way a
// page is broken — the key, the menu, the menus' search —, and undone together, apart from what was typed before them and
// after. The line of the new page is what Enter would have made there: the text after a heading, another item of a list.
//
// After the break and before the paragraph's end is a place that is no longer the new page's: the engine shows the caret
// there under the words of the page before, and has what is typed there on the new one. A press on the paper under those
// words put it there, and so did the arrows. So the caret comes to rest before the break, an arrow goes on past it, and
// Delete there takes what one Backspace at the new page's start does.
//
// In a table's cell nothing is broken: the engine put a break among the cell's words, where no page ends by it, so neither
// it nor what is chosen there is touched, and one a file came with stays. In a header or a note the engine does what it
// does. A document that came with words on both sides of a break in one paragraph keeps them so.

const isBreak = (command, params) => command === "text.pageBreak" || command === "insert.pageBreak" || (command === "layout.break" && params?.kind === "page");
/** And a column. A section's break the engine refuses in a cell itself, and the page sends it with what the section is then given, all at that moment, for one undo (oneUndo.ts): it goes at once. */
const breaks = (command, params) => isBreak(command, params) || command === "text.columnBreak" || (command === "layout.break" && params?.kind === "column");
const inBody = ({ story, path }) => story === "body" && path.length === 1;
const inCell = ({ path }) => path.length > 1;
/** Whether a page broken over what is chosen from one place to another ends the paragraph there too. */
export const endsBroken = (one, other) => inBody(one) && inBody(other);
const bytes = new TextEncoder();
const mark = "\f";
const unlike = (one, other) => JSON.stringify(one.props) !== JSON.stringify(other.props);

/** Has each command that breaks a page end the paragraph there too. */
export function breaksEndParagraphs(control) {
  const run = control.execute;
  const breakHere = async (...asked) => {
    const { anchor, focus } = await run.call(control, "document.selection", {});
    if (inCell(anchor) || inCell(focus)) return undefined;
    if (!isBreak(...asked) || !endsBroken(anchor, focus)) return run.call(control, ...asked);
    const line = { story: "body", path: [Math.min(anchor.path[0], focus.path[0]) + 1], off: 0 };
    // Put where it is, the caret ends the step of whatever was typed there: what comes after is one of its own to undo.
    const [, , now] = await Promise.all([
      JSON.stringify(anchor) === JSON.stringify(focus) ? run.call(control, "caret.set", { pos: focus }) : run.call(control, "select.range", { anchor, focus }),
      run.call(control, "text.insert", { text: `${mark}\n`, paragraphs: true }),
      run.call(control, "caret.set", { pos: line }),
    ]);
    return now;
  };
  /** The break on its way: another, by the key pressed twice, goes where that one leaves the caret. */
  let last = Promise.resolve();
  control.execute = (command, params, ...rest) => {
    if (!breaks(command, params)) return run.call(control, command, params, ...rest);
    const broken = last.then(() => breakHere(command, params, ...rest));
    last = broken.catch(() => undefined);
    return broken;
  };
}

/** Whether Backspace at a caret is for what is before its paragraph: a page's break, where the one before ends in one. */
export const atLineStart = ({ away, apart, anchor, focus, where }, { key, ctrlKey, altKey, metaKey }) =>
  key === "Backspace" && !(ctrlKey || altKey || metaKey) && !away && !apart && anchor === 0 && focus === 0 && inBody(where) && where.path[0] > 0;

/** Whether a paragraph as read (comment-marks.js) has the caret alone right at the break it ends in: 1 after it, 0 before it, null for elsewhere. */
export function atBreak({ away, apart, anchor, focus, where, own, pieces }) {
  if (away || apart || anchor !== focus || !inBody(where) || !own.text.endsWith(mark)) return null;
  return focus === pieces.length ? 1 : focus === pieces.length - 1 ? 0 : null;
}

/** Whether a key pressed there is for what the break and the paragraph's end are one of: Delete, and the arrows past them. */
export const pastBreak = (read, { key, shiftKey, ctrlKey, altKey, metaKey }) => !(shiftKey || ctrlKey || altKey || metaKey) && !read.rightward
  && (key === "ArrowLeft" ? atLineStart(read, { key: "Backspace" }) : (key === "Delete" || key === "ArrowRight") && atBreak(read) !== null);

/** The start of the paragraph after a break the caret is at, and its make; null where that is a table or nothing: words go after the break there too. */
export async function afterBreak(ask, { where: { story, path: [at] } }) {
  const next = { story, path: [at + 1] }, { paragraph } = (await ask("document.paragraph", next).catch(() => null)) ?? {};
  return paragraph ? { start: { ...next, off: 0 }, props: paragraph.props } : null;
}

/**
 * What one Backspace at the start of a page takes, for the page broken before it to be whole again: the break and the end
 * of its paragraph, or the break alone where it is all its paragraph holds and this one is of another make, which it
 * would lose to it. Null where the paragraph before ends in no break. `ask` asks the engine, `own` is the paragraph's own.
 */
export async function breakBefore(ask, { own, where: { story, path: [at] } }) {
  const before = { story, path: [at - 1] };
  const { paragraph } = await ask("document.paragraph", before);
  if (!paragraph?.text?.endsWith(mark)) return null;
  const end = bytes.encode(paragraph.text).length, alone = paragraph.text === mark && unlike(paragraph, own);
  return { anchor: { ...before, off: end - 1 }, focus: alone ? { ...before, off: end } : { story, path: [at], off: 0 }, alone };
}

/**
 * What a key at a break has chosen first: for an arrow, instead of it, the place past the break (`caret`), and for Delete
 * the break with the end of its paragraph. Null where the key is the engine's as it is.
 */
export async function overBreak(ask, read, { key }) {
  if (key === "ArrowLeft") return breakBefore(ask, read).then((broken) => broken && { caret: broken.anchor });
  const next = await afterBreak(ask, read);
  if (!next || key === "ArrowRight") return next && { caret: next.start };
  return read.pieces.length === 1 && unlike(read.own, next) ? null : { anchor: { ...read.where, off: read.pieces.at(-1).at }, focus: next.start };
}
