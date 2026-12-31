// A press on the words of a shape, for the presentations. In a text box it puts the caret where it was pressed; a shape
// with words, a table and a group were only chosen by the first press, and what was typed then took the place of all the
// words in them. A presentation LibreOffice saved may mark no box as one for text: its titles and lists went so too.
//
// The engine puts the caret in a shape that is chosen already, at a press that doesn't drag it. So as a press that chose
// one is let go of, not having moved, it is taken back and made again, the shape chosen by then, and only then let go of:
// counted once, so that one more right after it still chooses the word. The caret found not to be by where it was pressed
// — beside the words, on the shape's ground or its edge — is taken out, and the shape is chosen as it was. All of that
// comes between two pictures of the page: nothing of it shows but its end.
//
// What was chosen is asked while the mouse is down. Where it is let go of before the answer, that alone waits, and the keys
// that come next (keys-held.js); another press has it given at once, and is the engine's to count. A press the page makes
// itself — one that waited for a paste, or was made while the editor came — is with the engine sooner than what is asked
// at it, and every shape would be found chosen before: the engine has that one once it was asked.
//
// A finger's is the same press, held till it chose something and let go of twice, as a pointer and as a touch: both wait.
// The engine has it only as the finger is off, or rests (finger-scrolls.js): what it chose is asked after that.
// It brings the keyboard only where it may be on words, and one held for the engine's menu is left alone.
import { fingerGiven } from "./finger-scrolls.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { beforePress } from "./presses-as-made.js";
import { drawn, keysAfter, presses, taken } from "./presses.js";

/** How far the mouse may go in a press the engine takes for no drag, and how far from a shape's edge a press is on that and not on a letter by it, in the page's points. */
const still = 5, edge = 4;
/** How long a finger is down, in milliseconds, for the engine to take it for one held. */
const heldFor = 800;
/** How far from the caret, in heights of its letters, what was pressed may be to be a letter beside it. */
const besideCaret = 0.85;

const forText = new Set(["textBox", "placeholder"]);
const same = (one, other) => one.length === other.length && one.every((id, n) => id === other[n]);
const hasWords = (shape) => Boolean(shape?.text?.trim() || shape?.table?.cells.flat().some((words) => words?.trim()));
/** Whether a place on the slide is on a shape, turned as it is, or no further from it than `more`. */
function covers({ box: [x, y, w, h], rotation = 0 }, [px, py], more = 0) {
  const turn = (-rotation * Math.PI) / 180, dx = px - x - w / 2, dy = py - y - h / 2;
  return Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) <= w / 2 + more && Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn)) <= h / 2 + more;
}
/** The shape in a group that a place is on: the one in front that has words or a ground. */
const inGroup = ({ children }, place) => children.toReversed().map((shape) => (shape.children ? inGroup(shape, place) : covers(shape, place) && (hasWords(shape) || shape.fill !== "none") ? shape : null)).find(Boolean) ?? null;
/** The sizes written on the letters of a shape and of all that is in it, wherever it keeps them: null for one that has its size from elsewhere. */
const sizesIn = (written) => (written && typeof written === "object" ? Object.entries(written).flatMap(([key, value]) => (key === "runs" ? value.map(({ props }) => props?.size ?? null) : sizesIn(value))) : []);

/** What a press chose that has words it may be on, which `goes` to the engine after it was asked and `may` be told of as soon as there are any: the shape in it, the group that is in, and how far from the caret a letter may be; null for anything else. */
async function chosenBy(control, { x, y }, box, goes, may) {
  const before = Promise.all([control.execute("document.inspect", {}), control.uiInspect(), control.execute("slide.inspect", {}), control.execute("format.state", {})]);
  const pressed = goes().then(drawn).then(() => Promise.all([control.execute("document.inspect", {}), control.execute("format.state", {})]));
  const [{ selection: was }, ui, slide, { painter }] = await before;
  if (ui.showing || ui.dialog || ui.tool?.kind !== "select" || painter || !ui.slideRect || was.target?.kind !== "slides") return null;
  const [left, top] = ui.slideRect, scale = ui.canvasScale, place = [(x - box.x - left) / scale, (y - box.y - top) / scale];
  // Those for text have their caret of the engine's own, and so has a shape that was chosen before; in a group neither has.
  const there = slide.shapes.filter((shape) => (shape.children || (hasWords(shape) && !forText.has(shape.kind) && !same(was.shapes, [shape.id]))) && covers(shape, place, edge / scale));
  if (!there.length) return null;
  may();
  const [{ selection: { shapes, text } }, { size }] = await pressed;
  const shape = !text && there.find(({ id }) => same(shapes, [id]));
  if (!shape) return null;
  const words = shape.children ? inGroup(shape, place) : shape;
  if (!hasWords(words) || (covers(words, place, edge / scale) && !covers(words, place, -edge / scale))) return null;
  const largest = Math.max(...sizesIn(await control.execute("shape.inspect", { id: shape.id })).map((own) => own ?? size ?? 18));
  return { id: words.id, group: words === shape ? null : shape.id, near: besideCaret * largest * scale };
}

let engine = null;
/** The last press, if it may be on words, till it moves or is done with, `waits` while the engine hasn't got it, `held` its letting go while that waits, and `touch` a finger's told of as a touch. */
let press = null;
/** What is told to the engine from here. */
const made = new WeakSet();
/** The longest a letting go is kept, a second of the page's own: one it was busy through, answering nothing, is a moment. */
async function longest() {
  for (let moment = 0; moment < 40; moment += 1) await new Promise((done) => setTimeout(done, 25));
}

