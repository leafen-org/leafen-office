// What a person types right after a paste comes after it, and so after a copy or a cut. Each asks the engine something
// first — whether one of its own boxes has the keys (pasting.js), what is chosen, what is just being copied — and the
// engine answers as it draws: where it draws slowly, letters typed on at once went in before what was pasted, an Enter
// broke the line before it, an undo undid what was done before it, and an arrow took what was chosen from under the
// copy. So while one is on its way the engine isn't handed what comes, and has it all once that has gone to it, in its
// order and as it came: in one go, as it has anything that comes between two of its drawings.
//
// The letters are written in the engine's own box all the while, by the browser and by whatever input method the person
// has: nothing of theirs is taken from it, nor made again, so that a letter being put together out of several keys goes
// on through the wait and after it. The engine is shown the box as it was (letter-kept.js) and told of nothing. A key
// that writes nothing — an Enter, an arrow, a shortcut — is kept, and pressed again in its place among the letters.
//
// A press of the mouse is kept the same way: elsewhere on the document it had the paste land there, or took what was
// chosen from under a copy or a cut the engine had not come to yet. Of a press and a key that came between two of its
// drawings the engine doesn't tell which was first — a sheet pastes in the cell before the one pressed —: it draws
// after a press, and where the mouse goes on, before what comes next. Nor of a shortcut and the letters around it: a
// heading's keys made one of the line written after them. It draws before a shortcut, and after.
import { altGr } from "./alt-gr.js";
import { clipboardEvent } from "./clipboardEvent.js";
import { boxKept } from "./letter-kept.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { pressWork } from "./presses.js";
import { asMade } from "./presses-as-made.js";

/** The longest anything is waited for: past it what waits is given, that done or not. */
const most = 10_000;
/** How many drawings that takes at the most as the page is left. */
const mostDrawings = 16;
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);
/** The keys that write nothing themselves. Any other is a letter's, or on its way to one, and the box has what comes of it. */
const acts = new Set(["Enter", "Tab", "Backspace", "Delete", "Insert", "Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown",
  "F1", "F2", "F3", "F4", "F6", "F7", "F8", "F9", "F10"]);
/** Those never kept: the browser's own, and the page's that open a bar or a window of its, which has what is typed next (find, replace, a link, a comment, printing, the menus' search and the list of the keys). */
const passes = ({ code, shiftKey, altKey, ctrlKey, metaKey }) => (ctrlKey || metaKey
  ? /^(?:Key[FHKLMNPQRTW]|Slash|⇧Key[HNRT]|⌥(?:KeyM|Slash))$/u.test(`${shiftKey ? "⇧" : ""}${altKey ? "⌥" : ""}${code}`) : altKey && code === "Slash");
/** Those the browser follows with a copy, a cut or a paste, which is kept in their place too. */
const clipboard = ({ code, key, shiftKey }) => ["KeyC", "KeyX", "KeyV"].includes(code) || key === "Insert" || (shiftKey && key === "Delete");

/** How many pastes, copies and cuts are on their way; and what puts in, without the answer it waits for, each that can go so. */
let waits = 0;
const unasked = [];
/** What came since, in its order: words written in a box, or a key, a press, a copy, a cut, another paste, to be done again; a press with its `place`, and whether it `moves`; whether a key is a `shortcut`. */
let came = [];
let giving = false;
/** When the document was last given something of all this, a paste or what was written after one: the engine says only a moment later that it changed. */
let gaveAt = 0;
export const gave = () => void (gaveAt = Date.now());
/** Who is to be told once nothing waits any more. */
let settling = [];
/** The boxes the engine is shown as they were; the one written in now, how much of what is in it is among what came, and the letter being put together in it. */
const shown = new Set();
let box = null;
let from = 0;
let letter = null;
/** What is given to the engine from here, which isn't kept again. */
const given = new WeakSet();
/** The keys the engine wasn't told of, till they are let go of. */
const down = new Set();
/** A letter whose beginning the engine was told of: it hears it to its end, whatever waits since. */
let early = false;

/** Whether what comes now waits. */
const keysHeld = () => waits > 0 || came.length > 0 || giving;
/** What is to be done before something is written: told of each event that writes before it is the engine's, which waits with all after it for what that has wait (keysWait). */
let toldFirst = () => undefined;
export const beforeWriting = (tell) => void (toldFirst = tell);

/** The words written since the last thing that came, but for a letter still being put together, are the next. */
function wordsSoFar() {
  if (!box) return;
  const all = box.kept.written(), to = letter ? letter.at : all.length;
  if (to > from) came.push({ words: all.slice(from, to), box });
  from = to;
}

/** What is written in `target` waits from here on: the engine is shown it as it is now. */
function writesIn(target) {
  const kept = target instanceof HTMLInputElement ? boxKept(target) : undefined;
  if (!kept || early || box?.kept === kept) return;
  wordsSoFar();
  box = { target, kept };
  letter = null;
  if (!shown.has(box.kept)) kept.hold();
  shown.add(kept);
  from = kept.written().length;
}

