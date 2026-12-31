// A column of a sheet's filter as the filter's box has it (FilterBox.tsx): the values its cells show, which of them the
// filter lets through or what it asks of them, and the colours the column is set in; and what the box does, made into the
// engine's commands. The engine answers no question of a filter's: what it asks of a column, and the rows hidden by it, are
// read in the file it would write.
import type { Control } from "../../engineCalls";
import { together } from "../../engineCalls";
import { entriesOf, partOf } from "../../zip";
import { sheetsOf } from "../sheetShows";
import { letters, spanOf } from "../sheetPlaces";
import { ofDay, shownColour, type Style } from "../sheetRules";
import { bookTheme } from "../sheetTheme";
import type { Arrow, Filtered } from "./arrows";
import { askedOf, type Asked, type Cell } from "./asked";

type Engine = Control["execute"];
/** A value of the column: its words as they show, "" for the cells with nothing in them, and the folded words one is told from another by. */
export type Value = { words: string; folded: string };
/** A colour some of the column's cells have, and the rows they are in. */
export type Coloured = { colour: string; rows: Set<number> };
export type Column = {
  /** The column's letters, its heading's words, and the rows under the heading as far as the sheet has anything. */
  name: string; heading: string; rows: [number, number];
  values: Value[];
  /** What the filter asks of the column now, and the values it lets through where it goes by them. */
  asked: Asked; ticked: Set<string> | null;
  /** Rows not seen, which stay where they are as the others are sorted. */
  hidden: Set<number>;
  cells: Cell[];
  fills: Coloured[]; inks: Coloured[];
  /** Its numbers are days, and which day the workbook counts them from. */
  days: boolean; from1904: boolean;
};
/** A filter's column whose heading has no arrow after all, by the file: a table's without its filter, say. */
export class NoArrow extends Error {}

export const folded = (words: string) => words.trim().toLowerCase();
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];
const yes = (value: string | undefined) => value === "1" || value === "true";
const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));

