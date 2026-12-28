// Words chosen in a document or in a presentation's text, dragged elsewhere in it with the mouse. The engines took the press
// on them for one more press, and what was dragged over was chosen in their stead: the words went nowhere.
//
// So a press on what is chosen is kept from the engine while the button is down. Dragged, it moves the words: where they
// would go stands a caret, and let go of they are there, still chosen, in one step to undo. Not moved, the engine has the
// press as it is let go of: the caret goes where it was, as ever. Anything else is the engine's at once: a press where
// nothing is chosen, on cells or a picture, the second and third of a double and a triple press, one with a key held or
// another button, and a finger's.
//
// What is chosen is known ahead, looked at once the person or the page did something that may have changed it, so that a
// press waits for the engine's answer only where something is.
import { keepsCopied } from "./copied-before.js";
import { takenByEngine } from "./late-keys.js";
import { moveWords, order, texts } from "./moved-words.js";
import { oneStep } from "./one-step.js";
import { drawn, keysAfter, presses } from "./presses.js";

/** How far the mouse goes, in the page's points, before a press is a drag. */
const still = 5;
/** How long after something was done what is chosen is looked at. */
const looksIn = 100;
/** Near the view's top and foot a document scrolls: how near, and how far at most between two pictures and the next. */
const edge = 28, scrollsBy = 32;
/** What only asks. */
const asks = /^document\.|\.(?:commands|get|info|inspect|list|read|state|stats)$/u;

/** The engine that has the page. */
let engine = null;
/** The words that are chosen, as last looked, null where none are; and whether that may have changed since. */
let last = null, stale = false, timer = 0;
/** The press that is on what is chosen, or may be: what came of it, till the engine has it or the words are dragged. */
let press = null;

async function look() {
  const { own, text } = engine, looked = engine;
  stale = false;
  const words = await text.chosen(own).catch(() => null);
  if (looked === engine) last = words;
}
function mayChange() {
  if (!engine) return;
  stale = true;
  clearTimeout(timer);
  timer = setTimeout(() => stale && engine && void look(), looksIn);
}

const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const distance = (one, other) => Math.hypot(one.clientX - other.clientX, one.clientY - other.clientY);
const placeOf = ({ clientX, clientY }) => ({ canvas: press.canvas, x: clientX, y: clientY });

/** Whether a press is on the words chosen: on one of their letters, the one before the first and after the last being told from them by which side of the caret it is. */
async function isOn(words, at) {
  const { own, text } = engine, caret = await text.caretAt(own, at, words), { start, end } = words;
  if (caret?.place.in !== start.in) return false;
  const { place, x, y, height } = caret, aside = at.x - x;
  if (at.y < y - 2 || at.y > y + height + 2 || Math.abs(aside) > height) return false;
  const from = order(start, place), to = order(place, end);
  if (from < 0 && to < 0) return true;
  if (from > 0 || to > 0) return false;
  const next = await text.caretAt(own, { ...at, x: at.x + Math.sign(aside) * height }, words);
  return Boolean(next) && next.place.in === start.in && (from ? order(next.place, end) < 0 : order(start, next.place) < 0);
}

/** Gives the engine what came of the press so far, as it came, and leaves it the rest: what the person typed since comes after it. */
function letGo() {
  const { canvas, came } = press;
  ended();
  engine.control.pastes.press(canvas, came);
  mayChange();
}

/** The caret where the words would go, over the page. */
function caretShown({ x, y, height }) {
  press.caret ??= document.body.appendChild(Object.assign(document.createElement("div"), { ariaHidden: "true" }));
  // Seen on a page of any colour.
  Object.assign(press.caret.style, { position: "fixed", inset: "0 auto auto 0", zIndex: "1", width: "2px", height: `${height}px`, transform: `translate(${Math.round(x) - 1}px, ${y}px)`,
    background: "CanvasText", outline: "1px solid Canvas", pointerEvents: "none" });
}

