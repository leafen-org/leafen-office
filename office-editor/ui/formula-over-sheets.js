// A formula written over a workbook's sheets: begun on one, with cells of another pressed for it.
//
// The spreadsheet reads what is typed through the cell that is written in, which it draws on the cell's own sheet alone.
// With another sheet before the person nothing took the keys: Enter didn't end the formula, nor did Escape give it up,
// and what was typed on was dropped, though the formula stood in the bar above. That bar takes the keys on every sheet.
// So it has them as soon as a key comes where the cell can't, with the caret where it was: after a cell just pressed,
// which the engine keeps itself, or as far from the end as the arrows took it.
//
// Entered, the sheet it was begun on is shown again, as the engine does. Given up, it stayed on the other: it is shown
// again then too.
import { keysWait, pastes, tellNow } from "./keys-held.js";
import { frame, hasKeys, modifiers } from "./keys-after-press.js";
import { takenByEngine } from "./late-keys.js";

/** How tall the formula bar is, and the letters of the columns between it and the cells are at least. In the engine's own points. */
const barHeight = 30, lettersAtLeast = 16;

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
  let giving = false;
  const scaleOf = ({ window: drawn }) => canvas.getBoundingClientRect().width / drawn[0];
  const look = async () => {
    // Asked together, for the one moment: a tab may be pressed meanwhile.
    const [seen, { sheet }] = await Promise.all([control().uiInspect(), control().execute("sheet.activate", {})]);
    return { ...seen, sheet };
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
  const press = async (x, y) => {
    const { left, top } = canvas.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: left + x, clientY: top + y };
    for (const [type, held] of [["pointerdown", { button: 0, buttons: 1 }], ["pointerup", { button: 0 }]]) {
      tellNow(canvas, new PointerEvent(type, { ...at, ...held }));
      await frame();
    }
  };
  const tellKey = (key) => tellNow(canvas, new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
  /** The formula bar has the keys, where the cell can't: on another sheet, or having been written in the bar. `ends` is whether what comes is done wherever the caret is. */
  const toBar = async (ends) => {
    const { editor, sheet, ...seen } = await look();
    if (!editor || !(editor.formulaBar || (home && home.sheet !== sheet)) || document.activeElement !== canvas) return;
    // It takes the caret over after a place just chosen, and else has it where it was pressed.
    const taken = !editor.formulaBar && editor.input !== home.input;
    if (!taken && !ends && Number.isNaN(back)) return;
    let { grid } = seen;
    if (!(await control().request("ui.set", {})).formulaBar) {
      await control().execute("view.formulaBar", { on: true });
      shown = true;
      ({ grid } = await control().uiInspect());
    }
    // Its lower end, beside the button that makes it taller: after what is written in it, however tall it is.
    const { sheets } = await control().execute("document.inspect", {});
    const letters = Math.max(lettersAtLeast, 0.21 * (sheets[sheet]?.zoom ?? 100)), scale = scaleOf(seen);
    await press(0.75 * seen.window[0] * scale, (grid[1] - letters - barHeight / 3) * scale);
    await hasKeys(canvas);
    if (taken || ends) return;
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
  const its = (event) => control() && takenByEngine(event.target) && !pastes.holds(event);
  const downFrom = (event) => event.clientY - canvas.getBoundingClientRect().top;
  window.addEventListener("pointerdown", (event) => {
    if (giving || !its(event)) return;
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
    if (modifiers.has(key) || !its(event)) return;
    const done = ["Enter", "Tab", "Escape"].includes(key), held = ctrlKey || metaKey || altKey;
    if (writing && isTrusted && target === canvas && document.activeElement === canvas) {
      if (giving) return;
      giving = true;
      // The key comes again after that.
      return void keysWait(toBar(done || /^F\d/u.test(key))).catch(() => undefined).finally(() => (giving = false));
    }
    if (writing && key.startsWith("Page")) void mayLeave().catch(() => undefined);
    if (done && home) ends(key === "Escape");
    if (key === "End" || key === "F2") back = 0;
    else if (key === "Home" || (key.startsWith("Arrow") && (held || shiftKey || key.endsWith("p") || key.endsWith("n")))) back = NaN;
    else if (key === "ArrowLeft") back += 1;
    else if (key === "ArrowRight" || key === "Delete") back = Math.max(0, back - 1);
    if (key === "F2" || (!(ctrlKey || metaKey) && (key.length === 1 || keyCode === 229))) writing = true;
  }, true);
}
