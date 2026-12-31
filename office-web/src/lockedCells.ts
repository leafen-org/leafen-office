// Whether cells of a protected sheet are locked. The spreadsheet's engine refuses only what it would take away: over a
// locked cell with nothing in it Delete and Cut did nothing, with no word of why, where Excel refuses them as any other.
// The engine tells of one cell at a time whether it is locked, a thousand of them in a tenth of a second.
import type { Control } from "./engineCalls";
import { letters } from "./menus/sheetPlaces";
import { meet, rangeOf } from "./menus/sheetCells";

/** What of a sheet is read here, as the engine lists the workbook's. */
export type SheetLocks = { name: string; protected?: boolean; usedRange?: string | null; merges?: string[] };
type Asked = { style?: { protection?: { locked?: boolean } } } | null;

/** The most cells asked after, and how many of them at once: the engine draws nothing meanwhile. */
const most = 2_000, atOnce = 200;

/** A range's own cells, by "'My sheet'!A1:B2", and the sheet it names, if any. */
export function partsOf(range: string): { sheet?: string; cells: string } {
  const [, quoted, plain, cells = range] = /^(?:'((?:[^']|'')+)'|([^'!]+))!(.*)$/su.exec(range) ?? [];
  const sheet = quoted?.replace(/''/gu, "'") ?? plain;
  return { ...(sheet === undefined ? {} : { sheet }), cells };
}

/** The cells of the ranges chosen, as far as the sheet has any and one row and column past that, which stand for all the empty ones after. */
function* cellsIn(chosen: string, used: string | null | undefined): Generator<string> {
  const [lastColumn, lastRow] = used ? rangeOf(used).to : [0, 0];
  for (const part of chosen.split(",")) {
    const { from, to } = rangeOf(part);
    for (let row = from[1]; row <= Math.min(to[1], Math.max(lastRow + 1, from[1])); row += 1) {
      for (let column = from[0]; column <= Math.min(to[0], Math.max(lastColumn + 1, from[0])); column += 1) yield `${letters(column)}${row}`;
    }
  }
}

/** Whether one of the cells chosen is locked, and in no range whoever protected the sheet left open. Of very many, the first are asked after. */
export async function lockedAmong(ask: Control, sheet: SheetLocks, chosen: string): Promise<boolean> {
  type Open = { range?: string; unlocked?: boolean }[] | null;
  const open = ((await ask.execute("review.allowEditRanges", { action: "list", sheet: sheet.name }).catch(() => null)) as Open ?? [])
    .flatMap(({ range, unlocked }) => (range && unlocked ? [partsOf(range).cells.replace(/\s+/gu, ",")] : []));
  // Of merged cells the first is the one there is: a file may say nothing of the others, which are locked then.
  const merged = (cell: string) => sheet.merges?.some((range) => meet(range, cell) && range.split(":")[0] !== cell);
  const locked = (cell: string) => ask.execute("cell.get", { sheet: sheet.name, cell }).then((told) => (told as Asked)?.style?.protection?.locked === true, () => false);
  let some: string[] = [], asked = 0;
  const anyOf = async (cells: string[]) => (await Promise.all(cells.map(locked))).some(Boolean);
  for (const cell of cellsIn(chosen, sheet.usedRange)) {
    if (asked >= most) break;
    asked += 1;
    if (merged(cell) || open.some((range) => meet(range, cell))) continue;
    if (some.push(cell) < atOnce) continue;
    if (await anyOf(some)) return true;
    some = [];
  }
  return anyOf(some);
}