/** Has the caret stand where the words would go now, one question after another. */
async function follow() {
  const one = press;
  if (one.following) return one.following;
  one.following = (async () => {
    for (let at = null; press === one && at !== one.at;) {
      at = one.at;
      const { own, text } = engine, { start, end } = one.words, caret = await text.caretAt(own, placeOf(at), one.words).catch(() => null);
      if (press !== one) return;
      // Among the words themselves they go nowhere.
      one.to = caret && !(caret.place.in === start.in && order(caret.place, start) >= 0 && order(caret.place, end) <= 0) ? caret.place : null;
      if (one.to) caretShown(caret);
      else one.caret = void one.caret?.remove();
    }
  })().finally(() => { one.following = null; });
  return one.following;
}

function drags() {
  const { canvas } = press;
  press.drags = true;
  press.cursor = canvas.style.cursor;
  canvas.style.cursor = "default";
  // What closes as something else is pressed hears of the press all the same.
  canvas.parentElement.dispatchEvent(new PointerEvent("pointerdown", press.came[0]));
  if (engine.text.view) void scrollsAtEdge(press).catch(() => undefined);
  void follow();
}
/** Scrolls the document while the words are held near its view's top or foot, or past them. The caret stands where they would go once it stands still. */
async function scrollsAtEdge(one) {
  const { own, text } = engine, { canvas } = one;
  let view = await text.view(own, canvas);
  for (let goes = false; view && press === one && !one.dropped;) {
    const { top, bottom, at } = view, { clientX, clientY } = one.at, by = Math.min(0, clientY - top - edge) + Math.max(0, clientY - bottom + edge);
    if (by) canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: Math.max(-scrollsBy, Math.min(scrollsBy, by)), clientX, clientY: Math.max(top + 1, Math.min(bottom - 1, clientY)), bubbles: true, cancelable: true }));
    await drawn();
    if (!by && !goes) continue;
    view = await text.view(own, canvas);
    const went = goes;
    goes = view?.at !== at;
    if (went && !goes) followAgain(one);
  }
}
/** The same place of the page has something else under it. */
function followAgain(one) {
  if (press !== one || !one.drags) return;
  one.at = new PointerEvent("pointermove", one.at);
  void follow();
}

/** The press is done with. */
function ended() {
  const { canvas, cursor, caret, done } = press;
  press = null;
  caret?.remove();
  if (cursor !== undefined) canvas.style.cursor = cursor;
  done();
}

/** Let go of, the words go where the caret stands. */
async function drop() {
  const one = press, { own, text, steps, copied } = engine;
  await follow();
  const { to, words } = one, stays = await text.stays?.(own);
  await text.back?.(own, words);
  // What is chosen is what was, whatever came meanwhile.
  const now = to && (await text.chosen(own));
  if (now && same(now.start, words.start) && same(now.end, words.end) && now.text === words.text) await steps.does(() => copied.without(() => moveWords(own, text, words, to)), words);
  await stays?.();
}
/** Not let go of, they stay, and are chosen as they were. */
async function stay({ words }) {
  const { own, text } = engine;
  if (!words.left) return;
  const stays = await text.stays(own);
  await text.back(own, words);
  await stays();
}

/** Whether what is pressed is what is chosen: then the press waits for what comes of it. */
async function asked(one) {
  const { own, text, copied } = engine;
  const words = await text.chosen(own), on = Boolean(words) && (await copied.may()) && (await isOn(words, placeOf(one.came[0])));
  if (press !== one) return;
  if (!on) return letGo();
  one.words = words;
  if (distance(one.at, one.came[0]) <= still) return;
  drags();
  if (one.came.some(({ type }) => type === "pointerup")) dropped();
}
/** Let go of: what comes now waits till the words are where they go. */
function dropped() {
  press.dropped = true;
  void engine.control.pastes.wait(drop().catch(() => undefined).then(() => (ended(), mayChange())));
}

