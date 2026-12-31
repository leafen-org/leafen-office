// How the words chosen in a document or in a presentation's text are moved elsewhere in it, for the mouse that drags them
// (dragged-words.js): by the engine's own cut and paste, which take all of their look along; it has no command for it.
//
// Where a press would put the caret the engine tells by putting it there. What is chosen is chosen again in the same
// drawing, or between two pictures of the page, so nothing of that shows.
//
// In a document they are cut and then put in, each once what is before it is done: a cut and a paste there ask what is
// chosen first, for a comment to stay on what is left of its words and to go along with all of them (comment-marks.js).
// Where words are to go that go on in the text is told from its paragraph's end, which stays as they are taken. On a
// slide, and in a document whose changes are tracked, those that go on are put in first and then taken from where they were.
import { taken } from "./presses.js";

const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
/** Whether a place in a text comes before another (-1), after it (1) or is the same: by the numbers of the paragraphs, then what is before it in its own. */
export function order(one, other) {
  const { length } = one.path, longer = other.path.length;
  for (let n = 0; n < Math.max(length, longer); n += 1) {
    const by = (one.path[n] ?? -1) - (other.path[n] ?? -1);
    if (by) return Math.sign(by);
  }
  return Math.sign(one.off - other.off);
}
/** Where a place is once what is from `start` to `end`, before it, is taken away. */
function pulledUp(place, { start, end }) {
  const level = end.path.length - 1, gone = end.path[level] - start.path[level], { path } = place;
  if (place.in !== end.in || path.length <= level || !path.slice(0, level).every((step, n) => step === end.path[n])) return place;
  if (path.length === level + 1 && path[level] === end.path[level]) return { ...place, path: start.path, off: start.off + place.off - end.off };
  return { ...place, path: path.with(level, path[level] - gone) };
}

/** How many drawings a command takes at the most, one that asks something first. */
const mostDrawings = 16;
/** Has the engine take commands together, each its name and what it is given, or what asks it otherwise: their answers, or why there is none, once it told them. */
async function told(control, calls) {
  const send = () => Promise.allSettled(calls.map((call) => (typeof call === "function" ? call() : control.ask(...call))));
  let done = false;
  const answers = (control.still ? control.still(send) : send()).finally(() => { done = true; });
  for (let drawings = 0; !done && drawings < mostDrawings; drawings += 1) {
    await taken();
    // They are answered a few promises after they are drawn.
    for (let promises = 0; !done && promises < 16; promises += 1) await null;
  }
  return answers;
}
/** What asks the engine something of a document before it is done: whatever is told with it that comes after would be done first. */
const asksFirst = new Set(["edit.cut", "edit.paste", "edit.undo"]);
/** The same with what comes after such a one told once that is done, as far as one that the engine wouldn't do. */
async function inTurn(control, calls) {
  const answers = [];
  for (let from = 0, to; from < calls.length && !answers.some(({ status }) => status === "rejected"); from = to) {
    to = calls.findIndex(([name], n) => n >= from && asksFirst.has(name)) + 1 || calls.length;
    answers.push(...(await told(control, calls.slice(from, to))));
  }
  return answers;
}
const valueOf = ({ value, reason, status }) => {
  if (status === "rejected") throw reason;
  return value;
};
const answersOf = async (control, calls) => (await told(control, calls)).map(valueOf);

const inside = ([left, top, width, height], x, y) => x >= left && x <= left + width && y >= top && y <= top + height;
/** A point of the page in the engine's own points, and how large those are. */
function inEngine({ canvas, x, y }, { window: [width] }) {
  const on = canvas.getBoundingClientRect(), scale = on.width / width;
  return { on, scale, x: (x - on.x) / scale, y: (y - on.y) / scale };
}

/** How far beside what is chosen a press may still be on it, in heights of its line. */
const beside = 1;

/** Whether a place of a document, as its layout tells it, is in the engine's view. */
function isSeen(place, { canvasRect, pages, pageIndexes }, sizes) {
  const on = pages[pageIndexes.indexOf(place?.page)];
  if (!on || !canvasRect) return Boolean(on);
  const y = on[1] + (place.y * on[2]) / sizes[place.page].w;
  return y >= canvasRect[1] && y + (place.h * on[2]) / sizes[place.page].w <= canvasRect[1] + canvasRect[3];
}

