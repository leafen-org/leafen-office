// The Fill and Border tools of a presentation where a table is chosen, or cells of it: the engine has commands of its own
// for those, and its commands for a shape's fill and line do nothing to a table. Its command for the lines writes a line
// whole — given a colour alone, the line is a point wide and solid again —, so what isn't changed of each is read first
// and given with what is.
import { together, type Call } from "../engineCalls";
import { colourGiven, colourShown, type Colour } from "./slideColours";
import { quietly, type Do, type Doing } from "./types";

type Place = [row: number, column: number];
type Paint = { kind: string; color?: Colour | null } | null;
/** A line as the file has it: null for none of the cell's own, a paint of the kind "none" for one taken away. */
type Stroke = { fill?: Paint; width?: number | null; dash?: { name?: string } | null } | null;
type Cell = { fill: Paint; borders: Stroke[]; gridSpan?: number; rowSpan?: number; hMerge?: boolean; vMerge?: boolean };
type Kind = { type?: string; style?: string | null; rows: { cells: Cell[] }[]; firstRow?: boolean; lastRow?: boolean; firstCol?: boolean; lastCol?: boolean; bandRow?: boolean };
type Ref = [number, Colour] | null;
export type Shape = { id: number; fill?: Paint; line?: Stroke; style?: { fillRef?: Ref; lineRef?: Ref } | null; kind?: Kind };
/** What is chosen on the slide: its objects, cells of a table, or the caret in one. */
export type Picked = { shapes?: number[]; cells?: [id: number, from: Place, to: Place] | null; text?: { cell?: Place | null; shape?: number; notes?: boolean } | null };
type Table = { id: number; kind: Kind; from: Place; to: Place };

const isTable = (shape: Shape | undefined): shape is Shape & { kind: Kind } => shape?.kind?.type === "table";
const cellAt = ({ rows }: Kind, row: number, column: number): Cell | undefined => rows[row]?.cells[column];

/** The cells of a table a colour is for: those chosen, else the one the caret is in, else all; joined cells whole. */
function cellsOf({ id, kind }: Shape & { kind: Kind }, { cells, text }: Picked): Table {
  const last: Place = [kind.rows.length - 1, (kind.rows[0]?.cells.length ?? 1) - 1];
  const [from, to]: [Place, Place] = cells?.[0] === id ? [cells[1], cells[2]] : text?.cell && text.shape === id ? [text.cell, text.cell] : [[0, 0], last];
  const [top, bottom] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])], [left, right] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
  const { rowSpan = 1, gridSpan = 1 } = cellAt(kind, bottom, right) ?? {};
  return { id, kind, from: [top, left], to: [Math.min(last[0], bottom + rowSpan - 1), Math.min(last[1], right + gridSpan - 1)] };
}
const within = ({ from, to }: Pick<Table, "from" | "to">): Place[] =>
  Array.from({ length: to[0] - from[0] + 1 }, (_, row) => Array.from({ length: to[1] - from[1] + 1 }, (_, column): Place => [from[0] + row, from[1] + column])).flat();

