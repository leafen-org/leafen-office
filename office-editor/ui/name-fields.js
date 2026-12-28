// The spreadsheet's own fields for a name — a sheet's, written on its tab, and a range's, in the box beside the formula
// bar — end with their Enter, and none of it goes on to the cells.
//
// The engine takes all that came since it last drew at once. Letters that came together with the Enter after them were
// written in the chosen cell, over what it held: so those before the Enter are drawn first. And on a tab the cells heard
// the Enter too, however long after the letters it came: the cell chosen moved down, and a message why the name can't be
// so was closed as it opened. A Tab ends that field as well, and is the field's alone.
import { pastes, tellNow } from "./keys-held.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";

/** How tall the row of the tabs is, in the engine's own points; the most between two presses that open a tab's name, and how far apart they may be. */
const tabsHigh = 32, twice = 600, near = 8;

/** Has the engine starting on `canvas` end its fields for names there. `control` answers its own control calls, once it is ready. */
export function namesEndInField(app, canvas, control) {
  if (app !== "gridcraft") return;
  /** Where the cells begin and end, and the tabs, down the canvas, as of the last press; and that press, with whether it was the second on a tab. */
  let rows = null, last = null;
  const look = async () => {
    const { grid, window: drawn } = await control().uiInspect();
    const scale = canvas.getBoundingClientRect().width / drawn[0];
    rows = grid && { top: grid[1] * scale, bottom: (grid[1] + grid[3]) * scale, end: (grid[1] + grid[3] + tabsHigh) * scale };
  };
  const down = (y) => y - canvas.getBoundingClientRect().top;
  const onTabs = (y) => y > rows.bottom && y <= rows.end;
  window.addEventListener("pointerdown", ({ target, clientX: x, clientY, timeStamp: at }) => {
    if (target !== canvas || !control()) return;
    const y = down(clientY);
    last = { x, y, at, second: last !== null && at - last.at < twice && Math.hypot(x - last.x, y - last.y) < near };
    void look().catch(() => undefined);
  }, true);
  window.addEventListener("keydown", (event) => {
    const { target, key, keyCode, isComposing, ctrlKey, metaKey, altKey } = event;
    if (key !== "Enter" || isComposing || keyCode === 229 || !last || !rows || !(target instanceof HTMLInputElement) || !takenByEngine(target) || pastes.holds(event)) return;
    // What is written in is where the engine's box stands, which is put at the edge for a cell out of sight.
    const named = last.second && onTabs(last.y) && onTabs(down(target.getBoundingClientRect().top));
    if (!named && last.y >= rows.top) return;
    drawAtOnce();
    if (!named || ctrlKey || metaKey || altKey) return;
    last = null;
    event.preventDefault();
    event.stopImmediatePropagation();
    for (const kind of ["keydown", "keyup"]) tellNow(canvas, new KeyboardEvent(kind, { key: "Tab", code: "Tab", bubbles: true, cancelable: true }));
  }, true);
}