/** Words in a document. A place: its paragraph by its `path`, the bytes before it (`off`), and the text it is `in`: the body, a header, a note, a box. */
const inDocument = {
  place: ({ path, off, story }) => ({ path, off, story, in: JSON.stringify(story) }),
  /** What is chosen, where it is words in one body or one cell; null for anything else. */
  async chosen(control) {
    const { anchor, focus, text } = (await control.ask("document.selection", {})) ?? {};
    if (!anchor || !focus || same(anchor, focus) || !same(anchor.story, focus.story)) return null;
    // From one cell to another it is the cells.
    if (anchor.path.length !== focus.path.length || !anchor.path.slice(0, -1).every((step, n) => step === focus.path[n])) return null;
    const [start, end] = [anchor, focus].map(this.place).sort(order);
    return { start, end, text, again: [["select.range", { anchor, focus }]] };
  },
  /**
   * Whether a press at a place is where words stand, as the document shows now: between their first line and their last, and
   * there not before the first nor past the last. Asked ahead of any press, it is told with no answer waited for; what of it
   * is beside the words the engine says once it is asked (caretAt).
   */
  async standsAt(control, { start, end }) {
    const at = [start, end].map(({ path, off, story }) => ({ path, off, story }));
    const [seen, { places: [first, last] }] = await Promise.all([control.uiInspect(), control.ask("document.layout", { at })]);
    const lineOf = (place, without) => {
      const page = seen.pages[seen.pageIndexes.indexOf(place?.page)];
      // On a page that isn't shown, it is over the first that is, or under the last.
      if (!page) return { x: without, top: without, foot: without, h: 0 };
      const scale = page[2] / place.pageWidth, top = page[1] + place.y * scale, h = place.h * scale;
      return { x: page[0] + place.x * scale, top, foot: top + h, h };
    };
    if (!first || !last) return null;
    const [from, to] = [lineOf(first, -Infinity), lineOf(last, Infinity)];
    return (canvas, { clientX, clientY }) => {
      const { x, y } = inEngine({ canvas, x: clientX, y: clientY }, seen);
      if (y < from.top - 2 || y > to.foot + 2 || (seen.canvasRect && !inside(seen.canvasRect, x, y))) return false;
      return (y > from.foot || x >= from.x - from.h * beside) && (y < to.top || x <= to.x + to.h * beside);
    };
  },
  /** From where to where the document shows on the page, down it, and what stands there now. */
  async view(control, canvas) {
    const seen = await control.uiInspect(), { on, scale } = inEngine({ canvas, x: 0, y: 0 }, seen), [, top, , height] = seen.canvasRect ?? [];
    return seen.canvasRect ? { top: on.y + top * scale, bottom: on.y + (top + height) * scale, at: `${seen.pageIndexes[0]} ${seen.pages[0]?.[1]}` } : null;
  },
  /**
   * Where the caret would stand for a press at a point, and what it would take of the page then; null beside the document's
   * pages. The words are `left` where they are out of view, and chosen again by `back`: the engine brings what it chooses
   * into view, and the document would go there and back each time.
   */
  async caretAt(control, there, words) {
    const [seen, { pages }, { places: [chosen] }] = await answersOf(control, [() => control.uiInspect(), ["document.layout", {}], ["document.layout", { at: [words.again[0][1].focus] }]]);
    const { x, y } = inEngine(there, seen);
    const on = seen.pages.findIndex((page) => inside(page, x, y));
    if (seen.dialog || on < 0 || (seen.canvasRect && !inside(seen.canvasRect, x, y))) return null;
    const [left, top, width] = seen.pages[on], page = seen.pageIndexes[on], points = pages[page].w / width;
    words.left = !isSeen(chosen, seen, pages);
    const [{ focus }] = await answersOf(control, [["caret.set", { page, x: (x - left) * points, y: (y - top) * points }], ...(words.left ? [] : words.again)]);
    const [{ places: [stands] }] = await answersOf(control, [["document.layout", { at: [focus] }]]);
    if (stands?.page !== page) return null;
    const { on: canvas, scale } = inEngine(there, seen);
    return { place: this.place(focus), x: canvas.x + (left + stands.x / points) * scale, y: canvas.y + (top + stands.y / points) * scale, height: (stands.h / points) * scale };
  },
  back: (control, words) => words.left && told(control, words.again),
  /** What has the document stand in its view as it does now: the words are brought into view where they were, and where they go. */
  async stays(control) {
    const { pages, pageIndexes } = await control.uiInspect();
    return async () => {
      const now = await control.uiInspect(), on = now.pageIndexes.find((page) => pageIndexes.includes(page));
      if (on === undefined || !now.canvasRect) return;
      const [left, top, width, height] = now.canvasRect, [was, is] = [pages[pageIndexes.indexOf(on)], now.pages[now.pageIndexes.indexOf(on)]];
      const by = { dx: was[0] - is[0], dy: was[1] - is[1] };
      if (Math.max(Math.abs(by.dx), Math.abs(by.dy)) >= 1) await told(control, [() => control.request("ui.wheel", { x: left + width / 2, y: top + height / 2, ...by })]);
    };
  },
  caret: ["document.selection", {}],
  caretIn: ({ focus }) => inDocument.place(focus),
  put: ({ path, off, story }) => [["caret.set", { pos: { path, off, story } }]],
  choose: (start, end) => [["select.range", { anchor: { path: start.path, off: start.off, story: start.story }, focus: { path: end.path, off: end.off, story: end.story } }]],
  paste: ["edit.paste", { privateClipboard: true }],
  inTurn: true,
  /** Whether words that go on in the text are cut before they are put in: with changes tracked they stay where they were, struck out. */
  cutsFirst: async (control) => !(await answersOf(control, [["file.info", {}]]))[0]?.trackChanges,
  /** How many bytes there are from a place to its paragraph's end. */
  async toEnd(control, { path, story, off }) {
    const [{ paragraph }] = await answersOf(control, [["document.paragraph", { path, story }]]);
    return new TextEncoder().encode(paragraph.text).length - off;
  },
  /** Chooses the words where they went: by `ways`, the likeliest first, as what is taken away stays in a document whose changes are tracked. */
  async chooseAgain(control, ways, { text }) {
    for (const [start, end] of ways) {
      const now = (await told(control, [...this.choose(start, end), ["document.selection", {}]])).at(-1).value;
      if (now?.text === text) return;
    }
    await told(control, this.put(ways[0][1]));
  },
};

