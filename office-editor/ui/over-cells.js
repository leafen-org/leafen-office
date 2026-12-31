// A chart, a picture or a shape chosen over a sheet's cells, and the keys that are for the cells. The spreadsheet's engine
// goes on taking them for the cell chosen before, which is behind it or out of sight: ⌘B with a picture chosen made that
// cell bold, ⌘9 hid its row, F2 and a letter began to write over what is in it. So with one chosen:
// - a key that gives cells a look gives it to the cell with a chart chosen, which is let go of, for the cell to be seen
//   chosen; with a picture or a shape chosen, whose words the engine gives no look, it does nothing, and that is said;
// - one that does something else to cells — hides them, filters, fills or groups them — does nothing, and that is said;
// - a letter, and F2, do nothing. A shape's words, which two presses on it begin, have all of them while they are written.
//
// That is only while the person is at it. The engine keeps it chosen as they go to a cell otherwise than by pressing one —
// by the box of names, by finding, by a key that chooses the next cell or the last, by whatever the page has it do —, and
// that cell is seen chosen too: what was typed there went nowhere. So once another cell is chosen than was as it was
// chosen, it is let go of, as a press on the cell does. So it is as the bar above the cells is pressed, which the engine
// opens for no one while it is chosen: before the press is given to it. And what is typed in one of the engine's windows,
// or in a box of its own beside the cells, is theirs, whatever is chosen.
//
// What is chosen is known without the engine being asked at each key: it is told after whatever may change it, a command
// of the page's too (engine-shows.js). Till then it isn't known, and a letter is the engine's as ever: none typed into a
// cell just gone to is lost. But for a press, where it may be on something over the cells, or opens what is pressed: the
// engine takes what is typed for the cell behind till it has drawn that, and wrote it over what was there. So what is
// typed after such a press waits till it is known whose it is (presses.js keysAfter).
//
// The right button pressed while something is written has what is written entered first (pressed-while-writing.js).
import { altGr } from "./alt-gr.js";
import { onCanvas, saysAnew } from "./box-keeps.js";
import { lookOf } from "./cell-looks.js";
import { onlyAsks } from "./engine-shows.js";
import { barDown } from "./formula-over-sheets.js";
import { doBeforePresses, wordsForNothing } from "./keys-held.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { boxKept } from "./letter-kept.js";
import { boxWide } from "./name-fields.js";
import { chosenNow, entersFirst, entersLeft, inWriting } from "./pressed-while-writing.js";
import { atOnce, drawn, keysAfter, presses, taken } from "./presses.js";
import { inOwnBox } from "./undo-keys.js";

const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);

/** The keys the engine knows for the cells' looks and for the rest it does to them, by their places, held with Ctrl or ⌘ and those said before. */
const looks = new Set([
  "KeyB", "KeyI", "KeyU", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Backslash", "⇧KeyX", "⇧Period", "⇧Comma", "⇧KeyF", "⇧KeyP", "⇧Minus", "⌥KeyT",
  ...[1, 2, 3, 4, 5, 6, 7].map((number) => `⇧Digit${number}`),
]);
const others = new Set([
  "Enter", "KeyD", "KeyR", "KeyE", "KeyT", "KeyL", "Digit9", "Digit0", "⇧Digit9", "⇧Digit0", "⇧KeyL", "⇧KeyT", "⇧F3", "Semicolon", "⇧Semicolon", "Quote", "⇧Quote", "Minus", "⇧Equal",
]);
const alone = new Set(["⌥Equal", "⌥⇧ArrowRight", "⌥⇧ArrowLeft"]);

/** What a key is for, of those for a sheet's cells: "look" or "cells"; null for any other. */
export function forCells(event) {
  const { code, shiftKey, altKey } = event;
  if (altGr(event)) return null;
  const held = event.ctrlKey || event.metaKey, name = `${altKey ? "⌥" : ""}${shiftKey ? "⇧" : ""}${code}`;
  if (lookOf(event) || (held && looks.has(name))) return "look";
  return (held ? others.has(name) : alone.has(name)) ? "cells" : null;
}

