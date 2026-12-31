// A formula written over a workbook's sheets: begun on one, with cells of another pressed for it.
//
// The spreadsheet reads what is typed through the cell that is written in, which it draws on the cell's own sheet alone.
// With another sheet before the person nothing took the keys: Enter didn't end the formula, nor did Escape give it up,
// and what was typed on was dropped, though the formula stood in the bar above. That bar takes the keys on every sheet.
// So it has them as soon as a key comes where the cell can't, with the caret where it was: after a cell just pressed,
// which the engine keeps itself, or as far from the end as the arrows took it. And so it has on the cell's own sheet,
// where a press on nothing — a bar the sheet is scrolled by, the empty end of the row of tabs — took them from the cell.
//
// Entered, the sheet it was begun on is shown again, as the engine does. Given up, it stayed on the other: it is shown
// again then too.
import { onCanvas, saysAnew } from "./box-keeps.js";
import { beforeKeys, keysWait, pastes, tellNow, writesInBox } from "./keys-held.js";
import { frame, modifiers } from "./keys-after-press.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { atOnce } from "./presses.js";

/** How tall the formula bar is, and how much taller where it is made so, and the letters of the columns between it and the cells are at least. In the engine's own points. */
const barHeight = 30, barMore = 60, lettersAtLeast = 16;
/** How often it is asked at the most whether it writes in the bar by now; and how often the bar is pressed at the most till it does, for what is typed next. */
const mostAsked = 20, mostPressed = 3;
/** From where to where down its window the engine's formula bar is, by what it says it shows and by how many percent the sheet is drawn at. */
export function barDown({ grid, ui }, zoom = 100) {
  const foot = grid[1] - Math.max(lettersAtLeast, 0.21 * zoom);
  return [foot - barHeight - (ui?.formulaBarExpanded ? barMore : 0), foot];
}

/**
 * Has the engine starting on `canvas` go on with a formula over the workbook's other sheets. Called before what keeps the
 * keys in their order (keys-held.js), which has them wait meanwhile. `control` answers the engine's own control calls,
 * once it is ready.
 */
