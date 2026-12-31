// Where the arrows on a sheet's filter headings are drawn. The spreadsheet's engine draws one in the lower corner of each
// heading and opens a small box of its own by a press on it, and says neither where they are nor that one was pressed. So
// their places are worked out here, from the middles of cells far out of sight, which it answers with nothing chosen
// anew: how far across a column is by a cell of its last row, how far down a row is by its last column's.
import type { EngineControl } from "../../engine";
import { perFrame } from "../../engineCalls";
import { letters, spanOf } from "../sheetPlaces";

/** Cells with a filter's arrows on the first of their rows: the sheet's own filter, or a table by its name. */
export type Filtered = { range: string; table: string | null; /** The last row is the table's totals. */ totals: boolean };
export type FilteredSheet = { name: string; filtered: Filtered[]; freeze: [rows: number, columns: number]; zoom: number };
/** A sheet as the engine tells of it (document.inspect). */
export type SheetSeen = { name: string; autofilter?: string | null; tables?: { name: string; range: string; totals?: boolean }[]; freeze?: [number, number] | null; zoom?: number };
/** A heading with its arrow: the sheet's name and the filter it is of, its column by its number, and its cell's sides on the page. */
export type Arrow = { sheet: string; of: Filtered; column: number; left: number; right: number; top: number; bottom: number; /** The arrow's own square. */ square: Box };
type Box = { left: number; right: number; top: number; bottom: number };
export type Drawn = { arrows: Arrow[]; /** The cells' part of the page. */ cells: Box };
/** How wide the first columns are and how high the first rows, on the page: below nothing across where the sheet reads from the right. */
export type Sizes = { across: number[]; down: number[] };

/**
 * What of a sheet is filtered, or may be. The engine has one filter to a sheet: while there is one, the arrows of its other
 * tables are left to the engine, which refuses what is asked of them.
 */
export function filteredOf({ name, autofilter, tables = [], freeze, zoom = 100 }: SheetSeen): FilteredSheet {
  const of = tables.map(({ name: table, range, totals = false }): Filtered => ({ range, table, totals }));
  const corner = (range: string) => range.replaceAll("$", "").split(":")[0];
  const filtered = !autofilter ? of : [of.find(({ range }) => corner(range) === corner(autofilter)) ?? { range: autofilter, table: null, totals: false }];
  return { name, filtered, freeze: freeze ?? [0, 0], zoom: zoom / 100 };
}

/** What the engine says of what it shows: its window and the cells' part of it, how far the sheet is scrolled, and the cell written in. */
export type Seen = { window: [number, number]; grid: [x: number, y: number, width: number, height: number]; scroll: [number, number]; editor?: { text?: string } | null };
type Middle = { x: number; y: number };
/** The furthest row and column worked out: a heading past them keeps the engine's box. */
const mostRows = 60, mostColumns = 400;

/** The middles of cells, asked as many at once as the engine answers in a drawing. */
async function middlesOf(control: EngineControl, cells: string[]): Promise<Middle[]> {
  const found: Middle[] = [];
  for (let from = 0; from < cells.length; from += perFrame) {
    found.push(...(await Promise.all(cells.slice(from, from + perFrame).map((cell) => control.request("ui.cell.click", { cell }) as Promise<Middle>))));
  }
  return found;
}

/** How large each row or column is from the first on, by their middles: each begins where the one before it ends. The first `frozen` stand from `start` on, and those after them are as far back as the sheet is scrolled. */
function sizesBetween(middles: number[], start: number, frozen: number, scrolled: number): number[] {
  let at = start;
  return middles.map((middle, n) => {
    if (n === frozen) at -= scrolled;
    const size = 2 * (middle - at);
    at += size;
    return size;
  });
}
/** Their two edges, the sheet scrolled as it is. */
function edgesOf(sizes: number[], start: number, frozen: number, scrolled: number): [number, number][] {
  let at = start;
  return sizes.map((size, n) => {
    if (n === frozen) at -= scrolled;
    return [at, (at += size)];
  });
}

/** A row and a column out of sight wherever the sheet is scrolled to: its last ones, or those near its beginning where it is scrolled far. A cell that is seen would be chosen by the question. */
const outOfSight = ([across, down]: [number, number]) => ({ row: down > 1e6 ? 1000 : 1048576, column: across > 1e5 ? "ALL" : "XFD" });

const spansOf = (sheet: FilteredSheet) => sheet.filtered.map(({ range }) => spanOf(range)).filter(({ rows, columns }) => rows[0] <= mostRows && columns[0] <= mostColumns);
const boxOn = (canvas: HTMLCanvasElement, { window, grid: [x, y, w, h] }: Seen) => {
  // The engine draws in points of its own, and says how far it is scrolled in the page's.
  const { left, top, width } = canvas.getBoundingClientRect(), scale = width / window[0];
  return { left, top, scale, grid: { left: left + x * scale, right: left + (x + w) * scale, top: top + y * scale, bottom: top + (y + h) * scale } };
};

