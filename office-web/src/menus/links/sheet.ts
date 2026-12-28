// The link of a sheet's cell that was pressed. The spreadsheet goes to a link's address as its cell is let go of, after a
// window that asks, and chooses the cell only while it is held a while. With Alt it only chooses it, and Alt does
// nothing else to a press let go where it began — a box to tick, a filter's button, a row's or a column's head, a tab —:
// so a plain press on the sheet ends with it, and the cell's link has its box, as any other's. The tip the engine shows
// a link that is pointed at stays: it tells nothing of which cells link, nor where they are.
import { linkIcons } from "@leafen/shared-web/linkBox";
import type { Control } from "../context/place";
import { cellShown } from "../linkPlace";
import { addressShown, type LinkAt } from "./link";

/** Has the engine choose what is pressed, and go nowhere. */
export function onlyChooses(event: PointerEvent): void {
  Object.defineProperty(event, "altKey", { configurable: true, value: true });
}

type Rect = [left: number, top: number, width: number, height: number];
type Seen = { window: [number, number]; grid: Rect | null; editor: unknown; dialog: unknown; selectedObject: unknown };
type Cell = { cell: string; input?: unknown; formula?: unknown; hyperlink?: { external?: boolean; target?: string } | null };
/** How far in from the start of a cell's words its link's box stands. */
const inFrom = 12;
const halfRow = 10;

export const sheetLink: LinkAt = async (control: Control, { canvas, x, y }) => {
  const [seen, cell] = (await Promise.all([control.uiInspect(), control.execute("cell.get", {})])) as [Seen, Cell];
  const target = cell.hyperlink?.target;
  if (!target || !seen.grid || seen.editor || seen.dialog || seen.selectedObject) return null;
  const on = canvas.getBoundingClientRect();
  const scale = on.width / seen.window[0];
  const [left, top, width, height] = seen.grid.map((one) => one * scale);
  if (x < on.left + left || x > on.left + left + width || y < on.top + top || y > on.top + top + height) return null;
  // By the press where the cell's own place isn't told.
  const shown = (await cellShown(control)) ?? { left: x - inFrom, head: y - halfRow, foot: y + halfRow };
  // One a formula makes is the formula's: it is changed and taken away with that.
  const made = /^=\s*HYPERLINK\s*\(/iu.test(String(cell.formula ?? cell.input ?? ""));
  return {
    ...(cell.hyperlink?.external === false ? { words: target, icon: linkIcons.sheet, go: () => control.execute("link.open", { cell: cell.cell }), address: null } : addressShown(target)),
    at: new DOMRect(shown.left, shown.head, 0, shown.foot - shown.head), from: inFrom, edits: !made,
    remove: made ? undefined : ({ run }) => run("edit.clearHyperlinks", { range: cell.cell }),
  };
};