/** A box the engine is shown as it is, till it has all that came. */
function heldBox(target) {
  const kept = boxKept(target);
  if (!shown.has(kept)) kept.hold();
  shown.add(kept);
  return { target, kept };
}

/** Hands an event to the engine now, whatever waits: a paste on its way itself, and all that is given again. */
export function tellNow(target, event) {
  given.add(event);
  target.dispatchEvent(event);
}
const keep = (again, more) => {
  wordsSoFar();
  came.push({ again, ...more });
};

/** Till the engine has drawn, whatever it draws by. */
const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

/** Gives the engine the next of what came, and answers it. */
function giveNext() {
  if (!came.length) wordsSoFar();
  if (came[0]?.words && !came[0].told) {
    came[0].told = true;
    const before = waits;
    toldFirst();
    if (waits > before) return came[0];
  }
  const one = came.shift();
  try {
    if (one?.again) one.again();
    else if (one) writesOn(one);
  } catch {
    // Whatever became of it, what came after it isn't kept back.
  }
  return one;
}

/** Gives the engine all that came, till another paste, copy or cut among it is on its way. */
function give() {
  if (giving || waits) return;
  giving = true;
  while (!waits) {
    if (!came.length) wordsSoFar();
    // What the page does itself after a press, as putting the caret in a shape's words, is done before what isn't one more.
    const work = (came.length || letter) && came[0]?.place === undefined ? pressWork() : null;
    if (work) {
      void keysWait(work);
      break;
    }
    const one = giveNext();
    if (!one) break;
    if ([one, came[0]].some((it) => it?.moves || it?.shortcut) || one.place !== came[0]?.place) void keysWait(drawn());
  }
  giving = false;
  if (!waits) allGiven();
}
function allGiven() {
  boxesGiven();
  for (const done of settling.splice(0)) done();
}

/** Tells the engine of words written in a box, as if they were written now. */
function writesOn({ words, box: { target, kept } }) {
  const said = { data: words, inputType: "insertText", bubbles: true };
  gave();
  tellNow(target, new InputEvent("beforeinput", { ...said, cancelable: true }));
  kept.show(target.value + words);
  tellNow(target, new InputEvent("input", said));
}

/** The boxes are the engine's again as they are, and it is told of a letter still being put together as if it began now. */
function boxesGiven() {
  const { target, kept } = box ?? {}, now = letter;
  if (now) kept.show(target.value + kept.written().slice(now.at));
  for (const one of shown) one.given(one === kept && now ? now.at : -1);
  shown.clear();
  box = letter = null;
  if (!now) return;
  tellNow(target, new CompositionEvent("compositionstart", { data: "", bubbles: true }));
  kept.begins(now.at);
  tellNow(target, new CompositionEvent("compositionupdate", { data: now.data, bubbles: true }));
  tellNow(target, new InputEvent("input", { data: now.data, inputType: "insertCompositionText", isComposing: true, bubbles: true }));
}

/** Has what comes after now wait till `work` is done, or fails; answers `work`. `put` does it with no answer waited for, where it can be, if the page is left before (now, below): never after it is done. */
export function keysWait(work, put) {
  waits += 1;
  if (put) unasked.push(put);
  const late = new Promise((done) => setTimeout(done, most));
  void Promise.race([Promise.resolve(work).catch(() => undefined), late]).then(() => {
    waits -= 1;
    if (unasked.includes(put)) unasked.splice(unasked.indexOf(put), 1);
    give();
  });
  return work;
}

/** Till the engine has been given all that came, for whoever takes the document as it is then, or leaves it. */
const settled = () => new Promise((done) => (keysHeld() ? settling.push(done) : done()));
/**
 * Gives the engine all of it now, as the page is left, to which no picture nor timer comes any more, and so no answer: a
 * paste that can go in with none does, and what was typed after it isn't lost with one that can't. Each is drawn before
 * the next, as the engine does what it is asked before it takes any key. Answers by promises alone.
 */
async function now() {
  giving = true;
  for (;;) {
    const put = unasked.shift(), before = waits;
    if (put) put();
    else if (!giveNext()) break;
    // A command is with the engine a few promises after it is asked for; and one that has something else done first, after that.
    for (let drawings = 0; drawings === 0 || waits > before && drawings < mostDrawings; drawings++) {
      for (let promises = 0; promises < 16; promises++) await null;
      drawAtOnce();
    }
  }
  giving = false;
  allGiven();
}

/** What is to be done before a press of the mouse is given to the engine, where there is any: asked of each press. */
let beforePress = () => null;
export const doBeforePresses = (asked) => void (beforePress = asked);
/** Whether a press that waits hasn't been let go of: its end is kept wherever on the page it comes. */
let pressed = false;
// The mouse's own events tell whole pixels, and the pointer's of the same press parts of one.
const placeOf = ({ clientX, clientY }) => `${Math.floor(clientX)} ${Math.floor(clientY)}`;

