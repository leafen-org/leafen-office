// Rows and columns put into a sheet: every line that puts some in does it here. The engine puts them in bare, and a
// total goes on ending where it did: a row put under the last of a list had none of the list's looks, and what was
// written in it was left out of the total below, without a word. So the new ones take the formats of the one chosen
// beside them, a formula right after them that took all up to its own row (totalsReach.ts) takes them too, and so does
// what else stands on the list, a chart of it before all (listReach.ts). No other formula is changed, and none for a
// value it hasn't yet: what is put in is empty.
import { keysWait } from "../held";
import { t } from "../i18n";
import type { Call } from "../engineCalls";
import { chartsLonger, checksLonger, rulesLonger, type ListBook, type Way } from "./listReach";
import { letters, spanAt, spanOf } from "./sheetPlaces";
import type { Rule } from "./sheetRules";
import { reaching } from "./totalsReach";
import { quietly, type Do, type Doing, type Here, type Line, type OwnKeys } from "./types";

type Book = ListBook & { sheets: { usedRange?: string | null }[] };

/** Puts as many rows or columns in as are chosen, before them or after: those of `chosen`, by their numbers, or of the cells chosen when it is pressed. What is typed at once goes into the new ones. */
export const putIn = (way: Way, after: boolean, chosen?: [number, number]): Do => (doing) => keysWait(put(doing, way, after, chosen));
async function put(doing: Doing, way: Way, after: boolean, chosen?: [number, number]): Promise<void> {
  const book = (await doing.run("document.inspect")) as Book | undefined;
  const rows = way === "rows";
  const [from, to] = chosen ?? spanOf(book?.selection ?? doing.here?.().view.selection)[way];
  const count = to - from + 1;
  // The first of the new ones, and what comes right after the last of them.
  const at = after ? to + 1 : from;
  const next = at + count;
  const named = (first: number, last: number) => (rows ? `${first}:${last}` : `${letters(first)}:${letters(last)}`);
  const made = await (rows ? doing.run("home.insertRows", { rows: named(at, next - 1) }) : doing.run("home.insertColumns", { cols: named(at, next - 1) }));
  // Undefined where it was refused, which has been told.
  if (made === undefined || !book) return;
  const sheet = book.sheets[book.activeSheet];
  const { usedRange, protected: locked } = sheet ?? {};
  // A protected sheet that takes them takes nothing written over a locked cell.
  if (locked) return;
  const used = spanOf(usedRange);
  const line = rows ? `A${next}:${letters(used.columns[1])}${next}` : `${letters(next)}1:${letters(next)}${used.rows[1]}`;
  // What stands on the lines before them is made longer without a word where the engine wouldn't.
  const quiet = quietly(doing);
  const send = (calls: Call[]) => Promise.all(calls.map(([command, params]) => quiet(command, params).catch(() => undefined)));
  const charts = chartsLonger(book, way, at - 1, count);
  // The looks are those of the line chosen, and so are the rules for them: those over the lines before, put in after those.
  const [ruled, checked] = [after && Boolean(sheet.conditionalFormats), after && Boolean(sheet.validations)];
  // Asked first, what a protected sheet takes is known to all that is sent with it, which goes together: a chart of
  // another sheet is made longer there and back within a frame.
  const [told, , , read, checks] = await Promise.all([
    ruled || charts.length ? quiet("home.manageRules", {}).catch(() => undefined) : undefined,
    after
      ? doing.run("edit.autoFill", { source: named(to, to), target: named(to, next - 1), mode: "formats" })
      : doing.run("edit.autoFill", { source: named(next, next), target: named(at, next), mode: "formats" }),
    doing.run("selection.set", { range: book.selection, active: book.activeCell }),
    doing.run("sheet.read", { range: line, formulas: true }),
    checked ? checksLonger(quiet, sheet.name, way, at - 1, count).catch(() => []) : [],
    send(charts),
  ]);
  const found = ((read as { values?: unknown[][] } | null | undefined)?.values ?? []).flat();
  // Written together, those next to each other as one piece: a wide list has a total beside each of its rows.
  const areas: { range: string; values: string[][] }[] = [];
  let ended = -2;
  found.forEach((held, n) => {
    const formula = typeof held === "string" && held.startsWith("=") ? reaching(held, way, at - 1, count) : held;
    if (formula === held) return;
    if (ended !== n - 1) areas.push({ range: rows ? `${letters(n + 1)}${next}` : `${letters(next)}${n + 1}`, values: rows ? [[]] : [] });
    const { values } = areas[areas.length - 1];
    if (rows) values[0].push(formula as string);
    else values.push([formula as string]);
    ended = n;
  });
  const rules = ruled ? rulesLonger((told as { rules?: Rule[] } | undefined)?.rules ?? [], book.themeColors ?? [], way, at - 1, count) : [];
  await Promise.all([areas.length && doing.run("range.setValues", { areas }), send([...rules, ...checks])]);
}

const counted = (one: Parameters<typeof t>[0], many: Parameters<typeof t>[0], way: Way) => (here: Here) => {
  const [from, to] = spanAt(here)[way];
  const n = to - from + 1;
  return n === 1 ? t(one) : t(many, { n, count: n });
};
/** Insert › Rows and Columns, counted. */
export const rowLines: Line[] = [
  { label: "insert.rowAbove", do: putIn("rows", false), textAt: counted("insert.rowAbove", "context.rowsAbove", "rows") },
  { label: "insert.rowBelow", do: putIn("rows", true), textAt: counted("insert.rowBelow", "context.rowsBelow", "rows") },
];
export const columnLines: Line[] = [
  { label: "insert.columnLeft", do: putIn("columns", false), textAt: counted("insert.columnLeft", "context.columnsLeft", "columns") },
  { label: "insert.columnRight", do: putIn("columns", true), textAt: counted("insert.columnRight", "context.columnsRight", "columns") },
];
/** Which way the cells there are go for those put in, or whole rows or columns of them. */
export const insertCells: Do = (doing) => doing.ask({
  title: "context.insertCells", press: "ask.ok",
  fields: [{ name: "shift", label: "cells.which", kind: "choice", value: "right", choices: [
    { value: "right", label: t("insert.shiftRight") }, { value: "down", label: t("insert.shiftDown") }, { value: "rows", label: t("cells.wholeRows") }, { value: "columns", label: t("cells.wholeColumns") }] }],
  then: ({ shift }) => (shift === "rows" || shift === "columns" ? putIn(shift, false)(doing) : doing.run("home.insertCells", { shift })),
});
/**
 * The spreadsheet's own keys for it, taken from its engine: whole rows or columns chosen are put in before themselves,
 * and of cells a window asks which way they go. What is chosen is asked at the press, which may follow at once: in a
 * cell being written in they do nothing.
 */
const insertHere: Do = async (doing) => {
  if ((await doing.keysTo?.()) === "writing") return;
  const { rows, columns } = spanOf(((await doing.run("document.inspect")) as Book | undefined)?.selection);
  const way = columns[1] - columns[0] === 16383 ? "rows" : rows[1] - rows[0] === 1048575 ? "columns" : null;
  return way ? putIn(way, false)(doing) : insertCells(doing);
};
export const insertKeys: OwnKeys[] = ["Mod+Shift+=", "Ctrl+Shift+="].map((keys) => ({ keys, do: insertHere, when: (here) => !here.boxed, waits: true }));
