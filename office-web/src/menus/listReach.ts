// What stands on a list, where a row is put in right under its last, or a column right after it: a chart of the list
// goes on to the new one, and so do the rules it is coloured by and what its cells take, as a total does
// (totalsReach.ts). A chart went without what was written there, and said nothing of it. The engine makes longer what
// a new line comes into the middle of, and nothing that ends right before it.
import type { Call } from "../engineCalls";
import { checksOf, fixed, toldCheck } from "./sheetValidation";
import { draftOf, madeOf, type Rule, type Ways } from "./sheetRules";
import { letters, spanOf } from "./sheetPlaces";
import type { ChartTold } from "./sheetCharts";

export type Way = "rows" | "columns";
type Engine = (command: string, params?: object) => Promise<unknown>;
type Sheet = { name: string; charts?: ChartTold[]; protected?: boolean; visibility?: string; conditionalFormats?: number; validations?: number };
export type ListBook = { activeSheet: number; selection: string; activeCell: string; sheets: Sheet[]; themeColors?: string[] };

const areaOf = ({ rows, columns }: ReturnType<typeof spanOf>) => `${letters(columns[0])}${rows[0]}:${letters(columns[1])}${rows[1]}`;

/** The areas of a range that end at a row, or a column, by its number, made to end `more` further on: with the range's others, and what is new of them alone. Null where none ends there. */
export function longer(range: string, way: Way, last: number, more: number): { whole: string; added: string } | null {
  const added: string[] = [];
  const whole = range.split(",").map((area) => {
    const span = spanOf(area);
    if (span[way][1] !== last) return area;
    added.push(areaOf({ ...span, [way]: [last + 1, last + more] }));
    return areaOf({ ...span, [way]: [span[way][0], last + more] });
  });
  return added.length ? { whole: whole.join(","), added: added.join(",") } : null;
}

/**
 * What makes the charts of a list longer, those on other sheets too, each on the sheet it is on, with the one shown and
 * what is chosen in it as they were after. A chart is drawn from one block of cells, a series to each of its columns,
 * or of its rows; one whose series are here and there is left, as its engine has no way to change it.
 */
export function chartsLonger({ activeSheet, selection, activeCell, sheets }: ListBook, way: Way, last: number, more: number): Call[] {
  const here = sheets[activeSheet].name;
  const across = way === "rows" ? "columns" : "rows";
  const calls = sheets.flatMap(({ charts = [], protected: locked, visibility }, sheet): Call[] => {
    if (locked || (visibility && visibility !== "Visible")) return [];
    const mine = charts.flatMap(({ id, parts }): Call[] => {
      if (!parts?.series.length) return [];
      const found = parts.series.map(({ values }) => /^(.*)!([^!]+)$/u.exec(values));
      if (!found.every((one) => one && one[1].replace(/^'|'$/gu, "").replaceAll("''", "'") === here)) return [];
      const spans = found.map((one) => spanOf(one![2]));
      const [{ [way]: along }] = spans;
      const places = spans.map((span) => span[across][0]);
      const [from, to] = [Math.min(...places), Math.max(...places)];
      // Which way they go is told by their cells: of a file's chart the engine says it goes down whatever it does. One of a single cell each has that alone to go by.
      const goes = along[0] < last || parts.byRows === (way === "columns");
      const block = goes && spans.every((span) => span[way][0] === along[0] && span[way][1] === last && span[across][0] === span[across][1]);
      if (!block || new Set(places).size !== places.length || to - from + 1 !== places.length) return [];
      const range = areaOf(way === "rows" ? { rows: [along[0], last + more], columns: [from, to] } : { rows: [from, to], columns: [along[0], last + more] });
      // With what it was drawn from, by which it is known again in another opening of the file (bookSteps.ts).
      return [["chart.setValuesRange", { chart: id, range: `${found[0]![1]}!${range}`, was: parts.series.map(({ values }) => values) }]];
    });
    return sheet === activeSheet || !mine.length ? mine : [["sheet.activate", { sheet }], ...mine];
  });
  return calls.some(([command]) => command === "sheet.activate") ? [...calls, ["sheet.activate", { sheet: activeSheet }], ["selection.set", { range: selection, active: activeCell }]] : calls;
}

/** What makes a sheet's rules longer, each in its place among them, as they are told (home.manageRules); one the engine takes no other way than it is told is left. */
export function rulesLonger(rules: Rule[], theme: string[], way: Way, last: number, more: number): Call[] {
  // As the engine tells them, not as a person would type them: a day stays its number.
  const ways: Ways = { theme, point: ".", days: new Map() };
  return rules.flatMap((rule, edit): Call[] => {
    const made = longer(rule.ranges.join(","), way, last, more);
    const draft = made && draftOf(rule, ways);
    if (!draft) return [];
    const { CellIs: cell } = rule.rule;
    return [["home.manageRules", { edit, range: made.whole, rule: { ...madeOf(draft, ways), ...(cell ? { value: `=${cell.a}`, ...(cell.b === null ? {} : { value2: `=${cell.b}` }) } : {}) } }]];
  });
}

/**
 * What makes the sheet's drop-downs and its other checks longer. They are read from the file the engine makes of the
 * workbook, which it tells them by alone. One that lets anything be without a word can't be told so to the engine: it
 * stays as it is, and the new cells have it with a word that keeps nothing out.
 */
export async function checksLonger(engine: Engine, sheet: string, way: Way, last: number, more: number): Promise<Call[]> {
  const { checks, from1904 } = await checksOf(engine, sheet);
  return checks.flatMap((check): Call[] => {
    const made = longer(check.range, way, last, more);
    if (!made || (check.silent && !check.values.every(fixed))) return [];
    const told = toldCheck({ ...check, ...(check.silent ? { range: made.added, wrong: "information" } : { range: made.whole }) }, from1904);
    return "lacks" in told ? [] : told.params.map((params): Call => ["data.validation", params]);
  });
}