export function formulaOverSheets(app, canvas, control) {
  if (app !== "gridcraft") return;
  // Whether something may be being written in a cell; and that cell's sheet, with what was written there as it was left.
  let writing = false, home = null;
  // How many letters before the end of it the caret is, as the keys took it there: the engine doesn't say. Not known (NaN) where a press put it.
  let back = NaN;
  // How far down the canvas the cells begin; and whether the formula bar, which the person keeps out of sight, was shown for it.
  let cells = 0, shown = false;
  // Whether the bar is being given the keys; whether it was, as far as it takes them, since anything was pressed, and how often it took none.
  let giving = false, given = false, refused = 0;
  const scaleOf = ({ window: drawn }) => canvas.getBoundingClientRect().width / drawn[0];
  const look = async (...more) => {
    // Asked together, for the one moment: a tab may be pressed meanwhile.
    const [seen, { sheet }, ...others] = await Promise.all([control().uiInspect(), control().execute("sheet.activate", {}), ...more]);
    return { ...seen, sheet, others };
  };
  /** Before a press, so far down the canvas, or a key that turns to another sheet. */
  const mayLeave = async (down = Infinity) => {
    const { editor, sheet, mode, ...seen } = await look();
    cells = seen.grid[1] * scaleOf(seen);
    if (!editor) writing = false;
    // Till it is moved in what is written, it is after all of it.
    if (down < cells - lettersAtLeast) back = NaN;
    else if (mode !== "Edit") back = 0;
    home = !editor ? null : home && home.cell === editor.cell && home.sheet !== sheet ? home : { sheet, cell: editor.cell, input: editor.input };
  };
  const press = (x, y) => {
    const { left, top } = canvas.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: left + x, clientY: top + y };
    for (const [type, held] of [["pointerdown", { button: 0, buttons: 1 }], ["pointerup", { button: 0 }]]) {
      tellNow(canvas, new PointerEvent(type, { ...at, ...held }));
      drawAtOnce();
    }
  };
  const tellKey = (key) => tellNow(canvas, new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
  /** The formula bar has the keys, where the cell can't: on another sheet, or having been written in the bar. `ends` is whether what comes is done wherever the caret is. Answers false where the bar was pressed and took none. */
  const toBar = async (ends) => {
    // What it is asked it answers before it takes what was pressed since its last drawing: the cell chosen a moment ago is in the formula first.
    for (let drawings = 0; drawings < 2; drawings += 1) drawAtOnce();
    const asks = () => atOnce(look(control().request("ui.set", {}), control().execute("document.inspect", {})));
    const { editor, sheet, others: [{ formulaBar }, { sheets }], ...seen } = await (saysAnew(asks) ?? asks());
    if (!editor || !onCanvas(canvas)) return;
    // It takes the caret over after a place just chosen, and else has it where it was pressed.
    const goesOn = !editor.formulaBar && home !== null && editor.input !== home.input;
    if (!goesOn && !ends && Number.isNaN(back)) return;
    let { grid } = seen;
    if (!formulaBar) {
      await atOnce(control().execute("view.formulaBar", { on: true }));
      shown = true;
      ({ grid } = await atOnce(control().uiInspect()));
    }
    // Its lower end, beside the button that makes it taller: after what is written in it, however tall it is.
    const [, foot] = barDown({ grid }, sheets[sheet]?.zoom), scale = scaleOf(seen);
    press(0.75 * seen.window[0] * scale, (foot - barHeight / 3) * scale);
    // It takes words there a drawing or two after that, once it had the keys through one: what it was given sooner went nowhere.
    let had = 0;
    for (let asked = 0; asked < mostAsked && had < 2; asked += 1) {
      const looks = () => atOnce(control().uiInspect()), { editor: written } = await (saysAnew(looks) ?? looks());
      had = written?.formulaBar && !onCanvas(canvas) ? had + 1 : 0;
    }
    if (had < 2) return false;
    if (goesOn || ends) return;
    const steps = back;
    tellKey("End");
    for (let step = 0; step < steps; step += 1) tellKey("ArrowLeft");
  };
  /** Once nothing is being written any more. Given up, the sheet it was begun on is shown again, as the engine shows it where it was entered. */
  const maybeEnded = async (begunOn) => {
    await frame();
    await frame();
    const { editor, sheet } = await look();
    if (editor) return;
    if (begunOn !== null && begunOn !== sheet) await control().execute("sheet.activate", { sheet: begunOn });
    if (shown) await control().execute("view.formulaBar", { on: false });
    writing = shown = false;
    home = null;
  };
  const ends = (givenUp) => {
    const { sheet } = home;
    setTimeout(() => void (givenUp ? keysWait(maybeEnded(sheet)) : maybeEnded(null)).catch(() => undefined));
  };
  /** Has the bar have the keys before a `key` that comes, or words, null for them. */
  const gives = async (key) => {
    giving = true;
    const took = await toBar(["Enter", "Tab", "Escape"].includes(key) || /^F\d/u.test(key ?? "")).catch(() => undefined);
    // What waits for it isn't given while the bar may still take it.
    given = took !== false || (refused += 1) >= mostPressed;
    giving = false;
  };
  const its = (event) => control() && takenByEngine(event.target) && !pastes.holds(event);
  const downFrom = (event) => event.clientY - canvas.getBoundingClientRect().top;
  window.addEventListener("pointerdown", (event) => {
    if (giving || !its(event)) return;
    given = false;
    refused = 0;
    if (writing) void mayLeave(downFrom(event)).catch(() => undefined);
    else back = NaN;
  }, true);
  window.addEventListener("dblclick", (event) => {
    if (!its(event)) return;
    writing = true;
    back = NaN;
  }, true);
  window.addEventListener("pointerup", (event) => {
    // Over the cells are the buttons that enter it and give it up.
    if (home && !giving && its(event)) ends(downFrom(event) < cells - lettersAtLeast);
  }, true);
  window.addEventListener("keydown", (event) => {
    const { isTrusted, target, key, keyCode, shiftKey, ctrlKey, metaKey, altKey } = event;
    if (modifiers.has(key) || !control() || !takenByEngine(target)) return;
    const done = ["Enter", "Tab", "Escape"].includes(key), held = ctrlKey || metaKey || altKey;
    if (writing && isTrusted && target === canvas && document.activeElement === canvas) {
      if (giving) return;
      // The key comes again after that, with all that is typed meanwhile, which is written in the box by then. Where it
      // waits for something else already, till it is known what was pressed say, the bar is given them after that (below).
      if (!pastes.holds(event)) void keysWait(gives(key));
      return writesInBox(canvas);
    }
    if (pastes.holds(event)) return;
    if (writing && key.startsWith("Page")) {
      given = false;
      void mayLeave().catch(() => undefined);
    }
    if (done && home) ends(key === "Escape");
    if (key === "End" || key === "F2") back = 0;
    else if (key === "Home" || (key.startsWith("Arrow") && (held || shiftKey || key.endsWith("p") || key.endsWith("n")))) back = NaN;
    else if (key === "ArrowLeft") back += 1;
    else if (key === "ArrowRight" || key === "Delete") back = Math.max(0, back - 1);
    if (key === "F2" || (!(ctrlKey || metaKey) && (key.length === 1 || keyCode === 229))) writing = true;
  }, true);
  // A letter that waited is written in the box with no key of it told of.
  window.addEventListener("input", (event) => (writing ||= Boolean(its(event))), true);
  beforeKeys(({ key }) => (writing && !giving && !given && control() && canvas.isConnected && onCanvas(canvas) ? gives(key?.key) : null));
}
