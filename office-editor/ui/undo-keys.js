// The keys that undo and redo, with nothing left to undo or to do again. The spreadsheet says so over the sheet for two
// seconds, each time, and the presentations in the row under the slide, in their own English and by the command's name
// ("command `edit.undo` is not available right now: nothing to undo"): who pressed ⌘Z till all of it was undone read
// that something had broken. So the engine is asked first what there is, and isn't handed the key where there is
// nothing. Words being written in a cell are the engine's own to undo, and so is what one of its windows has or one of
// its boxes beside the cells or the slide — a sheet's name on its tab, the name box, a comment's reply —, of which it
// doesn't tell; what a person does next waits meanwhile (keys-held.js).
import { drawAtOnce, takenByEngine } from "./late-keys.js";

const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
/** What a key does of the two, by its letter, or its place where the keyboard writes another script; null for any other. On a Mac an engine may know them by Ctrl too. */
export function undoesBy({ key, code, ctrlKey, metaKey, altKey, shiftKey }) {
  if (altKey || !(mac ? metaKey !== ctrlKey : ctrlKey && !metaKey)) return null;
  const letter = /^[\x21-\x7e]$/u.test(key) ? key.toLowerCase() : { KeyZ: "z", KeyY: "y" }[code];
  if (letter === "z") return shiftKey ? "redo" : "undo";
  return letter === "y" && !shiftKey ? "redo" : null;
}

let engine = null;
/** The keys the engine was given back, which are its own. */
const givenBack = new WeakSet();
/** Whether it is being asked for a key. */
let asked = false;
/**
 * How many the spreadsheet had left each way as it was last asked, but for those pressed since: held down, or pressed
 * one after another, the rest go to it as they come. Null once anything else is done, which may leave others.
 */
let left = null;
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
/** Whether an event is of the keys that undo and redo alone. */
const ofUndoing = (event) => (event.type === "keydown" ? modifiers.has(event.key) || undoesBy(event) !== null : Boolean(event.inputType?.startsWith("history")));
/** One of those left, handed to the engine: the other way there is one more. */
const took = (way) => {
  if (!left) return;
  left[way] -= 1;
  left[way === "undo" ? "redo" : "undo"] += 1;
};

/** Where the person last pressed the engine's canvas; the press after one of the other button is on the menu that brought, and is of where the menu was asked for. */
let press = null;
let menu = false;

/**
 * Whether the keys are in a box of the engine's beside the cells or the slide. The hidden field it types through stands
 * where what is typed goes. A cell scrolled out of sight takes the field out with it, with no press beside the cells.
 */
export function inOwnBox(field, { grid, canvasRect, window: drawn }) {
  const rect = grid ?? canvasRect, canvas = field.parentElement?.querySelector(":scope > canvas[data-host]");
  if (!rect || !canvas || !press || !(field instanceof HTMLInputElement)) return false;
  const on = canvas.getBoundingClientRect(), scale = on.width / (drawn?.[0] || on.width);
  const [left, top, width, height] = rect.map((one) => one * scale);
  const beside = (x, y) => x - on.x < left || x - on.x > left + width || y - on.y < top || y - on.y > top + height;
  const { x, y } = field.getBoundingClientRect();
  return beside(x, y) && beside(press.x, press.y);
}

/** Whether nothing is there to undo or to do again, as the engine says: the spreadsheet by its list, the presentations by the last one's name. */
async function nothingTo(way, { control, ext }, field) {
  left = null;
  // What is written in a presentation's notes is a step as all else is, once it is put in (notes-steps.js).
  const notes = await control.notesIn?.();
  // It answers before it takes the keys it was told of since its last picture, as the entry this undoes.
  drawAtOnce();
  const [list, seen] = await Promise.all([control.execute(ext === "xlsx" ? "history.list" : "document.inspect", {}), control.uiInspect()]);
  if (seen.dialog || seen.message || seen.backstage || seen.showing || seen.editor || (field && !notes && inOwnBox(field, seen))) return false;
  left = ext === "xlsx" && list.undo && list.redo ? { undo: list.undo.length, redo: list.redo.length } : null;
  return ext === "xlsx" ? list[way]?.length === 0 : list[way] === null;
}

/** Undoes, or does again, by a button of the page's: with nothing left the engine isn't asked, as it would say so where its row is seen. */
export async function undoes(control, ext, way) {
  if (ext !== "docx" && await nothingTo(way, { control, ext }).catch(() => false)) return;
  left = null;
  await control.execute(`edit.${way}`);
}

async function goOn(event, way, on) {
  if (await nothingTo(way, on, event.target).catch(() => false)) return;
  took(way);
  on.control.pastes.tellKey(event.target, event, givenBack);
  // What a presentation's notes had undone is shown in their pane before what was typed next goes there (notes-steps.js).
  await on.control.notesShown?.();
}

/** Hears the keys before whatever keeps them waiting does: it is read before an engine starts (keys-held.js keepKeysInOrder). */
if (globalThis.window) {
  window.addEventListener("pointerdown", ({ target, clientX, clientY, button }) => {
    if (!takenByEngine(target)) return;
    if (!menu || button) press = { x: clientX, y: clientY };
    menu = button === 2;
  }, true);
  for (const kind of ["keydown", "beforeinput", "compositionstart", "paste", "pointerdown"]) {
    window.addEventListener(kind, (event) => ofUndoing(event) || (left = null), true);
  }
  window.addEventListener("keydown", (event) => {
    if (!engine?.control.pastes || givenBack.has(event) || !takenByEngine(event.target) || event.isComposing || event.keyCode === 229) return;
    const way = undoesBy(event);
    if (!way) return;
    // Held down, a key comes faster than the engine answers: it goes no further than it is held.
    const over = asked && event.repeat;
    if (!over && engine.control.pastes.holds(event)) return;
    if (!asked && left?.[way] > 0) return took(way);
    event.stopImmediatePropagation();
    event.preventDefault();
    if (over) return;
    asked = true;
    void engine.control.pastes.wait(goOn(event, way, engine).finally(() => { asked = false; }));
  }, true);
}

/** Has the engine keep quiet where there is nothing left. The word processor does by itself. */
export function quietWhenUndone(control, ext) {
  engine = ext === "docx" ? null : { control, ext };
}
