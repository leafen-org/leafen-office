// What a sheet's data validation asks of text: that it has some words in it, hasn't, or is them, that it is an email
// address or a web address. An Excel file has no such kind of rule, so each is kept as a formula of the first cell the
// rule is over, which every program that opens the file holds the cells to, and is known again by how it is written.
import { letters } from "./sheetPlaces";
import { rangeOf } from "./sheetCells";

export const textKinds = ["containsText", "notContainsText", "textIs", "email", "webAddress"] as const;
export type TextKind = (typeof textKinds)[number];
/** Whether a rule of a kind asks for words. */
export const hasWords = (kind: string) => kind === "containsText" || kind === "notContainsText" || kind === "textIs";
export const isTextKind = (kind: string): kind is TextKind => (textKinds as readonly string[]).includes(kind);

const quoted = (words: string) => `"${words.replaceAll('"', '""')}"`;
/** Words as SEARCH looks for them: ?, * and ~ are themselves there after a ~. */
const sought = (words: string) => quoted(words.replace(/[~*?]/gu, "~$&"));
/** What was sought, by how SEARCH was told it; null where a ? or a * stands for others. */
const found = (told: string): string | null => (/^(?:[^~*?]|~[~*?])*$/u.test(told) ? told.replace(/~([~*?])/gu, "$1") : null);

/** The areas of a range, and the first cell of the first of them. */
export const areasOf = (range: string): string[] => range.split(",").map((one) => one.trim()).filter(Boolean);
const firstOf = (range: string) => {
  const [column, row] = rangeOf(range.replace(/^.*!/su, "")).from;
  return `${letters(column)}${row}`;
};

const formulas: Record<TextKind, (cell: string, words: string) => string> = {
  containsText: (cell, words) => `ISNUMBER(SEARCH(${sought(words)},${cell}))`,
  notContainsText: (cell, words) => `ISERROR(SEARCH(${sought(words)},${cell}))`,
  textIs: (cell, words) => `EXACT(${cell},${quoted(words)})`,
  // One @ with something before it, a dot with two letters after it, and no space.
  email: (cell) => `AND(ISNUMBER(SEARCH("?@?*.??",${cell})),ISERROR(FIND(" ",${cell})),LEN(${cell})-LEN(SUBSTITUTE(${cell},"@",""))=1)`,
  // A name with a dot in it, with or without https:// before it; one with an @ has that, or is an email address.
  webAddress: (cell) => `AND(ISTEXT(${cell}),ISNUMBER(SEARCH("?.??",${cell})),ISERROR(FIND(" ",${cell})),OR(ISNUMBER(FIND("://",${cell})),ISERROR(FIND("@",${cell}))))`,
};

/** The formula that asks it of an area, by its first cell. */
export const textFormula = (kind: TextKind, words: string, area: string): string => formulas[kind](firstOf(area), words.trim());

const text = '"(?:[^"]|"")*"';
/** A formula with nothing in it that says nothing: spaces, small letters, and a cell or words in brackets of their own, which others write. */
function bare(formula: string): string {
  const tight = formula.replace(/^=/u, "").split(new RegExp(`(${text})`, "gu")).map((part, at) => (at % 2 ? part : part.replace(/\s+/gu, "").toUpperCase())).join("");
  return tight.replace(new RegExp(`(?<![A-Z\\d."])\\((\\$?[A-Z]{1,3}\\$?\\d+|${text})\\)|${text}`, "gu"), (all: string, inner?: string) => inner ?? all);
}
const written: [TextKind, RegExp][] = ([
  ["containsText", `ISNUMBER\\(SEARCH\\((${text}),@\\)\\)`], ["containsText", `NOT\\(ISERROR\\(SEARCH\\((${text}),@\\)\\)\\)`],
  ["notContainsText", `ISERROR\\(SEARCH\\((${text}),@\\)\\)`], ["notContainsText", `NOT\\(ISNUMBER\\(SEARCH\\((${text}),@\\)\\)\\)`],
  ["textIs", `EXACT\\(@,(${text})\\)`], ["textIs", `EXACT\\((${text}),@\\)`],
] as const).map(([kind, form]) => [kind, new RegExp(`^${form}$`, "u")]);

/** What of text a formula asks of the cells of a range, each of itself; null where it asks something else. */
export function textAsked(formula: string, range: string): { kind: TextKind; words: string } | null {
  const areas = areasOf(range).map(rangeOf), [first] = areas;
  if (!first) return null;
  // Of several areas programs count from the first of them, or from their corner: it is known where that is one cell.
  const least = (at: 0 | 1) => Math.min(...areas.map(({ from }) => from[at]));
  if (areas.length > 1 && (first.from[0] !== least(0) || first.from[1] !== least(1))) return null;
  const cell = firstOf(range), [, column, row] = /^([A-Z]+)(\d+)$/u.exec(cell) ?? [];
  // A place that is fixed is each cell's own only along one column, or one row.
  const own = (at: 0 | 1) => areas.every(({ from, to }) => from[at] === first.from[at] && to[at] === first.from[at]);
  const itself = new RegExp(`^${own(0) ? "\\$?" : ""}${column}${own(1) ? "\\$?" : ""}${row}$`, "u");
  const asked = bare(formula).replace(new RegExp(`${text}|\\$?[A-Z]{1,3}\\$?\\d+`, "gu"), (one) => (itself.test(one) ? "@" : one));
  for (const [kind, form] of written) {
    const told = form.exec(asked)?.[1]?.slice(1, -1).replaceAll('""', '"');
    const words = told === undefined ? null : kind === "textIs" ? told : found(told);
    if (words && words === words.trim() && !/[\r\n]/u.test(words)) return { kind, words };
  }
  const plain = (["email", "webAddress"] as const).find((kind) => formulas[kind]("@", "") === asked);
  return plain ? { kind: plain, words: "" } : null;
}