/** A line drawn: in one of the file's colours, or the one picked. */
type Look = { color: Colour | string; width: number; dash: string };
const slot = (name: string): Colour => ({ base: { kind: "scheme", slot: name } });
const plain: Look = { color: slot("tx1"), width: 1, dash: "solid" };
/** The line a table's style gives where a cell has none of its own: the light one between a coloured table's cells, else the text's; none in a table without a style. */
const styled = ({ style }: Kind): Look | null => (!style || style === "none" ? null : style.startsWith("medium2") ? { ...plain, color: slot("lt1") } : plain);
const [atLeft, atRight, atTop, atBottom] = [0, 1, 2, 3];
/** One line of a table, a cell long: across, over the cell there, or down, before it. */
type Side = { across: boolean; row: number; column: number };
/** The cell a place is in, the first of those joined into it. */
function ownerAt(kind: Kind, row: number, column: number): Cell | undefined {
  while (column > 0 && cellAt(kind, row, column)?.hMerge) column -= 1;
  while (row > 0 && cellAt(kind, row, column)?.vMerge) row -= 1;
  return cellAt(kind, row, column);
}
/** How it is drawn, by the cell before it or the one after; null for no line, and "joined" inside cells made one. */
function lineAt(kind: Kind, { across, row, column }: Side): Look | null | "joined" {
  const next = cellAt(kind, row, column), back: Place = across ? [row - 1, column] : [row, column - 1], before = cellAt(kind, ...back);
  if (before && (across ? next?.vMerge : next?.hMerge)) return "joined";
  const [far, near] = across ? [atBottom, atTop] : [atRight, atLeft];
  const own = before?.borders[far] ?? ownerAt(kind, ...back)?.borders[far] ?? next?.borders[near];
  if (own?.fill?.kind === "none") return null;
  const { color, width, dash } = own?.fill ? plain : styled(kind) ?? { ...plain, width: 0 };
  const drawn = { color: own?.fill?.color ?? color, width: own?.width ?? width, dash: own?.dash?.name ?? dash };
  return drawn.width ? drawn : null;
}

/** What a line is made: another colour, width or dashes, or none. */
export type Lined = { color?: string; width?: number; dash?: string; none?: true };
/** The commands that make the lines round and between a table's cells so. */
function lining({ id, kind, from, to }: Table, look: Lined): Call[] {
  const cells = within({ from, to });
  if (look.none) return [["table.borders", { id, which: "none", cells }]];
  const sides = [
    ...within({ from, to: [to[0] + 1, to[1]] }).map(([row, column]): Side => ({ across: true, row, column })),
    // Down each column's left, one after another, so that those of a column follow one another.
    ...within({ from: [from[1], from[0]], to: [to[1] + 1, to[0]] }).map(([column, row]): Side => ({ across: false, row, column })),
  ].map((side) => ({ side, was: lineAt(kind, side) }));
  // A line taken away stays so with another width or dashes, unless none is there at all; a colour draws each.
  const away = !look.color && sides.some(({ was }) => was && was !== "joined");
  const next = sides.filter(({ was }) => was !== "joined").map(({ side, was }) => ({ side, made: was || !away ? { ...plain, ...(was as Look | null), ...look } : null }));
  // How most of them are is given to all at once, and the others after it; where one stays away, each is given its own.
  const counted = new Map<string, number>();
  for (const { made } of next) counted.set(JSON.stringify(made), (counted.get(JSON.stringify(made)) ?? 0) + 1);
  const most = counted.has("null") ? null : [...counted].reduce((one, other) => (other[1] > one[1] ? other : one))[0];
  const borders = (which: string, { color, ...made }: Look, of: Place[]): Call =>
    ["table.borders", { id, which, ...made, color: typeof color === "string" ? color : colourGiven(color), cells: of }];
  // Those that follow one another in a line go together.
  const runs: { side: Side; made: Look; key: string; length: number }[] = [];
  for (const { side, made } of next) {
    const key = JSON.stringify(made), last = runs.at(-1);
    if (!made || key === most) continue;
    const goesOn = last?.key === key && last.side.across === side.across
      && (side.across ? last.side.row === side.row && last.side.column + last.length === side.column : last.side.column === side.column && last.side.row + last.length === side.row);
    if (goesOn) last.length += 1;
    else runs.push({ side, made, key, length: 1 });
  }
  return [...(most ? [borders("all", JSON.parse(most) as Look, cells)] : []), ...runs.map(({ side: { across, row, column }, made, length }) => {
    const along = (first: Place) => Array.from({ length }, (_, at): Place => (across ? [first[0], first[1] + at] : [first[0] + at, first[1]]));
    // The lines after the last row and column chosen are those cells' other side.
    if (across) return row > to[0] ? borders("bottom", made, along([row - 1, column])) : borders("top", made, along([row, column]));
    return column > to[1] ? borders("right", made, along([row, column - 1])) : borders("left", made, along([row, column]));
  })];
}

