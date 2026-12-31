// A row taken out of a Hangul file's table, put back struck through where it was, in the copy of the version its marks are
// drawn in (hangulEdits.ts): one place changed, however many cells it had.
import type { Edit } from "./edits";
import type { TablePair } from "./tableMatch";

export type Step = { controlIndex: number; cellIndex: number; cellParaIndex: number };
/** A paragraph of the text, or with a path one in a table's cell or a text box that stands in the text's paragraph. */
export type Place = { section: number; para: number; path?: Step[] };

/** A row that went: a place in its table as it is now, the row it stood under there (-1 for none), and its cells' words by the columns they are in now. */
export type Row = { by: Place; under: number; cells: Map<number, string[]> };

/** rhwp's calls for a table's rows, by the places of its cells (rhwp.js). */
export type RowsWritten = {
  getTableDimensionsByPath: (section: number, para: number, path: string) => string;
  getCellInfoByPath: (section: number, para: number, path: string) => string;
  insertTableRowByPath: (section: number, para: number, path: string, row: number, below: boolean) => string;
};

/** The edits with those of a row that went as one, where the first of them stood; those of a table or a column that went each on its own. */
export function rowsTogether(edits: Edit[], was: string[], now: (Place & { box: string })[], tables: Map<string, TablePair | null>): (Edit & { row?: Row })[] {
  const rows = new Map<string, Row>();
  return edits.flatMap((edit): (Edit & { row?: Row })[] => {
    const [table, at, column] = (edit.gone && was[edit.from ?? -1]?.split(":")) || [];
    const pair = tables.get(table ?? "");
    const by = pair && (pair.rows[Number(at)] ?? -1) < 0 ? now.find(({ box, path }) => path && box.startsWith(`${pair.to}:`)) : undefined;
    if (!pair || !by) return [edit];
    const had = rows.get(`${table}:${at}`);
    const row = had ?? { by, under: pair.rows.slice(0, Number(at)).filter((to) => to >= 0).at(-1) ?? -1, cells: new Map<number, string[]>() };
    rows.set(`${table}:${at}`, row);
    // Of a column that went too, by the one before it.
    const into = pair.columns.slice(0, Number(column) + 1).filter((to) => to >= 0).at(-1) ?? 0;
    row.cells.set(into, [...(row.cells.get(into) ?? []), edit.pieces[0].text]);
    return had ? [] : [{ ...edit, row }];
  });
}

const pathTo = (path: Step[], cellIndex: number): Step[] => [...path.slice(0, -1), { ...path.at(-1)!, cellIndex, cellParaIndex: 0 }];

/**
 * Puts an empty row in where one went, and answers its cells for the words that were in it, a paragraph's each. `kept`,
 * places told before, have those in the table's cells after it move on.
 */
export function rowPut(doc: RowsWritten, { by, under, cells }: Row, kept: Place[]): { place: Place; words: string[] }[] {
  const { section, para } = by, path = by.path!, named = JSON.stringify(path);
  const size = () => JSON.parse(doc.getTableDimensionsByPath(section, para, named)) as { rowCount: number; cellCount: number };
  const all = () => Array.from({ length: size().cellCount }, (_, cell) => JSON.parse(doc.getCellInfoByPath(section, para, JSON.stringify(pathTo(path, cell)))) as { row: number; col: number });
  const before = all(), { rowCount } = size();
  // As the row it stood under is cut into cells, or as the one after it where that one is cut as this was.
  const cut = (row: number) => [...cells.keys()].filter((column) => before.some((cell) => cell.row === row && cell.col === column)).length;
  const after = under < 0 || (under + 1 < rowCount && cut(under + 1) > cut(under));
  doc.insertTableRowByPath(section, para, named, after ? under + 1 : under, !after);
  const now = all(), row = under + 1, first = now.findIndex((cell) => cell.row === row), came = now.length - before.length;
  const depth = path.length - 1, outer = JSON.stringify(path.slice(0, -1));
  for (const one of new Set(kept)) {
    const step = one.section === section && one.para === para ? one.path?.[depth] : undefined;
    if (step && step.controlIndex === path[depth].controlIndex && step.cellIndex >= first && JSON.stringify(one.path!.slice(0, depth)) === outer) step.cellIndex += came;
  }
  const into = new Map<number, string[]>();
  for (const [column, words] of [...cells].sort(([one], [other]) => one - other)) {
    const cell = Math.max(first, now.map((one) => one.row === row && one.col <= column).lastIndexOf(true));
    into.set(cell, [...(into.get(cell) ?? []), ...words]);
  }
  return [...into].map(([cell, words]) => ({ place: { section, para, path: pathTo(path, cell) }, words }));
}