/** A press that waited, given in its turn. */
const pressAgain = (target, event) => () => asMade(event, () => tellNow(target, new event.constructor(event.type, event)));
/** Gives the engine a press kept from it elsewhere (dragged-words.js), as much as came of it, before whatever came since: as if it hadn't been kept where nothing came, with what is to be done before it. */
function press(target, events) {
  const first = beforePress(events[0]), presses = events.map((event) => ({ again: pressAgain(target, event), place: placeOf(event), moves: event.type === "mousemove" }));
  if (first) void keysWait(first);
  if (!keysHeld() && !presses.some(({ moves }) => moves)) return presses.forEach(({ again }) => again());
  came.unshift(...presses);
  pressed = !events.some(({ type }) => type === "pointerup");
  give();
}

/** For the page around, on the engine's control: `wait`, `tell` and `press` as here; whether an event is one that will wait, which comes again in its turn; `keep`, what the page does in that turn itself; whether anything waits, and till when; and when any of it was last given. */
export const pastes = { wait: keysWait, tell: tellNow, press, holds: (event) => keysHeld() && !given.has(event), keep, waiting: keysHeld, settled, now, gaveAt: () => gaveAt };

let watching = false;
/** Watches what comes to any engine started in the page from now on. Before all else that hears the keys: what waits is told to none of it till it is given. */
export function keepKeysInOrder() {
  if (watching) return;
  watching = true;
  const hear = (kinds, heard) => {
    for (const kind of kinds) {
      window.addEventListener(kind, (event) => {
        if (!given.has(event) && takenByEngine(event.target)) heard(event);
      }, true);
    }
  };
  hear(["keydown"], (event) => {
    const { key, code, target, ctrlKey, metaKey } = event;
    if (!keysHeld()) toldFirst(event);
    if (!keysHeld()) return void down.delete(code);
    if (modifiers.has(key)) return;
    const shortcut = (ctrlKey || metaKey) && !altGr(event);
    if (passes(event) || ["F5", "F11", "F12"].includes(key) || (early && event.keyCode === 229)) return;
    event.stopImmediatePropagation();
    down.add(code);
    writesIn(target);
    if (event.isComposing && !acts.has(key) || event.keyCode === 229) return;
    // On its canvas alone the engine takes no letters but as keys.
    if (!shortcut && !acts.has(key) && target instanceof HTMLInputElement) return;
    if (!clipboard(event) || !(shortcut || acts.has(key))) event.preventDefault();
    keep(() => {
      const on = document.activeElement;
      // Typed on the canvas while the engine had no box to write in: the box it has since takes letters, and the canvas none.
      if (!shortcut && key.length === 1 && target instanceof HTMLCanvasElement && on instanceof HTMLInputElement && takenByEngine(on)) return writesOn({ words: key, box: heldBox(on) });
      for (const kind of ["keydown", "keyup"]) tellNow(target, new KeyboardEvent(kind, event));
    }, { shortcut });
  });
  hear(["keyup"], (event) => down.delete(event.code) && event.stopImmediatePropagation());
  hear(["beforeinput", "input", "compositionstart", "compositionupdate", "compositionend"], (event) => {
    if (!keysHeld() && !early) toldFirst(event);
    if (event.type === "compositionstart") early = !keysHeld();
    if (!keysHeld() || early) {
      if (event.type === "compositionend") early = false;
      return;
    }
    event.stopImmediatePropagation();
    writesIn(event.target);
    if (!box) return;
    if (event.type === "compositionstart") letter = { at: box.kept.written().length, data: "" };
    else if (event.type === "compositionupdate" && letter) letter.data = event.data;
    else if (event.type === "compositionend") letter = null;
  });
  hear(["copy", "cut", "paste"], (event) => {
    if (!keysHeld()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // Read now: the browser lets go of what the event brings when it ends.
    const { type, target, clipboardData } = event, data = new DataTransfer();
    for (const kind of ["text/plain", "text/html"]) if (clipboardData?.getData(kind)) data.setData(kind, clipboardData.getData(kind));
    for (const file of clipboardData?.files ?? []) data.items.add(file);
    keep(() => tellNow(target, clipboardEvent(type, data)));
  });
  const keepPress = (event) => {
    if (given.has(event) || event.pointerType === "touch") return;
    const { type, target, buttons } = event, moves = type.endsWith("move");
    const first = type === "pointerdown" && takenByEngine(target) ? beforePress(event) : null;
    if (first) void keysWait(first);
    pressed &&= keysHeld();
    if (!pressed && (!keysHeld() || !takenByEngine(target) || (moves && !buttons))) return;
    event.stopImmediatePropagation();
    // The browser would take the keys from the box they are written in, and show its own menu.
    if (type === "contextmenu" || (type === "mousedown" && takenByEngine(document.activeElement))) event.preventDefault();
    if (type === "pointerdown") pressed = true;
    if (type === "pointerup" || type === "pointercancel") pressed = false;
    // An input method ends its letter as something is pressed.
    letter = null;
    if (moves) {
      // The engine hears the mouse's own moves. Of those on the way, the last is where it is dragged to.
      if (type === "pointermove") return;
      if (came.at(-1)?.moves) came.pop();
    }
    keep(pressAgain(target, event), { place: placeOf(event), moves });
  };
  for (const kind of ["pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "mousemove", "mouseup", "click", "dblclick", "contextmenu"]) window.addEventListener(kind, keepPress, true);
}
