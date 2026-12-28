// A total written right under a list, with a row put in between the two: its range, which ended right above the total,
// does so still, and what is written in the new row counts. Only where the new row, empty as yet, changes nothing: a
// range that is all of what a function takes, of the functions that pass over empty cells — =SUM(C4:C8), not =C8*2,
// =ROWS(C4:C8) or a range on another sheet.
import { letters, numberOf } from "./sheetPlaces";

/** Those that take ranges each by itself. */
const alone = new Set("AGGREGATE AVERAGE AVERAGEA COUNT COUNTA GEOMEAN HARMEAN LARGE MAX MAXA MEDIAN MIN MINA PRODUCT SMALL STDEV STDEV.P STDEV.S STDEVA STDEVP SUBTOTAL SUM SUMSQ VAR VAR.P VAR.S VARP".split(" "));
/** Those whose ranges go cell by cell together: all of them are made longer, or none. */
const paired = new Set("AVERAGEIF AVERAGEIFS COUNTIF COUNTIFS MAXIFS MINIFS SUMIF SUMIFS SUMPRODUCT".split(" "));
/** What to count that an empty cell is as well. */
const empty = /^\s*"(?:<>.*|=?)"\s*$/u;
const range = /^\s*\$?[A-Z]{1,3}\$?\d+:\$?([A-Z]{1,3})\$?(\d+)\s*$/iu;

/** A formula with its ranges that end at a row, or a column, by its number, made to end `more` further on. */
export function reaching(formula: string, way: "rows" | "columns", last: number, more: number): string {
  const ends = ([, column, row]: RegExpExecArray) => (way === "rows" ? Number(row) : numberOf(column)) === last;
  const open: { name: string; parts: [number, number][]; from: number }[] = [];
  const longer: [number, number][] = [];
  for (let at = 0; at < formula.length; at += 1) {
    const letter = formula[at];
    if (letter === '"' || letter === "'") {
      at = formula.indexOf(letter, at + 1);
      if (at < 0) return formula;
    } else if (letter === "(" || letter === "{") {
      open.push({ name: letter === "(" ? /[A-Z][A-Z0-9.]*$/iu.exec(formula.slice(0, at))?.[0].toUpperCase() ?? "" : "", parts: [], from: at + 1 });
    } else if (letter === "," || letter === ")" || letter === "}") {
      const call = open[open.length - 1];
      if (!call) return formula;
      call.parts.push([call.from, at]);
      call.from = at + 1;
      if (letter === ",") continue;
      open.pop();
      const ranges = call.parts.flatMap((part) => {
        const found = range.exec(formula.slice(...part));
        return found ? [{ part, reaches: ends(found) }] : [];
      });
      const together = paired.has(call.name) && ranges.every(({ reaches }) => reaches) && !call.parts.some((part) => empty.test(formula.slice(...part)));
      if (alone.has(call.name) || together) longer.push(...ranges.filter(({ reaches }) => reaches).map(({ part }) => part));
    }
  }
  return longer.sort(([one], [other]) => other - one).reduce((made, [from, to]) => {
    const text = made.slice(from, to);
    const now = way === "rows" ? text.replace(/\d+(\s*)$/u, `${last + more}$1`) : text.replace(/[A-Z]+(\$?\d+\s*)$/iu, `${letters(last + more)}$1`);
    return made.slice(0, from) + now + made.slice(to);
  }, formula);
}