/**
 * Asks how large the rows and columns to a sheet's arrows are, `scrolled` as it was last known to be. Not to be asked while a
 * cell is written in, which the engine then keeps open and gives no keys.
 */
export async function sizesAsked(control: EngineControl, canvas: HTMLCanvasElement, sheet: FilteredSheet, scrolled: [number, number]): Promise<{ sizes: Sizes; seen: Seen }> {
  const spans = spansOf(sheet), rows = Math.max(0, ...spans.map((span) => span.rows[0])), [frozenRows, frozenColumns] = sheet.freeze;
  const columns = Math.min(mostColumns, Math.max(frozenColumns + 1, ...spans.map((span) => span.columns[1])));
  const far = outOfSight(scrolled);
  const cells = [...Array.from({ length: columns }, (_, n) => `${letters(n + 1)}${far.row}`), ...Array.from({ length: rows }, (_, n) => `${far.column}${n + 1}`)];
  const [seen, middles] = await Promise.all([control.uiInspect() as Promise<unknown> as Promise<Seen>, spans.length ? middlesOf(control, cells) : []]);
  if (!spans.length) return { sizes: { across: [], down: [] }, seen };
  // By two columns that are scrolled together: the first not frozen, and the one out of sight, by which the rows are asked for.
  const { left, top, scale, grid } = boxOn(canvas, seen), fromRight = middles[columns].x < middles[Math.min(frozenColumns, columns - 1)].x;
  return { seen, sizes: {
    across: sizesBetween(middles.slice(0, columns).map(({ x }) => left + x * scale), fromRight ? grid.right : grid.left, frozenColumns, seen.scroll[0] * (fromRight ? -1 : 1)),
    down: sizesBetween(middles.slice(columns).map(({ y }) => top + y * scale), grid.top, frozenRows, seen.scroll[1]),
  } };
}

/** Works out where a sheet's arrows are, on the page, as the engine tells that it is seen. */
export function arrowsDrawn(canvas: HTMLCanvasElement, sheet: FilteredSheet, sizes: Sizes, seen: Seen): Drawn {
  const { scale, grid } = boxOn(canvas, seen), spans = spansOf(sheet), columns = sizes.across.length;
  if (!spans.length) return { arrows: [], cells: grid };
  const { freeze: [frozenRows, frozenColumns], zoom } = sheet;
  // A sheet that reads from the right has its columns from there on, and an arrow in the other corner of its heading.
  const fromRight = sizes.across.some((size) => size < 0), way = fromRight ? -1 : 1;
  const across = edgesOf(sizes.across, fromRight ? grid.right : grid.left, frozenColumns, seen.scroll[0] * way)
    .map(([from, to]): [number, number] => (fromRight ? [to, from] : [from, to]));
  const down = edgesOf(sizes.down, grid.top, frozenRows, seen.scroll[1]);
  const side = Math.min(18, Math.max(12, 12 * zoom)) * scale, inset = 1.5 * zoom * scale;
  // Under the frozen rows and columns nothing of the others is seen.
  const over = { rows: frozenRows ? (down[frozenRows - 1]?.[1] ?? grid.top) : grid.top, columns: frozenColumns ? across[frozenColumns - 1]?.[fromRight ? 0 : 1] : fromRight ? grid.right : grid.left };
  const arrows = sheet.filtered.flatMap((of): Arrow[] => {
    const span = spanOf(of.range), row = span.rows[0], [cellTop, cellBottom] = down[row - 1] ?? [0, 0];
    if (cellBottom - cellTop < 1) return [];
    return Array.from({ length: Math.min(span.columns[1], columns) - span.columns[0] + 1 }, (_, n) => span.columns[0] + n).flatMap((column): Arrow[] => {
      const [cellLeft, cellRight] = across[column - 1];
      const start = fromRight ? cellLeft + inset : cellRight - inset - side;
      const square = { left: start, right: start + side, top: cellBottom - inset - side, bottom: cellBottom - inset };
      const middle = { x: (square.left + square.right) / 2, y: (square.top + square.bottom) / 2 };
      const hidden = cellRight - cellLeft < 1 || !within(grid, middle.x, middle.y) || (row > frozenRows && middle.y < over.rows)
        || (column > frozenColumns && (fromRight ? middle.x > over.columns : middle.x < over.columns));
      return hidden ? [] : [{ sheet: sheet.name, of, column, left: cellLeft, right: cellRight, top: cellTop, bottom: cellBottom, square }];
    });
  });
  return { arrows, cells: grid };
}

export const within = (box: Box, x: number, y: number) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
/** The arrow there, null where there is none. */
export const arrowAt = ({ arrows }: Drawn, { clientX, clientY }: { clientX: number; clientY: number }): Arrow | null => arrows.find(({ square }) => within(square, clientX, clientY)) ?? null;
/** Whether a press is far over or under all of the headings: more than a few times as high as they are, which no one thing done makes them. */
export const farFrom = ({ arrows }: Drawn, { clientY }: { clientY: number }) => arrows.every(({ top, bottom }) => Math.max(top - clientY, clientY - bottom) > 3 * (bottom - top));