/** The tables chosen on the slide, each with its cells a colour is for, and the other objects chosen; null with no table among them. */
async function chosenTables(doing: Doing): Promise<{ tables: Table[]; others: number[] } | null> {
  const engine = { execute: quietly(doing) };
  const { selection } = ((await engine.execute("document.inspect")) ?? {}) as { selection?: Picked };
  const ids = selection?.shapes?.length ? selection.shapes : selection?.text?.shape === undefined ? [] : [selection.text.shape];
  const shapes = ((await together(engine, ids.map((id): Call => ["shape.inspect", { id }]))) as ({ shape?: Shape } | null)[]).map((told) => told?.shape);
  const tables = shapes.filter(isTable).map((shape) => cellsOf(shape, selection!));
  return tables.length ? { tables, others: ids.filter((id) => !tables.some((table) => table.id === id)) } : null;
}
const forEach = (command: string, look: object, calls: (table: Table) => Call[]): Do => async (doing) => {
  const chosen = await chosenTables(doing);
  if (!chosen) return doing.run(command, look);
  const { tables, others } = chosen;
  return together({ execute: doing.run }, [...tables.flatMap(calls), ...(others.length ? [[command, { ...look, ids: others }] as Call] : [])]);
};

/** Fills what is chosen: a shape, or the cells of a table; null for no fill. */
export const filled = (color: string | null): Do => {
  const look = color ? { color } : { none: true };
  return forEach("shape.fill", look, ({ id, from, to }) => [["table.cellFill", { id, ...look, cells: within({ from, to }) }]]);
};
/** Draws the lines of what is chosen: a shape's outline, or those round and between a table's cells. */
export const lined = (look: Lined): Do => forEach("shape.line", look, (table) => lining(table, look));

/** The fill a table's style gives a cell: its first row and the like in the style's colour, the rest in two lighter ones. */
function styleFill({ style, rows, ...on }: Kind, [row, column]: Place): Colour | null {
  const accent = /^medium2-(accent[1-6]|tx1)$/u.exec(style ?? "")?.[1];
  if (!accent) return null;
  const { base } = slot(accent);
  const heads = (on.firstRow && row === 0) || (on.lastRow && row === rows.length - 1) || (on.firstCol && column === 0) || (on.lastCol && column === rows[0].cells.length - 1);
  const band = on.bandRow && (row - (on.firstRow ? 1 : 0)) % 2 === 0;
  return heads ? { base } : { base, mods: [{ op: "tint", val: band ? 40_000 : 20_000 }] };
}
/** What the tools say of what is chosen: its fill and its line, those of the first cell where they are a table's. */
export function looksOf(shape: Shape | undefined, picked: Picked): { fill: string | null; line: string | null; merged?: boolean } {
  if (!shape) return { fill: null, line: null };
  if (!isTable(shape)) {
    const own = (paint: Paint | undefined, ref: Ref | undefined) => (paint ? (paint.kind === "solid" ? colourShown(paint.color) : null) : ref?.[0] ? colourShown(ref[1]) : null);
    return { fill: own(shape.fill, shape.style?.fillRef), line: own(shape.line?.fill, shape.style?.lineRef) };
  }
  const { from: [row, column] } = cellsOf(shape, picked), cell = cellAt(shape.kind, row, column);
  const paint = cell?.fill, fill = paint ? (paint.kind === "solid" ? paint.color : null) : styleFill(shape.kind, [row, column]);
  const sides: Side[] = [{ across: true, row, column }, { across: false, row, column }, { across: true, row: row + 1, column }, { across: false, row, column: column + 1 }];
  const line = sides.map((side) => lineAt(shape.kind, side)).find((one) => one && one !== "joined") as Look | undefined;
  return { fill: colourShown(fill), line: colourShown(line?.color as Colour | undefined), merged: (cell?.gridSpan ?? 1) > 1 || (cell?.rowSpan ?? 1) > 1 };
}