/** Hears what the person does to the engine before whatever else does something with a press: it is read before them (engine-fit.js), and before an engine starts. */
function hear() {
  const on = (kinds, heard) => kinds.forEach((kind) => window.addEventListener(kind, (event) => engine && event.isTrusted && heard(event), true));
  const stops = (event) => event.stopImmediatePropagation();
  on(["pointerdown"], (event) => {
    // What comes while the words go in waits for it (keys-held.js).
    if (press?.dropped) return;
    if (press) letGoOrStay();
    const { target, button, pointerType, shiftKey, ctrlKey, metaKey } = event, { pastes } = engine.control;
    if (button || pointerType === "touch" || shiftKey || ctrlKey || metaKey || presses() !== 1) return;
    if (!(target instanceof HTMLCanvasElement) || !takenByEngine(target) || !pastes || pastes.holds(event) || (!last && !stale)) return;
    // Over a picture, a handle or a table's line the engine shows another hand than over words; in a slide's table over those as well.
    if (!["", "default", "text", ...(last?.start.cell ? ["move"] : [])].includes(target.style.cursor)) return;
    stops(event);
    press = { canvas: target, came: [event], at: event };
    const one = press;
    keysAfter(engine.control, new Promise((done) => { one.done = done; }));
    void asked(one).catch(() => press === one && letGo());
  });
  on(["mousedown"], (event) => {
    if (!press) return;
    stops(event);
    // The keys stay where they are.
    event.preventDefault();
    press.came.push(event);
  });
  on(["pointermove", "mousemove"], (event) => {
    if (!press || press.dropped) return;
    stops(event);
    // Let go of already, it is on its way elsewhere, and not dragging any more.
    if (press.came.some(({ type }) => type === "pointerup")) return;
    // Of the mouse's own moves, which the engine hears, the last is where it is dragged to.
    if (event.type === "mousemove") return void (press.came = [...press.came.filter(({ type }) => type !== "mousemove"), event]);
    press.at = event;
    if (press.drags) void follow();
    else if (press.words && distance(event, press.came[0]) > still) drags();
  });
  on(["pointerup"], (event) => {
    if (!press || press.dropped) return;
    stops(event);
    press.at = event;
    const far = distance(event, press.came[0]) > still;
    if (far && press.words && !press.drags) drags();
    if (press.drags) return dropped();
    press.came.push(event);
    // Dragged, it waits for what the engine says it is on; not moved, it is the engine's whatever that is, and at once: later, the next one came too soon after it.
    if (!far) letGo();
  });
  on(["mouseup", "click"], (event) => press && (stops(event), !press.drags && press.came.push(event)));
  on(["pointercancel"], () => press && letGoOrStay());
  on(["wheel"], () => press && setTimeout(followAgain, looksIn, press));
  on(["keydown"], (event) => {
    if (event.key !== "Escape" || !press?.drags) return;
    stops(event);
    event.preventDefault();
    letGoOrStay();
  });
  window.addEventListener("blur", () => press && letGoOrStay());
  for (const kind of ["pointerup", "keyup"]) window.addEventListener(kind, mayChange, true);
}
/** What is chosen stays so where it was being dragged; the engine has the press where it wasn't yet. */
function letGoOrStay() {
  if (press.dropped) return;
  if (!press.drags) return letGo();
  const one = press;
  ended();
  void engine.control.pastes.wait(stay(one));
}
if (globalThis.window) hear();

/** Has the words chosen be dragged elsewhere, in the word processor and the presentations. */
export function dragsWords(control, ext) {
  engine = null;
  last = null;
  stale = false;
  const text = texts[ext];
  if (!text) return;
  const own = Object.assign(Object.create(control), { ask: control.execute.bind(control) });
  const copied = keepsCopied(control, ext, own), steps = oneStep(control, ext), { execute } = control;
  control.steps = steps;
  engine = { control, own, text, copied, steps };
  control.execute = (command, ...rest) => {
    if (!asks.test(command)) mayChange();
    return execute.call(control, command, ...rest);
  };
}
