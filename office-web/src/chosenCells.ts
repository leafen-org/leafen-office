// The cells of a table chosen in a document. The engine tells what is chosen by its two ends alone, and keeps for itself
// whether that is the cells between them — a column, a block — or the words from one to the other, in the cells beside
// them too. Chosen again by its ends as a range, it is the words: what was one column is then every cell from its first
// to its last, and what is cut, deleted or written bold goes with it.
import type { Call } from "./engineCalls";

/** A place in a document: a paragraph's by its number; in a table by the table's, the row's, the cell's and its number in the cell, and so on in a table within. */
export type Spot = { story: unknown; path: number[]; off: number };
export type Chosen = { anchor: Spot; focus: Spot };
/** Two rows and two columns of a table, the first first: where its cells chosen begin and end. */
export type Cells = { table: number[]; rows: [number, number]; columns: [number, number] };

/** Whether a place comes before another of the same story. */
export function earlier(one: Spot, other: Spot): boolean {
  const at = one.path.findIndex((step, n) => step !== other.path[n]);
  return at < 0 ? one.path.length < other.path.length || one.off < other.off : one.path[at] < (other.path[at] ?? -1);
}

/** The cells two places are in, of the innermost table that has both, as from the first row and column to the last; null outside one. */
export function cellsBetween({ anchor, focus }: Chosen): Cells | null {
  if (JSON.stringify(anchor.story) !== JSON.stringify(focus.story)) return null;
  let found: Cells | null = null;
  for (let at = 0; anchor.path.length > at + 3 && focus.path.length > at + 3; at += 3) {
    if (anchor.path[at] !== focus.path[at]) break;
    const [rows, columns] = [1, 2].map((n) => [anchor.path[at + n], focus.path[at + n]].sort((one, other) => one - other) as [number, number]);
    found = { table: anchor.path.slice(0, at + 1), rows, columns };
    if (several(found)) break;
  }
  return found;
}

/** Whether they are more than the one cell. */
export const several = ({ rows, columns }: Cells): boolean => rows[0] !== rows[1] || columns[0] !== columns[1];

/** What chooses again what was chosen: a table's cells as they are dragged over, from one to the other, and all else as the range it is. */
export function chooseAgain({ anchor, focus }: Chosen): Call[] {
  const cells = cellsBetween({ anchor, focus });
  return cells && several(cells) ? [["caret.set", { pos: anchor }], ["caret.set", { pos: focus, extend: true }]] : [["select.range", { anchor, focus }]];
}
