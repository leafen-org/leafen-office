// A finger that goes over a document scrolls it, as over any page, and one that rests on a word chooses it.
//
// The word processor and the presentations take a finger for the mouse with its button down: one that went over a document
// to read on chose the words it came past, and left the page where it was; in the list of slides, and among them in rows, it
// took a slide along, so that the presentation had another order; in the notes it chose their words, and over a slide larger
// than its view it took a shape nobody had chosen. The spreadsheet scrolls its cells by a finger itself, and is left alone.
//
// So an engine has a finger's press only once it is known for one: as the finger is off again, or has rested. One that goes
// further than that is given as the mouse's wheel, wherever that scrolls, and to whoever else heard of the press it is
// over (pointercancel), as where the browser scrolls a page itself. What is chosen goes with the finger still, a picture or
// a shape, and all that is no page is the engine's as before: its bars and windows, a show, a slide seen whole, which has
// nowhere to scroll to.
//
// A finger that rests on a document's words is given as two presses, the second held on: the word is chosen, and gone on
// with, the words up to where the finger goes. Elsewhere it is the press it was.
//
// Two fingers zoom by the wheel too, with Ctrl. The engines zoom by them themselves, but had the first one's press by then:
// the caret went where it was, or a shape was chosen. They read such a wheel in two ways: with Ctrl held, as they were last
// told, as a mouse's, which they go on with for some drawings and drop as the wheel does something else; with Ctrl up as a
// trackpad's two fingers, twice as far and at once. It is a trackpad's here, whatever they were told before.
import { tellNow } from "./keys-held.js";
import { allShown } from "./engine-shows.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { asMade } from "./presses-as-made.js";
import { countsTwice, drawn, taken, told } from "./presses.js";

/** How far a finger may go, in the page's points, that pressed and no more. */
const still = 10;
/** How long a finger is down, in milliseconds, that is no quick press, and has what it is on where nothing scrolls there; and one that rests, and has it anywhere. */
const lingers = 150, rests = 500;
/** How far from what is chosen its handles may be pressed; and how wide a scroll bar and a ruler are. */
const handle = 12, bar = 18;
/** How much further apart two fingers are, or nearer, before they zoom; and the wheel's way that zooms by e. */
const apart = 12, byE = 100;
/** The character that stands for a picture or a shape in a document's words, which the engine counts in bytes. */
const mark = "\uFFFC";
const bytes = (words) => new TextEncoder().encode(words).length;
/** How often an engine is drawn at most for an answer. */
const mostDrawings = 5;

/**
 * What a finger is there for on what is the engine's as before: another scrolls, `across` and `down` each where that goes on,
 * and may be on `words`. On a slide it is told how many times as wide and as high as its view that is (`large`): the wheel
 * scrolls one larger than that alone, and turns to the next where a slide is seen whole.
 */
const its = { scrolls: false };
const within = ([x, y], [left, top, width, height], more = 0) => x >= left - more && x <= left + width + more && y >= top - more && y <= top + height + more;

/** What was asked of an engine, which answers as it draws: it does so at once, and not at the pictures to come, or a finger was off before it was known what it was on. */
async function soon(asked) {
  let there = false;
  const answers = Promise.all(asked).finally(() => (there = true));
  answers.catch(() => undefined);
  for (let drawings = 0; !there && drawings < mostDrawings; drawings += 1) await taken();
  return answers;
}

/** Whether a place on a document is on the picture or the shape that is chosen there, of its size: where it stands in a line of the words, or as near as one may be to where it is held. */
async function onChosen({ control }, { caret, scale }, { anchor, focus }, place) {
  const { path, story } = focus, off = Math.min(anchor.off, focus.off);
  if (!caret || Math.abs(anchor.off - focus.off) !== bytes(mark) || JSON.stringify([anchor.path, anchor.story]) !== JSON.stringify([path, story])) return false;
  const [{ paragraph }] = await soon([control.execute("document.paragraph", { path, story })]);
  let at = 0;
  const n = (paragraph?.text ?? "").split(mark).slice(0, -1).findIndex((words) => (at += bytes(words + mark)) === off + bytes(mark)), object = paragraph?.objects?.[n];
  if (!object?.float) return false;
  // In points of the page, 72 to the inch; the view's are 96.
  const [width, height] = [object.w, object.h].map((points) => (points * 96 * scale) / 72), inLine = (object.float.wrap ?? "inline") === "inline";
  return within(place, inLine ? [caret.x - width, caret.y, width, caret.h] : [caret.x - width, caret.y - height, 2 * width, 2 * height + caret.h], handle);
}