/** How high a line is for the size of its letters. */
const lineOf = 1.2;
/** Words in a shape's text or a table's cell on a slide. A place: its paragraph, the letters before it, and the `shape` and `cell` it is `in`. */
const onSlide = {
  place: ({ shape, cell = null }, [paragraph, off]) => ({ path: [paragraph], off, shape, cell, in: JSON.stringify([shape, cell]) }),
  async chosen(control) {
    const [{ selection: { text, slide, target } }, ui] = await Promise.all([control.ask("document.inspect", {}), control.uiInspect()]);
    if (!text || text.notes || same(text.anchor, text.caret) || ui.dialog || ui.showing || ui.tool?.kind !== "select" || target?.kind !== "slides") return null;
    const [anchor, caret] = [text.anchor, text.caret].map((at) => this.place(text, at));
    return { start: [anchor, caret].sort(order)[0], end: [anchor, caret].sort(order)[1], slide, again: this.choose(anchor, caret) };
  },
  /** Whether a press at a place is on the box the words are in, as the slide shows now (as inDocument has it). */
  async standsAt(control, { start: { shape } }) {
    const [seen, { shapes }] = await Promise.all([control.uiInspect(), control.ask("slide.inspect", {})]);
    const boxOf = (all) => all.flatMap((one) => (one.id === shape ? [one] : boxOf(one.children ?? [])));
    const [box] = boxOf(shapes), { slideRect, canvasScale } = seen;
    if (!box || !slideRect) return null;
    const [left, top, width, height] = box.box, middle = [left + width / 2, top + height / 2], turn = ((box.rotation ?? 0) * Math.PI) / 180;
    // Turned, it is in the box around it.
    const [w, h] = [Math.abs(width * Math.cos(turn)) + Math.abs(height * Math.sin(turn)), Math.abs(width * Math.sin(turn)) + Math.abs(height * Math.cos(turn))];
    return (canvas, { clientX, clientY }) => {
      const { x, y } = inEngine({ canvas, x: clientX, y: clientY }, seen);
      return inside([slideRect[0] + (middle[0] - w / 2) * canvasScale, slideRect[1] + (middle[1] - h / 2) * canvasScale, w * canvasScale, h * canvasScale], x, y);
    };
  },
  async caretAt(control, there, words) {
    const seen = await control.uiInspect(), { x, y, scale } = inEngine(there, seen), { canvasRect, slideRect, canvasScale } = seen;
    if (!canvasRect || !slideRect || !inside(canvasRect, x, y)) return null;
    const point = { x: (x - slideRect[0]) / canvasScale, y: (y - slideRect[1]) / canvasScale };
    const press = () => control.request("ui.pointer", { events: [{ kind: "down", ...point }, { kind: "up", ...point }] });
    // Drawn so, but not shown: the box the engine types through stands halfway up the caret till what was chosen is chosen again.
    const pressed = told(control, [press, ["document.inspect", {}], ["format.state", {}]]);
    await taken();
    const box = there.canvas.parentElement.querySelector(":scope > input").getBoundingClientRect(), again = told(control, words.again);
    const [, { selection: { text } }, { size }] = (await pressed).map(valueOf);
    await again;
    if (!text || text.notes || text.shape !== words.start.shape) return null;
    const height = (size ?? 18) * lineOf * canvasScale * scale;
    return { place: this.place(text, text.caret), x: box.x, y: box.y + (box.height - height) / 2, height };
  },
  caret: ["document.inspect", {}],
  caretIn: ({ selection: { text } }) => onSlide.place(text, text.caret),
  put: (at) => onSlide.choose(at, at),
  choose: ({ shape, cell, path: [first], off }, { path: [last], off: to }) => [["text.edit", { id: shape, ...(cell ? { cell } : {}) }], ["text.select", { anchor: [first, off], caret: [last, to] }]],
  paste: ["edit.paste", {}],
  chooseAgain: (control, [[start, end]]) => told(control, onSlide.choose(start, end)),
};

