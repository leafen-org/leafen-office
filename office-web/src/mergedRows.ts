// A sheet's row is as tall as the largest letters in it, but for those of a cell merged with others: the engine passes
// over them, as Excel does, and a table's title, which is nearly always merged over it, was cut as its letters grew. So
// what changes how tall letters are is followed here by the heights of the rows of cells merged along one row; a cell
// merged down several is left. The engine has no height but its own and one given by hand, which it never changes
// again: ours ends in three hundredths of a point, by which it is known the next time, in a file opened again too. One
// a person gave is left alone.
import type { Control } from "./engineCalls";
import { sheetWritten } from "./menus/sheetFile";
import { spanOf } from "./menus/sheetPlaces";

/** What makes letters taller or shorter, breaks them into lines, or merges the cells they are in or parts them. */
const parting = "home.unmergeCells";
const sizes = new Set(["home.fontSize", "home.increaseFontSize", "home.decreaseFontSize"]);
const changing = new Set([
  ...sizes, "home.wrapText", "home.cellStyle", "edit.clearFormats", "home.mergeCells", "home.mergeCenter", "home.mergeAcross", parting,
]);
/** The most rows fitted at once: each has its cells read. */
const most = 60;
const mark = 3;
/** The tallest a row can be, in points. */
const tallest = 409;

type Book = { activeSheet: number; selection: string; sheets: { name: string; protected?: boolean; merges?: string[] }[] };
type Cell = { input?: string | null; style?: { font: { size: number; name: string; bold: boolean; italic: boolean }; align: { wrap: boolean; shrink: boolean; rotation: number } } } | null;
type Row = { height: number | null; byHand: boolean; hidden: boolean };

const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];
/** The rows of a sheet's part by their numbers: one that isn't there has the sheet's own height. */
function rowsOf(written: string, wanted: Set<number>): { rows: Map<number, Row>; usual: number } {
  const rows = new Map<number, Row>();
  for (const [tag] of written.matchAll(/<(?:\w+:)?row\s[^>]*>/gu)) {
    const at = Number(attribute(tag, "r"));
    const height = attribute(tag, "ht");
    if (wanted.has(at)) rows.set(at, { height: height ? Number(height) : null, byHand: /\scustomHeight="(?:1|true)"/u.test(tag), hidden: /\shidden="(?:1|true)"/u.test(tag) });
  }
  return { rows, usual: Number(attribute(/<(?:\w+:)?sheetFormatPr\s[^>]*>/u.exec(written)?.[0] ?? "", "defaultRowHeight")) || 15 };
}
const isOurs = (row: Row | undefined) => Boolean(row?.byHand && row.height && Math.round(row.height * 100) % 100 === mark);

/** How wide the columns from one to another are, in pixels. */
function widthOf(written: string, [from, to]: [number, number]): number {
  const usual = Number(attribute(/<(?:\w+:)?sheetFormatPr\s[^>]*>/u.exec(written)?.[0] ?? "", "defaultColWidth")) || 9.140625;
  const columns = [...written.matchAll(/<(?:\w+:)?col\s[^>]*>/gu)].map(([tag]) => ({
    from: Number(attribute(tag, "min")), to: Number(attribute(tag, "max")), width: /\shidden="(?:1|true)"/u.test(tag) ? 0 : Number(attribute(tag, "width") ?? usual) }));
  let sum = 0;
  for (let column = from; column <= to; column += 1) sum += Math.round((columns.find((one) => one.from <= column && column <= one.to)?.width ?? usual) * 7);
  return sum;
}

/** How many lines words take in a width, broken after a space, and between Chinese characters and kana. */
function linesOf(words: string, width: number, measure: (words: string) => number): number {
  return words.split("\n").reduce((lines, line) => {
    let now = "";
    let count = 1;
    for (const piece of line.match(/[\u3040-\u30ff\u3400-\u9fff]|[^\s\u3040-\u30ff\u3400-\u9fff]+\s*|\s+/gu) ?? []) {
      if (measure(`${now}${piece}`.trimEnd()) <= width) {
        now += piece;
        continue;
      }
      // A word longer than the line is broken where that is full.
      if (now) count += 1;
      now = piece;
      while (measure(now.trimEnd()) > width && now.length > 1) {
        let end = now.length - 1;
        while (end > 1 && measure(now.slice(0, end)) > width) end -= 1;
        now = now.slice(end);
        count += 1;
      }
    }
    return lines + count;
  }, 0);
}

/** How tall a row is to be for a merged cell, in points, by the engine's own reckoning for one that isn't. */
function heightFor(cell: Cell, width: number): number {
  const { font, align } = cell?.style ?? {};
  if (!font || !align || align.rotation) return 0;
  if (!align.wrap || align.shrink) return (font.size * 15) / 11;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return 0;
  context.font = `${font.italic ? "italic " : ""}${font.bold ? "bold " : ""}${(font.size * 4) / 3}px "${font.name}", sans-serif`;
  const lines = linesOf(cell?.input ?? "", width - 6, (words) => context.measureText(words).width);
  return Math.ceil(lines * ((font.size * 4) / 3) * 1.22 + 5) * 0.75;
}

/** Cells whose letters were changed, and by what. */
type Changed = { cells: string; by: string };
/** A row as tall as it is without what is merged along it, and whether it has a height of ours now. */
type Free = { height: number; ours: boolean };
/** What was found of a sheet's rows, null for one left alone, once so many steps were done in its workbook. */
type Found = { sheet: string; steps: number; written: string; rows: Map<number, Free | null> };

const stepsOf = async (control: Control): Promise<number> => ((await control.execute("history.list", {})) as { undo?: string[] }).undo?.length ?? 0;