/**
 * What a finger is there for on each engine: what it is asked, and what follows of the answers, of `seen`, as it tells what
 * it shows, of the `place` on it, and of the `cursor`, by which it tells the mouse what is there.
 */
const on = {
  wordcraft: {
    asks: ["document.selection"],
    async tells(engine, seen, place, cursor, chosen) {
      const { canvasRect: [left, top, width, height], pages, view } = seen;
      const ruler = view?.ruler && view.mode === "print" ? bar : 0, across = pages?.some(([x, , wide]) => x < left || x + wide > left + width - bar);
      if (!within(place, [left, top + ruler, width - bar, height - ruler - (across ? bar : 0)]) || cursor === "crosshair") return its;
      if (await onChosen(engine, seen, chosen, place)) return its;
      return { scrolls: true, across: true, down: true, words: /text$/u.test(cursor) };
    },
  },
  deckcraft: {
    asks: ["document.inspect", "slide.inspect"],
    tells(_, { canvasRect: view, slideRect: slide, tool, canvasScale, ui }, place, cursor, { selection }, { shapes }) {
      if (tool?.kind !== "select" || !slide) return its;
      // All of them in rows, over where the one slide was.
      if (ui?.view === "sorter") return { scrolls: true, down: true };
      const [left, top, width, height] = view, [x, y] = place;
      // Beside the slide is the list of them, and under it are its notes.
      if (x < left) return y < top || cursor.endsWith("-resize") ? its : { scrolls: true, down: true };
      if (ui?.notes && y > top + height && y < top + height + ui.notesHeight && x < left + width - bar) return cursor.endsWith("-resize") ? its : { scrolls: true, down: true, words: cursor === "text" };
      const large = [slide[2] / width, slide[3] / height], [across, down] = large.map((times) => times > 1), whole = { ...its, large };
      if (!within(place, [left, top, width - (down ? bar : 0), height - (across ? bar : 0)])) return its;
      if (cursor === "crosshair" || !(across || down)) return whole;
      const all = (some) => some.flatMap((shape) => [shape, ...all(shape.children ?? [])]);
      const chosen = all(shapes).filter(({ id }) => selection.shapes.includes(id)), at = [(x - slide[0]) / canvasScale, (y - slide[1]) / canvasScale];
      return chosen.some(({ box, rotation = 0 }) => onTurned(box, rotation, at, handle / canvasScale)) ? whole : { scrolls: true, across, down, large };
    },
  },
};
/** Whether a place on a slide is on a box turned about its middle, or no further from it than `more`. */
function onTurned([left, top, width, height], degrees, [x, y], more) {
  const turn = (-degrees * Math.PI) / 180, dx = x - left - width / 2, dy = y - top - height / 2;
  return within([dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)], [-width / 2, -height / 2, width, height], more);
}

let engine = null;
/**
 * The finger on the engine that it doesn't have yet, or won't: what came of it, where it began and is, what it is `there` for
 * once that is known, and whether it `went`, `rested`, is `scrolling`, or is one of `two`.
 */
let finger = null;
/** Till the engine has the press now made: whoever asks what it did waits for that (press-on-words.js). */
let given = null, gives = () => undefined;
export const fingerGiven = () => given;
/** What is to be done before a press that rests is given as two, where there is any (body-press.js). */
let before = () => null;
export const doBeforeRests = (asked) => void (before = asked);

/**
 * What the finger is there for. The engine is told where it is by now (finger-once.js), and shows the mouse's cursor for
 * that. It isn't asked of a press: each answer is a drawing, which on a slow computer had the engine's clock go on so far
 * between two of them that it counted no double press.
 */
async function thereFor({ start: { x, y }, ...one }) {
  const { canvas, control, app } = one, { asks, tells } = on[app];
  const [seen, ...answers] = await soon([control.uiInspect(), ...asks.map((what) => control.execute(what, {}))]);
  const box = canvas.getBoundingClientRect(), points = seen.window?.[0] / box.width || 1;
  if (allShown(seen) || !seen.canvasRect) return its;
  return tells(one, seen, [(x - box.x) * points, (y - box.y) * points], canvas.style.cursor, ...answers);
}