/** For the formats whose engine's words can be moved: what is chosen, where a press would put the caret, and the commands for the rest. */
export const texts = { docx: inDocument, pptx: onSlide };

/** What changes the document, a step each to undo. */
const changes = new Set(["edit.cut", "edit.paste", "text.delete"]);
/** With one of `calls` refused, takes back those that were done and chooses the words again where they were. */
async function takenBack(control, calls, answers, { again }) {
  const steps = calls.filter(([name], n) => changes.has(name) && answers[n]?.status === "fulfilled");
  await inTurn(control, [...steps.map(() => ["edit.undo", {}]), ...again]);
  return null;
}
/** Moves the words chosen, as `text.chosen` tells them, `to` a place that isn't among them, and chooses them there. Answers how many steps that was, null where the engine wouldn't, and nothing is changed. */
export async function moveWords(control, text, words, to) {
  const { start, end } = words, tell = text.inTurn ? inTurn : told, puts = (at) => [...text.put(at), text.paste, text.caret];
  let calls = [], answers = [];
  const does = async (more) => {
    calls = [...calls, ...more];
    answers = [...answers, ...(await tell(control, more))];
    return !answers.some(({ status }) => status === "rejected");
  };
  const caretAfter = () => text.caretIn(answers[calls.indexOf(text.caret)].value);
  if (to.in === start.in && order(to, start) < 0) {
    if (!(await does([["edit.cut", {}], ...puts(to)]))) return takenBack(control, calls, answers, words);
    await text.chooseAgain(control, [[to, caretAfter()]], words);
  } else if (await text.cutsFirst?.(control)) {
    // In the paragraph the words end in, marks stay or go besides them.
    const near = pulledUp(to, words), left = to.in === end.in && same(to.path, end.path) ? await text.toEnd(control, to) : null;
    if (!(await does([["edit.cut", {}]]))) return takenBack(control, calls, answers, words);
    const further = left === null ? 0 : await text.toEnd(control, near).then((is) => is - left, () => null), at = { ...near, off: near.off + further };
    if (further === null || !(await does(puts(at)))) return takenBack(control, calls, answers, words);
    await text.chooseAgain(control, [[at, caretAfter()]], words);
  } else {
    if (!(await does([["edit.copy", {}], ...puts(to), ...text.choose(start, end), ["text.delete", {}]]))) return takenBack(control, calls, answers, words);
    const last = caretAfter();
    await text.chooseAgain(control, [[to, last].map((place) => pulledUp(place, words)), [to, last]], words);
  }
  return 2;
}