/** What the engine says is chosen over the cells: which, and whether its words are being written; null for none. */
const overIn = (seen) => (seen?.selectedObject
  ? { kind: seen.selectedObject.kind, id: seen.selectedObject.id, writing: inWriting(seen) } : null);
const same = (one, other) => one?.kind === other?.kind && one?.id === other?.id;
/** Whether one of the engine's windows has the keys, or all that is typed. */
const inWindow = (seen) => Boolean(seen.dialog || seen.backstage);

/** What is chosen over them as last told, undefined where it may be another since; what the engine showed then, and by how many percent the sheet is drawn. */
let over = null, shown = null, zoom = 100;
export const chosenOver = () => over;
/** How often anything came that may change what is chosen, or what there is to choose. */
let changes = 0;
/** Whether anything is over the cells of the sheet shown; null where that isn't known. */
let any = null;
/** The cell chosen by the engine's answer, asked for now, once it comes; null for none. */
const cellIn = (inspected) => {
  const mine = changes;
  return inspected.then(({ activeCell, activeSheet, sheets }) => {
    const sheet = sheets?.[activeSheet];
    zoom = sheet?.zoom ?? 100;
    if (mine === changes && sheet) any = Boolean(sheet.charts?.length || sheet.images || sheet.shapes);
    return activeCell ?? null;
  }).catch(() => null);
};
/** The one the person is at, and the cell chosen as they came to it, behind it or out of sight. */
let behind = null;
/** That cell for one that may be chosen and isn't told of yet: as it was pressed, or as the page went to another cell since. */
let before = null;
/** When the engine had drawn what came last: what it was asked before says nothing of it. */
let heardAt = 0;
/** When a letter came last, or what else begins to write; and when the engine was asked what it `shown`. */
let wroteAt = 0, shownAt = -1;
/** Something came that may change what is chosen, which the engine has once `taken`; and what there is to choose, if it `brings` anything or goes to another sheet. */
const mayChange = (taken, brings = true) => {
  over = undefined;
  if (brings) any = null;
  heardAt = Infinity;
  changes += 1;
  const mine = changes;
  // It takes a key or a press in the drawing after it, once it has answered what it was asked by then.
  void Promise.resolve(taken).catch(() => undefined).then(drawn).then(() => mine === changes && (heardAt = performance.now()));
};

const letGo = (control) => control.request("ui.object.select", {}).catch(() => undefined);
/**
 * What is chosen over the cells, by what the engine was `seen` to show: let go of, and null, where another cell has been
 * chosen since the person came to it. `inspected` is its answer where that is, if it was asked for with that.
 */
async function stillOver(control, seen, inspected) {
  const now = overIn(seen);
  if (!now || now.writing) return now;
  const cell = cellIn(inspected ?? control.docInspect());
  if (!same(behind, now)) {
    behind = { ...now, cell: before ?? cell };
    // Come to by nothing told of before, it is chosen whatever the cell.
    if (!before) return now;
    before = null;
  }
  const at = behind, [was, is] = await Promise.all([at.cell, cell]);
  // Whoever else asked by now may have let go of it, or the person pressed it once more.
  if (was === is || was === null || is === null || (at !== behind && !at.left)) return now;
  if (at === behind) behind = null;
  await (at.left ??= letGo(control));
  return null;
}
/** What the engine shows now, as it is asked, and what is chosen `over` its cells with the person at it: null for nothing, and while one of its windows has the keys. */
export async function overNow(control, inspected) {
  const seen = await control.uiInspect();
  if (inWindow(seen)) return { seen, over: null };
  const found = await stillOver(control, seen, inspected);
  return { seen: found ? seen : { ...seen, selectedObject: null }, over: found };
}

/** Whether a press is on the bar above the cells that has what the one chosen holds, or on a button of it. */
function onBar({ target, clientX, clientY }) {
  if (!shown?.grid || !(target instanceof HTMLCanvasElement)) return false;
  const { left, top, width } = target.getBoundingClientRect(), scale = shown.window[0] / width, down = (clientY - top) * scale;
  const [from, to] = barDown(shown, zoom);
  return down > from && down < to && (clientX - left) * scale > boxWide;
}
/** How the mouse is over an object, and over the marks around one chosen. */
const overObject = /^(?:move|(?:ew|ns|nwse|nesw)-resize)$/u;
/** Whether a press is on the cells, and what is over them. */
function onCells({ target, clientY }) {
  if (!shown?.grid || !(target instanceof HTMLCanvasElement)) return true;
  const { top, width } = target.getBoundingClientRect(), down = (clientY - top) * (shown.window[0] / width);
  return down >= shown.grid[1] && down <= shown.grid[1] + shown.grid[3];
}

