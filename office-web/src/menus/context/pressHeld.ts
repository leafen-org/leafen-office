// Whether the right button was pressed on what is chosen in a document, which then stays chosen. A table's cells are
// told by where they stand on the page, with the caret left alone: put where the press is and back, it would leave the
// words between the cells chosen in their place (chosenCells.ts). Where a press is among words only the caret can tell,
// put there and back in a frame.
import { aside, END } from "../../engineCalls";
import { cellsBetween, several, type Chosen, type Spot } from "../../chosenCells";
import type { Control } from "./place";

/** A press on a page of the document, by the page's number from 0, in points. */
export type OnPage = { page: number; x: number; y: number };

export const sooner = (one: Spot, other: Spot): number => {
  for (let n = 0; n < Math.max(one.path.length, other.path.length); n++) {
    const by = (one.path[n] ?? -1) - (other.path[n] ?? -1);
    if (by) return by;
  }
  return one.off - other.off;
};

/** Whether a place in the document is in what is chosen: between its ends, or in one of the cells chosen. */
function placeHeld(words: Chosen, at: Spot): boolean {
  if (JSON.stringify(at.story) !== JSON.stringify(words.anchor.story)) return false;
  const cells = cellsBetween(words);
  if (cells && several(cells)) {
    const { table, rows, columns } = cells;
    const [row, column] = at.path.slice(table.length);
    return table.every((n, level) => at.path[level] === n) && row >= rows[0] && row <= rows[1] && column >= columns[0] && column <= columns[1];
  }
  const [first, last] = [words.anchor, words.focus].sort(sooner);
  return sooner(first, at) <= 0 && sooner(at, last) <= 0;
}

type Stands = { page: number; x: number; y: number; cell: { x: number; y: number; w: number; h: number } | null } | null;
/**
 * Whether a press is in the cells chosen: from the first's top to the last's foot, and between their sides, whatever
 * cells of theirs are merged. One cell chosen whole counts with them. Null where what is chosen is no cells, or it
 * can't be told so.
 */
async function cellsHold(control: Control, words: Chosen, { page, x, y }: OnPage): Promise<boolean | null> {
  const cells = cellsBetween(words);
  // A page's head and foot stand on every page, and are told on one.
  if (!cells || words.anchor.story !== "body") return null;
  const [first, last] = [words.anchor, words.focus].sort(sooner);
  const inside = cells.table.length + 2;
  const ask = several(cells) ? [first, last].map((spot) => ({ ...spot, path: [...spot.path.slice(0, inside), 0], off: 0 }))
    : [first, last, { ...last, off: END }, { ...last, path: [...last.path.slice(0, -1), last.path[last.path.length - 1] + 1], off: 0 }];
  const { places } = (await control.execute("document.layout", { at: ask })) as { places: Stands[] };
  const [from, to, end, next] = places;
  if (!from?.cell || !to?.cell) return null;
  if (!several(cells)) {
    // All that is in the cell: from its start to its last paragraph's end.
    const whole = first.path.length === inside + 1 && last.path.length === inside + 1 && first.path[inside] === 0 && first.off === 0;
    if (!whole || next || end?.x !== to.x || end.y !== to.y) return null;
  }
  const under = page > from.page || (page === from.page && y >= Math.min(from.cell.y, to.page === page ? to.cell.y : Infinity));
  const over = page < to.page || (page === to.page && y <= Math.max(to.cell.y + to.cell.h, from.page === page ? from.cell.y + from.cell.h : 0));
  return under && over && x >= Math.min(from.cell.x, to.cell.x) && x <= Math.max(from.cell.x + from.cell.w, to.cell.x + to.cell.w);
}

/** Whether the press is on what is chosen, which is left as it is. */
export async function pressHeld(control: Control, words: Chosen, at: OnPage): Promise<boolean> {
  const held = await cellsHold(control, words, at).catch(() => null);
  if (held !== null) return held;
  const [pressed] = await aside(control, [[["caret.set", at]]]);
  return placeHeld(words, ((pressed?.[0] ?? words) as Chosen).focus);
}