/** Tells the engine of a touch, as the browser told of one: that one may be on its way through the page still. */
function touch({ canvas, event: { changedTouches, touches, targetTouches } }, type, off = false) {
  const on = off ? {} : { touches: [...touches], targetTouches: [...targetTouches] };
  tellNow(canvas, new TouchEvent(type, { changedTouches: [...changedTouches], ...on, bubbles: true, cancelable: true }));
}
/** Has the engine have the press, as of when it was made. */
function give(one) {
  one.had = true;
  clearTimeout(one.timer);
  asMade(one.event, () => touch(one, "touchstart"));
  gives();
}

/** Gives a finger that rests on a word as two presses, the second going on. */
async function chooseWord(one) {
  const first = before();
  if (first) {
    await first;
    // Taken with the press and not drawn before that, by which the page would have gone to where that puts the caret.
    await told();
    if (finger !== one || one.had) return;
  }
  give(one);
  drawAtOnce();
  touch(one, "touchend", true);
  drawAtOnce();
  touch(one, "touchstart");
  countsTwice();
}
/** Has the engine have the finger from now on, by what `gives` it the press, and where it went since: drawn before that, as the press was there else. */
async function handOver(one, presses) {
  await presses(one);
  if (finger !== one || !one.last) return;
  drawAtOnce();
  touch({ canvas: one.canvas, event: one.last }, "touchmove");
}

/** Goes on with what the finger is there for, once that and what the finger does are both known. */
function goOn(one) {
  if (finger !== one || one.had || one.two) return;
  if (!one.there) return void (one.asked ??= thereFor(one).catch(() => its).then((there) => goOn(Object.assign(one, { there }))));
  const { scrolls, words } = one.there;
  if (one.went && scrolls) scroll(one);
  // Off again before that was known, it takes nothing along.
  else if (!one.off && (one.rested || !scrolls)) void handOver(one, words ? chooseWord : give);
  if (one.off) finger = null;
}

/** How long an engine goes on with a scrolling, as it does with all but the smallest, and that over how many drawings; it does so for a mouse that is over it alone. */
const settles = 300, settlesIn = 6;
let turns = 0;
/** Tells the engine that no mouse is there, once it is done with the wheel. */
async function leave(canvas) {
  const last = (turns += 1);
  await new Promise((done) => setTimeout(done, settles));
  for (let drawings = 0; last === turns && drawings < settlesIn; drawings += 2) await drawn();
  if (last === turns && !finger) canvas.dispatchEvent(new MouseEvent("mouseleave"));
}
/** The most that an engine takes of the wheel at once: more, as by a mouse, it goes on with for some drawings, behind the finger. */
const atOnce = 7;
const wheel = (canvas, { x: clientX, y: clientY }, turned) => canvas.dispatchEvent(new WheelEvent("wheel", { clientX, clientY, ...turned, bubbles: true, cancelable: true, view: window }));
/** Turns the wheel, at a place, and answers whether it did. What was there is under no mouse once that is done. */
function turn({ canvas }, at, x, y) {
  if (!x && !y) return false;
  const times = Math.ceil(Math.hypot(x, y) / atOnce);
  for (let n = 0; n < times; n += 1) wheel(canvas, at, { deltaX: x / times, deltaY: y / times });
  void leave(canvas);
  return true;
}
/** Zooms by as many times, about a place. */
function zoomAt({ canvas }, at, times) {
  tellNow(canvas, new MouseEvent("mousemove", { clientX: at.x, clientY: at.y, bubbles: true, cancelable: true, view: window }));
  wheel(canvas, at, { deltaY: -byE * Math.log(times), ctrlKey: true });
  void leave(canvas);
}
/** To whoever heard the press it is over. */
function over(one) {
  clearTimeout(one.timer);
  if (one.scrolling) return;
  one.scrolling = true;
  const { x: clientX, y: clientY } = one.now;
  one.canvas.dispatchEvent(new PointerEvent("pointercancel", { pointerId: one.pointer, pointerType: "touch", isPrimary: true, clientX, clientY, bubbles: true }));
}
/** Scrolls as far as the finger went since. One that sets out straight goes on so. */
function scroll(one) {
  const { start, now, at, there } = one, far = [Math.abs(now.x - start.x), Math.abs(now.y - start.y)];
  if (!one.scrolling) one.ways = { x: there.across && far[0] * 2 > far[1], y: there.down && far[1] * 2 > far[0] };
  over(one);
  one.at = now;
  turn(one, start, one.ways.x ? at.x - now.x : 0, one.ways.y ? at.y - now.y : 0);
}

