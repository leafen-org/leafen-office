// Words chosen in a document or in a presentation's text, dragged elsewhere in it with the mouse. The engines took the press
// on them for one more press, and what was dragged over was chosen in their stead: the words went nowhere.
//
// So a press on what is chosen is kept from the engine while the button is down. Dragged, it moves the words: where they
// would go stands a caret, and let go of they are there, still chosen, in one step to undo. Not moved, the engine has the
// press as it is let go of: the caret goes where it was, as ever. Anything else is the engine's at once: a press where
// nothing is chosen, on cells or a picture, the second and third of a double and a triple press, one with a key held or
// another button, and a finger's.
//
// No other press waits for an answer: what is chosen, and where on the page it stands, is known ahead, looked at once the
// person or the page did something that may have changed either. A press anywhere else, or made before that is known, goes to
// the engine as it comes, and so does all else that hears of presses. Kept till the engine had said what each was on, they
// came late, and on a slow computer after what came next: a letter took the place of what was chosen before.
import { keepsCopied } from "./copied-before.js";
import { takenByEngine } from "./late-keys.js";
import { moveWords, order, texts } from "./moved-words.js";
import { oneStep } from "./one-step.js";
import { drawn, keysAfter, modifiers, presses, taken } from "./presses.js";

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
/** The words that are chosen and where they stand, as last looked: null where none are, or what was done since may have changed that. How often the person did what may have changed it. */
let last = null, times = 0, timer = 0;
/** The press that is where what is chosen stands: what came of it, till the engine has it or the words are dragged. */
let press = null;

async function look() {
  const { control, own, text } = engine, now = times;
  // Keys and pastes that wait are the engine's first.
  await control.pastes?.settled();
  if (now !== times) return;
  const words = await text.chosen(own).catch(() => null), on = words && (await text.standsAt(own, words).catch(() => null));
  if (now === times) last = on && { words, on };
}
/**
 * Looks again, soon. What is being looked at meanwhile counts all the same: a document's page asks its engine something
 * again and again, and on a slow computer no look was over before the next question.
 */
function looksAgain() {
  if (!engine) return;
  clearTimeout(timer);
  timer = setTimeout(() => engine && void look(), looksIn);
}
/** The person did something: what was known is no more. */
function mayChange() {
  last = null;
  times += 1;
  looksAgain();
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

/** An event as it was made, but now, and `at` the place of another. */
function madeNow(event, { clientX, clientY, screenX, screenY }) {
  const init = {};
  for (const name in event) init[name] = event[name];
  return new event.constructor(event.type, { ...init, clientX, clientY, screenX, screenY });
}
/**
 * Gives the engine what came of the press so far, in its order, and leaves it the rest: what the person typed since comes
 * once it has it. It is as of now, not as of when it was made: one held for long and not moved, or by a hand that shook, is
 * a press at one place as any is, and not the beginning of a drag, which would leave what was chosen, or a letter it came
 * over, for the next letter to take the place of.
 */
function letGo() {
  const { canvas, came, at } = press, far = distance(at, came[0]) > still;
  ended(() => {
    engine.control.pastes.press(canvas, came.filter(({ type }) => far || type !== "mousemove").map((event) => madeNow(event, far ? event : came[0])));
    return taken();
  });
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

/** The press is done with, and the keys go on once what is still done of it (`does`) is. */
function ended(does = () => undefined) {
  const { canvas, cursor, caret, done } = press;
  press = null;
  caret?.remove();
  if (cursor !== undefined) canvas.style.cursor = cursor;
  void Promise.resolve(does()).then(done, done);
}

/** Let go of, the words go where the caret stands. */
async function drop() {
  const one = press, { control, own, text, copied } = engine;
  await follow();
  const { to, words } = one, stays = await text.stays?.(own);
  await text.back?.(own, words);
  // What is chosen is what was, whatever came meanwhile.
  const now = to && (await text.chosen(own));
  if (now && same(now.start, words.start) && same(now.end, words.end) && now.text === words.text) await control.steps.does(() => copied.without(() => moveWords(own, text, words, to)), words);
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

/**
 * Moved, whether what is pressed is what is chosen: then it is dragged, else the engine has the press. It is asked of no
 * press that isn't moved: the engine tells by having the caret put there and what was chosen chosen again, which came after
 * the press as that was let go of meanwhile, and the next letter took the place of the words.
 */
async function asked(one) {
  const { own, text, copied } = engine;
  const words = await text.chosen(own), on = Boolean(words) && (await copied.may()) && (await isOn(words, placeOf(one.came[0])));
  if (press !== one) return;
  if (!on) return letGo();
  one.words = words;
  drags();
  if (one.came.some(({ type }) => type === "pointerup")) dropped();
}
/** Asks so, once, of a press that is moved. */
const moved = (one) => void (one.asked ??= asked(one).catch(() => press === one && letGo()));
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
    if (!last || button || pointerType === "touch" || shiftKey || ctrlKey || metaKey || presses() !== 1) return;
    if (!(target instanceof HTMLCanvasElement) || !takenByEngine(target) || !pastes || pastes.holds(event) || !last.on(target, event)) return;
    // Over a picture, a handle or a table's line the engine shows another hand than over words; in a slide's table over those as well.
    if (!["", "default", "text", ...(last.words.start.cell ? ["move"] : [])].includes(target.style.cursor)) return;
    stops(event);
    press = { canvas: target, came: [event], at: event };
    const one = press;
    keysAfter(engine.control, new Promise((done) => { one.done = done; }));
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
    else if (distance(event, press.came[0]) > still) moved(press);
  });
  on(["pointerup"], (event) => {
    if (!press || press.dropped) return;
    stops(event);
    press.at = event;
    if (press.drags) return dropped();
    press.came.push(event);
    // Moved, it waits for what the engine says it is on; not moved, it is the engine's whatever that is, and at once: later, the next one came too soon after it.
    if (press.asked || distance(event, press.came[0]) > still) moved(press);
    else letGo();
  });
  on(["mouseup", "click"], (event) => press && (stops(event), !press.drags && press.came.push(event)));
  on(["pointercancel"], () => press && letGoOrStay());
  on(["wheel"], () => (press ? setTimeout(followAgain, looksIn, press) : mayChange()));
  on(["keydown"], (event) => {
    if (event.key !== "Escape" || !press?.drags) return;
    stops(event);
    event.preventDefault();
    letGoOrStay();
  });
  window.addEventListener("blur", () => press && letGoOrStay());
  // A key held for what is done with others does nothing by itself: held as the words are dragged, they are known still.
  for (const kind of ["pointerup", "keydown", "keyup", "resize"]) window.addEventListener(kind, ({ key }) => press || modifiers.has(key) || mayChange(), true);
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
  times += 1;
  const text = texts[ext];
  if (!text) return;
  const own = Object.assign(Object.create(control), { ask: control.execute.bind(control) });
  const copied = keepsCopied(control, ext, own);
  // What a person types in a presentation is told of here too, by one that takes this one's place (typed-together.js).
  control.steps = oneStep(control, ext);
  const { execute } = control;
  engine = { control, own, text, copied };
  control.execute = (command, ...rest) => {
    if (asks.test(command)) return execute.call(control, command, ...rest);
    // The page's own, as it is asked for, and once it is done: an undo of several steps takes longer than what is chosen is
    // looked at after. What is known stays till then: the page keeps the file, or reads its comments, by itself every now and
    // then. Words not chosen any more are asked about anew as they are dragged.
    looksAgain();
    const done = execute.call(control, command, ...rest);
    void Promise.resolve(done).then(looksAgain, looksAgain);
    return done;
  };
}