function tell({ control, canvas }, type, { clientX, clientY, pointerId, pointerType }, buttons) {
  const event = new PointerEvent(type, { clientX, clientY, pointerId, pointerType, buttons, isPrimary: true, bubbles: true, cancelable: true });
  made.add(event);
  control.pastes.tell(canvas, event);
}
/** The engine has a press that waited to be asked about. */
function goesDown(one) {
  if (!one?.waits) return;
  one.waits = false;
  tell(one, "pointerdown", one.event, 1);
}
/** The box the engine types through, which stands at its caret. */
const boxOf = (canvas) => canvas.parentElement.querySelector(":scope > input");
/**
 * The engine has the letting go that waited. At one it has its canvas take the keys, and at its next picture its box: a
 * letter begun in the box by now would be ended there, and begun again. So the box, which has had them since, keeps them,
 * unless the engine lets go of it, what was pressed taking no words: then the canvas has them, or nothing had, and every
 * key was lost.
 */
function letGo() {
  const one = press, { canvas } = one;
  press = null;
  // Where what was asked at it is answered before the engine has the press itself, that goes first: let go of before it
  // was pressed, the button was down to the engine from then on, and the mouse's next move chose all the notes there
  // were, for the next letter to take the place of, or took what was pressed along.
  goesDown(one);
  const box = boxOf(canvas), { focus } = canvas, keeps = document.activeElement === box && !Object.hasOwn(canvas, "focus");
  if (keeps) canvas.focus = (how) => document.activeElement !== box && focus.call(canvas, how);
  tell(one, "pointerup", one.held, 0);
  if (one.touch) {
    made.add(one.touch);
    one.control.pastes.tell(canvas, one.touch);
  }
  if (keeps) delete canvas.focus;
}

async function putCaret(one) {
  const { control, canvas, event } = one;
  const found = await Promise.race([one.chose, longest()]);
  if (press !== one) return;
  if (!found) return letGo();
  const told = [];
  if (found.group !== null) {
    told.push(control.execute("text.edit", { id: found.id }));
    await taken();
  }
  tell(one, "pointercancel", event, 0);
  tell(one, "pointerdown", event, 1);
  await taken();
  letGo();
  await taken();
  // The box is halfway up the caret's line.
  const at = boxOf(canvas).getBoundingClientRect();
  if (Math.hypot(event.clientX - at.x, event.clientY - at.y - at.height / 2) > found.near) {
    told.push(control.execute("text.exit", {}));
    if (found.group !== null) told.push(control.execute("edit.select", { ids: [found.group] }));
    await taken();
  }
  await Promise.allSettled(told);
}

/** Hears what comes to the engine before whatever keeps it waiting does: it is read before an engine starts (keys-held.js keepKeysInOrder). */
function hear() {
  const on = (kind, heard) => window.addEventListener(kind, (event) => engine && !made.has(event) && heard(event), true);
  const waits = (event) => engine.pastes?.holds(event);
  // Whatever comes to the engine next comes after the press.
  for (const kind of ["pointerdown", "pointermove", "pointercancel"]) on(kind, () => goesDown(press));
  on("pointerdown", (event) => {
    if (press?.held) beforePress(event, () => {
      letGo();
      drawAtOnce();
    });
    press = null;
    const { target, button, pointerType, clientX: x, clientY: y } = event;
    if (waits(event) || !(target instanceof HTMLCanvasElement) || !takenByEngine(target) || !engine.pastes || button) return;
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || presses() > 1) return;
    // A finger's that the page makes is one in the notes (notes-pane.js), on no shape.
    const finger = pointerType === "touch";
    if (finger && !event.isTrusted) return;
    const one = { control: engine, canvas: target, event, waits: !event.isTrusted, finger, mayBeWords: false };
    press = one;
    if (one.waits) event.stopImmediatePropagation();
    const goes = async () => {
      if (finger) return fingerGiven();
      if (!one.waits) return;
      await taken();
      goesDown(one);
    };
    one.chose = chosenBy(engine, { x, y }, target.getBoundingClientRect(), goes, () => void (one.mayBeWords = true)).catch(() => null);
  });
  on("pointermove", (event) => {
    // To the engine the button is down still: it would drag what was pressed.
    if (press?.held) event.stopImmediatePropagation();
    else if (press && Math.hypot(event.clientX - press.event.clientX, event.clientY - press.event.clientY) > still) press = null;
  });
  on("pointerup", (event) => {
    if (!press || press.held || waits(event)) return;
    if (press.finger && event.timeStamp - press.event.timeStamp >= heldFor) return void (press = null);
    event.stopImmediatePropagation();
    press.held = event;
    // As the engine has it, let go of. The browser gave them to the canvas, as what was pressed.
    if (!press.finger || press.mayBeWords) boxOf(press.canvas).focus({ preventScroll: true });
    keysAfter(engine, putCaret(press));
  });
  on("touchend", (event) => {
    if (!press?.held || press.touch) return;
    event.stopImmediatePropagation();
    press.touch = event;
  });
}
if (globalThis.window) hear();

/** Has a press on a shape's words put the caret there, in the presentations. */
export function pressesWords(control, ext) {
  engine = ext === "pptx" ? control : null;
  press = null;
}