/** Where two fingers are: how far apart, and the middle. */
const between = ([one, other]) => ({ far: Math.hypot(one.clientX - other.clientX, one.clientY - other.clientY), x: (one.clientX + other.clientX) / 2, y: (one.clientY + other.clientY) / 2 });
/** Zooms by as much as two fingers are further apart, or nearer, about their middle, and scrolls as far as that went. */
function zoom(one, fingers) {
  const now = between(fingers), { there, two } = one, { at, first } = two;
  two.at = now;
  // Till they zoom they are as far apart as they were.
  if (!two.zooms && Math.abs(now.far - at.far) <= apart) now.far = at.far;
  else two.zooms = true;
  const goes = (way, large) => (large ? (large * at.far) / first > 1 : there?.[way]);
  const went = turn(one, now, goes("across", there?.large?.[0]) ? at.x - now.x : 0, goes("down", there?.large?.[1]) ? at.y - now.y : 0);
  if (!two.zooms || now.far === at.far) return;
  // A zoom that comes in one drawing with what was scrolled takes the place of that.
  if (went) drawAtOnce();
  zoomAt(one, now, now.far / at.far);
}

/** Keeps a finger's press from the engine till it is known what it is; answers whether it does. */
export function keepsFinger(event) {
  if (!engine || event.target !== engine.canvas || event.targetTouches.length > 1) return false;
  // The browser makes no presses of the mouse's of it, nor scrolls the page: the engine has it do neither as it gets one.
  event.preventDefault();
  const [{ identifier, clientX: x, clientY: y }] = event.changedTouches, start = { x, y };
  const one = { ...engine, event, identifier, pointer: pressed, start, at: start, now: start };
  finger = one;
  one.timer = setTimeout(() => {
    goOn(one);
    one.timer = setTimeout(() => goOn(Object.assign(one, { rested: true })), rests - lingers);
  }, lingers);
  return true;
}

/** The finger's pointer. */
let pressed = 0;
/** Hears a finger before whoever else does, but for what counts the presses: it is read before them. */
function hear() {
  const its = ({ isTrusted, target }) => isTrusted && target instanceof Element && takenByEngine(target);
  const hears = (kind, heard) => window.addEventListener(kind, (event) => its(event) && heard(event), { capture: true, passive: false });
  const keep = (event) => event.stopImmediatePropagation();
  hears("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    // The second of two is as much the engine's as the first.
    if (!event.isPrimary) return void (finger && !finger.had && keep(event));
    pressed = event.pointerId;
    given = new Promise((done) => (gives = done));
  });
  hears("touchstart", (event) => {
    const one = finger;
    if (!one || one.had || event.targetTouches.length < 2) return;
    keep(event);
    event.preventDefault();
    if (one.two) return;
    if (!one.there) goOn(one);
    over(one);
    const at = between(event.targetTouches);
    one.two = { at, first: at.far };
  });
  hears("touchmove", (event) => {
    const one = finger;
    if (!one || one.had) return;
    keep(event);
    if (one.two) return void (event.targetTouches.length > 1 && zoom(one, event.targetTouches));
    const moved = [...event.changedTouches].find(({ identifier }) => identifier === one.identifier);
    if (!moved) return;
    one.now = { x: moved.clientX, y: moved.clientY };
    one.last = { changedTouches: [moved], touches: event.touches, targetTouches: event.targetTouches };
    // Once it has rested it goes on with what it is on.
    one.went ||= !one.rested && Math.hypot(one.now.x - one.start.x, one.now.y - one.start.y) > still;
    if (!one.went) return;
    clearTimeout(one.timer);
    goOn(one);
  });
  hears("pointermove", (event) => event.pointerType === "touch" && finger?.scrolling && keep(event));
  hears("pointerup", (event) => {
    const one = finger;
    if (event.pointerType !== "touch" || !one || one.had) return;
    if (one.went || one.two) return keep(event);
    give(one);
  });
  hears("touchend", (event) => {
    const one = finger;
    if (!one) return;
    if (!one.had) keep(event);
    if (event.targetTouches.length) return;
    one.off = true;
    if (one.had || one.scrolling) finger = null;
  });
  for (const kind of ["pointercancel", "touchcancel"]) {
    hears(kind, (event) => {
      const one = finger;
      if (!one || one.had || (kind === "pointercancel" && event.pointerType !== "touch")) return;
      clearTimeout(one.timer);
      if (kind === "touchcancel") keep(event);
      if (!event.targetTouches?.length) finger = null;
    });
  }
}
if (globalThis.window) hear();

/** Has a finger on `canvas` scroll what its engine shows there, where the engine doesn't itself. */
export function fingersScroll(app, canvas, control) {
  engine = on[app] ? { app, canvas, control } : null;
}