/** How many drawings what is pressed twice may take to open, to be written in. */
const opensIn = 4;
/** How often the engine is asked at the most whether it writes in what was opened by now. */
const mostAsked = 20;
/** Till it is known whose the keys are after a press on `canvas`, made `twice` or once, and what has them takes words; `before`, what was chosen till then, where something was written. */
async function whose(canvas, twice, before) {
  const mine = changes, control = engine;
  // The press is with the engine once all that hears of it has.
  await new Promise((done) => setTimeout(done));
  drawAtOnce();
  if (before) await entersLeft(control, before);
  for (let drawings = 0; ; drawings += 1) {
    if (drawings) drawAtOnce();
    const asked = performance.now(), inspected = control.docInspect(), answers = Promise.all([overNow(control, inspected), cellIn(inspected)]);
    await taken();
    const [{ seen, over: found }] = await answers;
    if (mine !== changes) return;
    [over, shown, shownAt] = [found, seen, asked];
    if (inWriting(seen)) {
      // A cell written in before has them already, or a formula another sheet is pressed for, whose bar takes them (formula-over-sheets.js).
      if (seen.editor && !twice) return;
      // What is opened by it is written in once it had the keys through a drawing or two, in which the engine may put a new
      // box in the place of the one it types through: a letter begun in that was parted.
      for (let asks = 0, had = 0; asks < mostAsked && had < 3; asks += 1) {
        const looks = () => atOnce(control.uiInspect());
        await (saysAnew(looks) ?? looks());
        had = onCanvas(canvas) ? 0 : had + 1;
      }
      return;
    }
    if (!twice || !found || drawings === opensIn) return;
  }
}

/** Whether letters typed in `field` go nowhere: with something chosen over the cells, surely, and none of its words being written, nor any in a box beside the cells. */
const lettersOut = (field) => Boolean(over) && !over.writing && !inOwnBox(field, shown);
const writes = (event) => event.keyCode === 229 || event.key === "Dead" || (event.key.length === 1 && ((!event.ctrlKey && !event.metaKey && !event.altKey) || altGr(event)));

/** The box a letter is being put together in for nobody, and what was in it before. */
let away = null;
const boxValue = Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement?.prototype ?? {}, "value");