/** What the file would say of the sheet and of its table by now, and whether the workbook counts its days from 1904. */
async function written(engine: Engine, sheet: string, { range, table }: Filtered): Promise<{ sheet: string; filter: string; from1904: boolean }> {
  const { base64 = "" } = ((await engine("file.saveBytes", { format: "xlsx" })) ?? {}) as { base64?: string };
  const bytes = bytesOf(base64), entries = entriesOf(bytes) ?? [];
  const words = async (entry: (typeof entries)[number] | undefined) => (entry ? new TextDecoder().decode(await partOf(bytes, entry)) : "");
  const called = (path: string) => entries.find(({ name }) => name === path);
  const entry = (await sheetsOf(bytes)).find(({ name }) => name === sheet)?.entry;
  const [book, cells] = await Promise.all([words(called("xl/workbook.xml")), words(entry)]);
  let its = cells;
  if (table !== null) {
    // The sheet's own tables: told by where one is, as the engine may write it by another name.
    const beside = entry?.name.replace(/([^/]+)$/u, "_rels/$1.rels") ?? "";
    const tables = [...(await words(called(beside))).matchAll(/tables\/[^"/]+\.xml/gu)].map(([path]) => words(called(`xl/${path}`)));
    its = (await Promise.all(tables)).find((one) => attribute(/<table\b[^>]*>/u.exec(one)?.[0] ?? "", "ref") === range) ?? "";
  }
  const filter = attribute(/<table\b[^>]*>/u.exec(its)?.[0] ?? "", "headerRowCount") === "0" ? "" : (/<autoFilter\b(?:[^>]*\/>|[\s\S]*?<\/autoFilter>)/u.exec(its)?.[0] ?? "");
  return { sheet: cells, filter, from1904: yes(attribute(/<workbookPr\b[^>]*>/u.exec(book)?.[0] ?? "", "date1904")) };
}

const collator = new Intl.Collator(undefined, { sensitivity: "accent" });
/** As a sheet sorts: numbers, words, false and true, errors; what holds nothing comes last either way. */
const kindOf = (cell: Cell) => (cell === null || cell === "" ? 4 : typeof cell === "number" ? 0 : typeof cell === "string" ? 1 : typeof cell === "boolean" ? 2 : 3);
function compared(one: Cell, other: Cell): number {
  const [first, second] = [kindOf(one), kindOf(other)];
  if (first !== second) return first - second;
  return first === 1 ? collator.compare(one as string, other as string) : first === 0 || first === 2 ? Number(one) - Number(other) : 0;
}

/** The colours the column's cells have, by the looks the file says they have: one cell of each look is asked for its own. */
async function coloursOf(engine: Engine, sheet: string, xml: string, name: string, [from, to]: [number, number]): Promise<Pick<Column, "fills" | "inks">> {
  const looks = new Map<string, number[]>();
  for (const [tag, row] of xml.matchAll(new RegExp(`<c\\b[^>]*?\\sr="${name}(\\d+)"[^>]*>`, "gu"))) {
    const at = Number(row);
    if (at < from || at > to) continue;
    const look = attribute(tag, "s") ?? "0";
    const its = looks.get(look);
    if (its) its.push(at);
    else looks.set(look, [at]);
  }
  const { colours } = await bookTheme(engine);
  const told = (await together({ execute: engine }, [...looks.values()].slice(0, 200).map(([row]) => ["cell.get", { sheet, cell: `${name}${row}` }]))) as { style?: Style }[];
  const fills = new Map<string, number[]>(), inks = new Map<string, number[]>();
  [...looks.values()].slice(0, 200).forEach((rows, n) => {
    const style = told[n]?.style;
    const fill = style && style.fill.pattern !== "None" ? shownColour(style.fill.fg, colours) : null;
    if (fill) fills.set(fill, (fills.get(fill) ?? []).concat(rows));
    const ink = shownColour(style?.font.color, colours) ?? "000000";
    inks.set(ink, (inks.get(ink) ?? []).concat(rows));
  });
  // A colour every row has sorts nothing.
  const many = (found: Map<string, number[]>) => [...found].map(([colour, rows]): Coloured => ({ colour, rows: new Set(rows) })).filter(({ rows }) => rows.size < to - from + 1);
  return { fills: many(fills), inks: many(inks) };
}

/** Reads the column an arrow is of. */
export async function columnOf(engine: Engine, { sheet, of, column }: Arrow): Promise<Column> {
  const span = spanOf(of.range), name = letters(column);
  const { sheets = [] } = ((await engine("document.inspect")) ?? {}) as { sheets?: { name: string; usedRange?: string | null }[] };
  const used = sheets.find((one) => one.name === sheet)?.usedRange;
  const rows: [number, number] = [span.rows[0] + 1, Math.max(span.rows[0], Math.min(span.rows[1] - (of.totals ? 1 : 0), used ? spanOf(used).rows[1] : span.rows[1]))];
  const range = `${name}${span.rows[0]}:${name}${rows[1]}`;
  const [file, raw, shown] = await Promise.all([written(engine, sheet, of), engine("sheet.read", { sheet, range }), engine("sheet.read", { sheet, range, formatted: true })]);
  const [, ...cells] = (raw as { values: Cell[][] }).values.map(([cell]) => cell);
  const number = cells.findIndex((cell) => typeof cell === "number");
  const numbered = number < 0 ? null : ((await engine("cell.get", { sheet, cell: `${name}${rows[0] + number}` })) as { style?: { num_fmt?: string } } | null);
  const days = ofDay(numbered?.style?.num_fmt ?? "");
  const asked = askedOf(file.filter, column - span.columns[0], days, file.from1904);
  if (!asked) throw new NoArrow();
  const [heading, ...words] = (shown as { values: unknown[][] }).values.map(([cell]) => String(cell ?? ""));
  const values = new Map<string, Value & { cell: Cell }>();
  words.forEach((one, n) => {
    const key = folded(one);
    if (!values.has(key)) values.set(key, { words: key && one, folded: key, cell: key ? cells[n] : null });
  });
  const hidden = new Set<number>();
  for (const [tag] of file.sheet.matchAll(/<row\b[^>]*\shidden="(?:1|true)"[^>]*>/gu)) hidden.add(Number(attribute(tag, "r")));
  // Those with nothing in them first, then as a sheet sorts them.
  const nothing = values.get("");
  values.delete("");
  const sorted = [...values.values()].sort((one, other) => compared(one.cell, other.cell));
  const all = [...(nothing ? [nothing] : []), ...sorted], { passes } = asked;
  return {
    name, heading, rows, values: all.map(({ words: said, folded: key }) => ({ words: said, folded: key })), asked, hidden, cells, days, from1904: file.from1904,
    ticked: passes && new Set(all.filter(({ folded: key, cell }) => passes(key, cell)).map(({ folded: key }) => key)),
    ...(await coloursOf(engine, sheet, file.sheet, name, rows)),
  };
}

/** The order of the rows sorted by `compare`, by their number from 1, those not seen where they are: a filter goes on hiding the rows it hid. */
function orderOf({ rows: [from, to], hidden }: Column, compare: (one: number, other: number) => number): number[] {
  const all = Array.from({ length: to - from + 1 }, (_, n) => n), seen = all.filter((n) => !hidden.has(from + n));
  const sorted = [...seen].sort((one, other) => compare(one, other) || one - other);
  const next = sorted.values();
  return all.map((n) => (hidden.has(from + n) ? n : next.next().value!) + 1);
}
/** What sorts the filter's rows, its heading left alone, by the column's values or with the cells of a colour first. */
export function sorting(of: Filtered, column: Column, by: "asc" | "desc" | Coloured): [string, object] {
  const { columns } = spanOf(of.range), { rows: [from, to], hidden, cells, name } = column;
  const range = `${letters(columns[0])}${from}:${letters(columns[1])}${to}`;
  if (typeof by === "object") return ["data.sort", { range, header: false, order: orderOf(column, (one, other) => Number(by.rows.has(from + other)) - Number(by.rows.has(from + one))) }];
  if (![...hidden].some((row) => row >= from && row <= to)) return ["data.sort", { range, header: false, keys: [{ column: name, order: by }] }];
  const nothing = (n: number) => kindOf(cells[n] ?? null) === 4;
  return ["data.sort", { range, header: false, order: orderOf(column, (one, other) => (nothing(one) || nothing(other) ? Number(nothing(one)) - Number(nothing(other))
    : compared(cells[one], cells[other]) * (by === "desc" ? -1 : 1))) }];
}
