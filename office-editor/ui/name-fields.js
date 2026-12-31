// The spreadsheet's own fields for a name — a sheet's, written on its tab, and a range's, in the box beside the formula
// bar — end with their Enter, and none of it goes on to the cells.
//
// The engine takes all that came since it last drew at once. Letters that came together with the Enter after them were
// written in the chosen cell, over what it held: so those before the Enter are drawn first. And on a tab the cells heard
// the Enter too, however long after the letters it came: the cell chosen moved down, and a message why the name can't be
// so was closed as it opened. A Tab ends that field as well, and is the field's alone.
//
// A name that can't be so stays in its field, all of it chosen, to be put right or written over: the engine closed the
// field over its message, and what was written was lost. So on a tab the engine is asked for the name before the field
// is left (its command names the sheet, or says why not), and in the box, whose Enter may as well go to a cell or make a
// name, what was written is written there again once it was refused. The page is told why (engine-refuses.js).
import { pastes, tellNow } from "./keys-held.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { boxControl } from "./notes-pane.js";

/** How tall the row of the tabs is, and how wide the box beside the formula bar, in the engine's own points. */
const tabsHigh = 32;
export const boxWide = 130;
/** The most between two presses that open a tab's name, and how far apart they may be. */
const twice = 600, near = 8;
/** How often a question the engine had no room for is asked again, and how long after the last time. */
const mostTries = 100, again = 50;

/** Has the engine starting on `canvas` end its fields for names there. `control` answers its own control calls, once it is ready. */
export function namesEndInField(app, canvas, control) {
  if (app !== "gridcraft") return;
  const box = boxControl(canvas);
  /** Where the cells begin and end, and the tabs, down the canvas, as of the last press; and that press, with whether a tab's name was open for it to be in, or by it, the second on one. */
  let rows = null, last = null;
  const look = async () => {
    const { grid, window: drawn } = await control().uiInspect();
    const scale = canvas.getBoundingClientRect().width / drawn[0];
    rows = grid && { top: grid[1] * scale, bottom: (grid[1] + grid[3]) * scale, end: (grid[1] + grid[3] + tabsHigh) * scale, box: boxWide * scale };
  };
  const down = (y) => y - canvas.getBoundingClientRect().top;
  const onTabs = (y) => rows !== null && y > rows.bottom && y <= rows.end;
  // What is written in is where the engine's box stands, which is put at the edge for a cell out of sight.
  const writesOnTab = (on) => on instanceof HTMLInputElement && takenByEngine(on) && onTabs(down(on.getBoundingClientRect().top));
  const press = (key, code = key) => {
    for (const kind of ["keydown", "keyup"]) tellNow(canvas, new KeyboardEvent(kind, { key, code, bubbles: true, cancelable: true }));
  };
  /** All that is written in the field, chosen in it; the letters before it drawn first. */
  const written = () => {
    drawAtOnce();
    box.all();
    drawAtOnce();
    return box.words();
  };

  /** The engine's answer, once it has room for the question: it keeps so many waiting and no more, which letters written faster than it draws fill. */
  const answer = async (question) => {
    for (let tries = 0; ; tries += 1) {
      try {
        return await question();
      } catch (error) {
        if (tries === mostTries || !/ is busy: /u.test(error?.message)) throw error;
        drawAtOnce();
        await new Promise((done) => setTimeout(done, again));
      }
    }
  };

  /** Names the sheet shown `name`, as its tab says, and leaves the field, by the key `pressed`; one that can't be so stays in it. */
  const nameSheet = async (name, pressed) => {
    let ends = "Escape";
    try {
      // A cell out of sight was written in after all.
      if ((await answer(() => control().uiInspect())).editor) return void ["keydown", "keyup"].forEach((kind) => tellNow(canvas, new KeyboardEvent(kind, pressed)));
      const { activeSheet: sheet, sheets } = await answer(() => control().execute("document.inspect", {}));
      if (name !== sheets[sheet].name) await answer(() => control().execute("sheet.rename", { sheet, name }));
    } catch (error) {
      if (control().refused?.(error?.message)) return;
      // What the page has no words for the engine says itself, asked by its own key.
      ends = "Tab";
    }
    // The field is gone before what was typed since comes.
    last = null;
    press(ends);
    drawAtOnce();
    drawAtOnce();
  };

  /** Writes `name`, which the box beside the formula bar had, in it again if it was refused; `at`, where it was pressed. */
  const nameAgain = async (name, { clientX, clientY }) => {
    const since = performance.now();
    // The Enter has come to the engine by then.
    await new Promise((done) => setTimeout(done));
    drawAtOnce();
    if (!["name", "nameTaken"].includes(await answer(async () => control().refusal?.(since)))) return;
    const mouse = { clientX, clientY, pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, cancelable: true };
    for (const [kind, button, buttons] of [["pointermove", -1, 0], ["pointerdown", 0, 1], ["pointerup", 0, 0]]) {
      tellNow(canvas, new PointerEvent(kind, { ...mouse, button, buttons }));
      drawAtOnce();
    }
    box.all();
    box.write(name);
    written();
  };

  window.addEventListener("pointerdown", ({ target, clientX, clientY, timeStamp: at }) => {
    if (target !== canvas || !control()) return;
    const x = clientX - canvas.getBoundingClientRect().left, y = down(clientY);
    const second = last !== null && at - last.at < twice && Math.hypot(x - last.x, y - last.y) < near;
    last = { x, y, at, clientX, clientY, tab: second || (last?.tab === true && onTabs(y) && writesOnTab(document.activeElement)) };
    void look().catch(() => undefined);
  }, true);
  window.addEventListener("keydown", (event) => {
    const { target, key, keyCode, isComposing, ctrlKey, metaKey, altKey } = event;
    if ((key !== "Enter" && key !== "Tab") || isComposing || keyCode === 229 || !last || !rows || !(target instanceof HTMLInputElement) || !takenByEngine(target) || pastes.holds(event)) return;
    const named = last.tab && onTabs(last.y) && writesOnTab(target), held = ctrlKey || metaKey || altKey;
    if (named && !held) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return void pastes.wait(nameSheet(written(), event));
    }
    if (key !== "Enter" || (!named && last.y >= rows.top)) return;
    if (named || held || last.x > rows.box) return drawAtOnce();
    void pastes.wait(nameAgain(written(), last));
  }, true);
}