/** Reads a sheet's rows: a height of ours is taken back first, as what is under it isn't told. */
async function find(control: Control, sheet: string, wanted: Set<number>): Promise<Omit<Found, "steps">> {
  const { written } = await sheetWritten(control.execute, sheet);
  const { rows: before, usual } = rowsOf(written, wanted);
  const free = [...wanted].filter((row) => !before.get(row)?.hidden && (!before.get(row)?.byHand || isOurs(before.get(row))));
  const ours = free.filter((row) => isOurs(before.get(row)));
  const now = !ours.length ? before
    : rowsOf((await Promise.all([control.execute("home.autofitRowHeight", { rows: ours.map((row) => `${row}:${row}`).join(",") }), sheetWritten(control.execute, sheet)]))[1].written, wanted).rows;
  return { sheet, written, rows: new Map([...wanted].map((row) => [row, free.includes(row) ? { height: now.get(row)?.height ?? usual, ours: false } : null])) };
}

/** Fits the rows of the cells changed, and answers what is known of them then; `last` is what was, where it was. */
async function fit(control: Control, book: Book, { cells, by }: Changed, last: Found | null): Promise<Found | null> {
  const sheet = book.sheets[book.activeSheet];
  const chosen = cells.split(",").map(spanOf);
  // Parted, they have no height of ours any more.
  const parted = by !== parting ? [] : chosen.flatMap(({ rows: [from, to] }) => (to - from < most ? Array.from({ length: to - from + 1 }, (_, n) => from + n) : []));
  if (!sheet || sheet.protected || !(sheet.merges?.length || parted.length)) return null;
  const along = (sheet.merges ?? []).map((name) => ({ name, span: spanOf(name) })).filter(({ span: { rows, columns } }) => rows[0] === rows[1] && columns[0] < columns[1]);
  const meets = ({ span: { rows, columns } }: (typeof along)[number]) =>
    chosen.some((one) => one.rows[0] <= rows[0] && rows[0] <= one.rows[1] && one.columns[0] <= columns[1] && columns[0] <= one.columns[1]);
  const wanted = new Set([...along.filter(meets).map(({ span }) => span.rows[0]), ...parted].slice(0, most));
  if (!wanted.size) return null;
  // A size given to nothing but what is merged, right after its rows were read, leaves them as they were found: a
  // workbook of many cells takes long to read, and a size is pressed again and again.
  const merged = chosen.every((one) => along.some(({ span: { rows, columns } }) => one.rows[0] === rows[0] && one.rows[1] === rows[1] && columns[0] <= one.columns[0] && one.columns[1] <= columns[1]));
  const still = last?.sheet === sheet.name && merged && sizes.has(by) && [...wanted].every((row) => last.rows.has(row)) && (await stepsOf(control)) === last.steps + 1;
  const { written, rows } = still ? last : await find(control, sheet.name, wanted);
  // Every one merged along those rows, chosen or not: the row is as tall as the largest.
  const all = along.filter(({ span }) => wanted.has(span.rows[0]));
  const read = await Promise.all(all.map(({ name }) => control.execute("cell.get", { cell: name.split(":")[0] }) as Promise<Cell>));
  await Promise.all([...wanted].map((row) => {
    const free = rows.get(row);
    if (!free) return undefined;
    const needs = Math.min(tallest - 1, Math.max(...all.flatMap(({ span }, at) => (span.rows[0] === row ? [heightFor(read[at], widthOf(written, span.columns))] : []))));
    const had = free.ours;
    free.ours = needs > free.height + 0.5;
    if (free.ours) return control.execute("home.rowHeight", { rows: `${row}:${row}`, points: Math.ceil(needs) + mark / 100 });
    return had ? control.execute("home.autofitRowHeight", { rows: `${row}:${row}` }) : undefined;
  }));
  return { sheet: sheet.name, written, rows, steps: await stepsOf(control) };
}

export type MergedRows = {
  /** The engine whose rows are as tall as what is merged along them; `thing` what is done with a command is one undo with. */
  over: (control: Control, thing: () => Control) => Control;
  /** Whether rows are being fitted now, and once none are: what is undone then is a size with its rows. */
  fits: () => boolean;
  fitted: () => Promise<unknown>;
};

/**
 * A workbook's rows, one for all that is done on its page. What is asked while they are fitted waits till they are:
 * pressed again and again, each size has its rows with it, and is undone with them.
 */
export function mergedRows(): MergedRows {
  let fitting: Promise<unknown> | null = null;
  let last: Found | null = null;
  const over: MergedRows["over"] = (control, thing) => {
    const execute: Control["execute"] = (command, parameters) => {
      if (fitting) return fitting.then(() => execute(command, parameters));
      const { sheet, range } = (parameters ?? {}) as { sheet?: unknown; range?: string };
      if (!changing.has(command) || sheet !== undefined) return control.execute(command, parameters);
      const of = thing();
      const inspect = () => of.execute("document.inspect", {}).catch(() => null) as Promise<Book | null>;
      const before = inspect();
      const answer = of.execute(command, parameters);
      const fits = answer.then(async () => {
        const [had, found] = [last, await Promise.all([before, inspect()])];
        last = null;
        const cells = range ?? found[0]?.selection;
        if (cells && found[1]) last = await fit(of, found[1], { cells, by: command }, had);
      }).catch(() => undefined).finally(() => (fitting = null));
      fitting = fits;
      return fits.then(() => answer);
    };
    return { execute };
  };
  return {
    over, fits: () => fitting !== null,
    // What was found is of no use once something was undone.
    fitted: async () => {
      while (fitting) await fitting;
      last = null;
    },
  };
}