/** The control of the engine whose keys are heard. */
let engine = null;
/** Whether the last press may have been on something over the cells; and what was chosen till then, as a promise, where something may have been being written and it wasn't on a cell. */
let mayBeOver = false, chosenBefore = null;
/** Whether something may be being written, by what the engine told last. */
const mayWrite = () => !shown || inWriting(shown) || wroteAt >= shownAt;
/** Hears the keys before whatever else on the page does with them: it is read before an engine starts. */
if (globalThis.window) {
  const mine = (event) => (event.preventDefault(), event.stopImmediatePropagation());
  /** Whether it is the engine's now: what waits behind something else is looked at as it is given, by what is chosen then. */
  const its = (event) => engine !== null && takenByEngine(event.target) && !engine.pastes?.holds(event);
  window.addEventListener("keydown", (event) => {
    if (!its(event)) return;
    if (away || (lettersOut(event.target) && (writes(event) || (event.key === "F2" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)))) return mine(event);
    // By an arrow what is chosen is moved, and stays so: a letter right after one isn't for the cell behind it either.
    const held = event.ctrlKey || event.metaKey || event.altKey, moves = over && !over.writing && event.key.startsWith("Arrow") && !held;
    if (writes(event) || event.key === "F2") wroteAt = performance.now();
    if (!modifiers.has(event.key) && !writes(event) && !moves) mayChange(undefined, held);
  }, true);
  // A letter that waited is written in the box with no key of it told of.
  window.addEventListener("input", (event) => { if (its(event)) wroteAt = performance.now(); }, true);
  // The browser goes on with a letter put together of several keys, whoever stops its key: it is told to nobody, and taken out of the box.
  window.addEventListener("compositionstart", (event) => {
    if (!its(event) || !lettersOut(event.target)) return;
    away = { box: event.target, had: boxValue.get.call(event.target) };
    event.stopImmediatePropagation();
  }, true);
  for (const kind of ["compositionupdate", "beforeinput", "input"]) {
    window.addEventListener(kind, (event) => away?.box === event.target && event.stopImmediatePropagation(), true);
  }
  window.addEventListener("compositionend", (event) => {
    if (away?.box !== event.target) return;
    event.stopImmediatePropagation();
    const { box, had } = away;
    // The browser's last word of it, an `input`, comes after this.
    setTimeout(() => {
      if (!boxKept(box)?.forNothing()) boxValue.set.call(box, had);
      away = null;
    });
  }, true);
  for (const kind of ["pointerdown", "pointerup", "paste", "drop"]) {
    window.addEventListener(kind, (event) => {
      if (!engine || !takenByEngine(event.target)) return;
      // Pressed itself, whatever cell is chosen by then, the person is at it. What came right before, an Enter say, may take the cell on yet.
      if (kind === "pointerdown" && onCells(event)) {
        behind = null;
        before = heardAt !== Infinity && overObject.test(event.target.style.cursor) ? cellIn(engine.docInspect()) : null;
      }
      if (kind === "pointerdown") chosenBefore = mayWrite() && !onCells(event) ? chosenNow(engine) : null;
      if (kind === "pointerdown") mayBeOver = over !== null || any !== false || overObject.test(event.target.style.cursor);
      mayChange(undefined, !kind.startsWith("pointer") || !onCells(event));
      if (kind !== "pointerup" || event.pointerType === "touch" || event.button || !(event.target instanceof HTMLCanvasElement) || !its(event)) return;
      if (presses() > 1) wroteAt = performance.now();
      if (presses() > 1 || mayBeOver || chosenBefore) keysAfter(engine, whose(event.target, presses() > 1, chosenBefore));
    }, true);
  }
  wordsForNothing((field) => engine !== null && lettersOut(field));
}

/** What the page has done by itself, as it is saved say, which changes nothing of what is chosen. */
const aside = /^(?:app\.region$|file\.save|font\.)/u;
/** The page's commands that take the person to a cell. */
const goes = /^(?:selection\.set|edit\.(?:find|goTo|goToSpecial))$/u;

/** Has what is chosen over the cells known here, once `control` tells what its engine shows. */
export function watchOver(control) {
  engine = control;
  over = undefined;
  behind = before = shown = any = null;
  for (const name of ["execute", "request"]) {
    const ask = control[name];
    control[name] = (command, ...rest) => {
      if (onlyAsks(command) || aside.test(command)) return ask.call(control, command, ...rest);
      if (!goes.test(command)) before = null;
      else if (over === undefined && !behind) before ??= cellIn(control.docInspect());
      // One the page chooses, the person is at.
      if (command === "ui.object.select") behind = null;
      const answer = ask.call(control, command, ...rest);
      mayChange(answer);
      return answer;
    };
  }
  control.shows(async (seen, all, asked, inspected) => {
    [shown, shownAt] = [seen, asked];
    if (asked <= heardAt) return;
    const now = inWindow(seen) ? null : overIn(seen), mine = changes;
    if (over && now && !over.writing && !now.writing && same(over, now)) return;
    if (!now && !inWindow(seen)) behind = before = null;
    const found = now && await stillOver(control, seen, inspected);
    if (mine === changes) over = found;
  }, () => (over === undefined && (behind || before) ? control.docInspect() : null));
  doBeforePresses((event) => {
    // Asked only where something may be being written: the menu is there at the press otherwise.
    if (event.button === 2) return mayWrite() ? entersFirst(control, event) : null;
    if (over === null || !onBar(event)) return null;
    return overNow(control).then((it) => it.over && letGo(control));
  });
}
