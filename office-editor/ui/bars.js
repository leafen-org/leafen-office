// The bars a file is scrolled by, which an engine draws on its canvas with all else. A browser's own bar takes the keys
// from nobody: who scrolls by it goes on writing where they were. A press on an engine's was one on its canvas, and the
// browser gave the keys to that: a comment being written beside the page, the words looked for, a cell's note, the file's
// name at the head lost them, and what was typed on was written in the file, over what was chosen there — the very words
// the comment was on. So whatever of the page's has the keys keeps them as a bar is pressed. (A box of the word
// processor's own is given them back: keys-after-press.js.)
//
// An engine doesn't tell where its bars are, but what it shows the file in: they are at the end of that and at its foot.
import { takenByEngine } from "./late-keys.js";

/** How wide the bars are, and how much an engine keeps free on each side of what is wider than its view, in its own points; and how high the row of a sheet's tabs is. */
const wide = { wordcraft: 18, deckcraft: 10, gridcraft: 14 };
const free = { wordcraft: 18, deckcraft: 28 };
const tabsHigh = 32;

/** What a view that begins at `left` and `top` has at a place: its bar down, where it has one (`down`), its bar across (`across`), or null. */
function inView([left, top, width, height], thick, x, y, down, across) {
  const right = left + width, foot = top + height;
  if (x < left || y < top || x > right || y > foot) return null;
  const [atEnd, atFoot] = [down && x > right - thick, across && y > foot - thick];
  return atEnd === atFoot ? null : atEnd ? "down" : "across";
}

const barsAt = {
  // Its pages stand in the middle of the view, or, wider than it, next to the ruler: only then is there a bar across.
  wordcraft: ({ canvasRect: view, pages }, x, y) => view && inView(view, wide.wordcraft, x, y, true, pages?.[0]?.[0] <= view[0] + 2 * free.wordcraft + 0.5),
  deckcraft: ({ canvasRect: view, slideRect: slide }, x, y) => view && slide && inView(view, wide.deckcraft, x, y, ...[3, 2].map((size) => slide[size] + 2 * free.deckcraft > view[size] + 1)),
  // Past its cells; the one across is in the row of the tabs, somewhere after them.
  gridcraft: ({ grid }, x, y) => {
    if (!grid) return null;
    const [left, top, width, height] = grid, foot = top + height;
    return y > foot && y <= foot + tabsHigh ? "tabs" : inView([left, top, width + wide.gridcraft, height], wide.gridcraft, x, y, true, false);
  },
};

/** How many drawings after a press is let go of the engine may ask for the keys for it. */
const settles = 4;
const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
const letGo = async () => {
  await new Promise((done) => ["pointerup", "pointercancel"].forEach((kind) => window.addEventListener(kind, done, { capture: true, once: true })));
  for (let frames = 0; frames < settles; frames += 1) await frame();
};

/** Has `on` keep the keys while `lasts`: the engine asks for them itself as it is pressed, for its canvas or for a box beside it. */
function keepsKeys(on, canvas, lasts) {
  const its = [canvas, ...canvas.parentElement.querySelectorAll(":scope > input")].filter((one) => !Object.hasOwn(one, "focus"));
  for (const one of its) one.focus = (options) => document.activeElement !== on && HTMLElement.prototype.focus.call(one, options);
  void lasts.finally(() => its.forEach((one) => delete one.focus));
}

/**
 * Has the bars of the engine starting on `canvas` take the keys from nothing of the page's. `control` answers the
 * engine's own control calls, once it is ready, and has `onBar` since: whether an event of the mouse is on a bar.
 */
export function barsTakeNoKeys(app, canvas, control) {
  let seen = null;
  const barUnder = ({ target, clientX, clientY }) => {
    if (target !== canvas || !seen?.window || seen.dialogs?.length || seen.dialog || seen.backstage || seen.ui?.backstage || seen.showing) return null;
    const { left, top, width } = canvas.getBoundingClientRect(), scale = seen.window[0] / width;
    return barsAt[app](seen, (clientX - left) * scale, (clientY - top) * scale);
  };
  canvas.addEventListener(`${app}:ready`, () => queueMicrotask(() => {
    const engine = control();
    if (!engine) return;
    const { uiInspect } = engine;
    engine.uiInspect = async () => (seen = await uiInspect.call(engine));
    engine.onBar = (event) => ["down", "across"].includes(barUnder(event));
  }), { once: true });
  // In that row it isn't told what was pressed: another sheet that comes by it has the keys, as by any press on its tab.
  const sheet = async () => (await control().docInspect()).activeSheet;
  const tabsPressed = async (on, over) => {
    const was = await sheet();
    await over;
    if ((await sheet()) !== was && document.activeElement === on) canvas.focus({ preventScroll: true });
  };
  let bar = null;
  // Before the engine hears of it.
  window.addEventListener("pointerdown", (event) => {
    const { activeElement: on } = document;
    bar = event.isTrusted && on && on !== document.body && !takenByEngine(on) ? barUnder(event) : null;
    if (!bar) return;
    const over = letGo();
    keepsKeys(on, canvas, over);
    if (bar === "tabs") void tabsPressed(on, over).catch(() => undefined);
  }, true);
  window.addEventListener("mousedown", (event) => bar && event.preventDefault(), true);
}
