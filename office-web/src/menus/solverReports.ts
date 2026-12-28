// The reports the engine makes of a solution (SolverPanel.tsx), in the screens' words: it writes them in English, its own
// name on top, on new sheets of the person's workbook. Its words stand in the first column, in the rows over its tables
// and in a few of their cells; what the person named their cells is in those tables too, and is left as it is.
import { t, type MessageKey } from "../i18n";
import { endedAs, type Solved } from "./sheetSolver";

type Engine = (command: string, params?: object) => Promise<unknown>;
const heads: Record<string, MessageKey> = {
  "Variable Cells": "solver.variables", Constraints: "solver.constraints", Cell: "solver.cell", Name: "ask.name", "Original Value": "solver.before", "Final Value": "solver.now", Integer: "report.kind",
  "Cell Value": "ask.value", Formula: "rule.formula", Status: "report.status", Slack: "report.slack", "Reduced Cost": "report.reducedCost", "Reduced Gradient": "report.reducedGradient",
  "Objective Coefficient": "report.coefficient", "Allowable Increase": "report.increase", "Allowable Decrease": "report.decrease", "Shadow Price": "report.shadowPrice",
  "Lagrange Multiplier": "report.multiplier", "Constraint R.H. Side": "report.limit", "Objective Cell": "solver.objective", "Variable Cell": "solver.variables", Value: "ask.value",
  "Lower Limit": "report.lower", "Upper Limit": "report.upper", "Objective Result": "report.result",
};
const cells: Record<string, MessageKey> = { Contin: "report.any", Integer: "solver.int", Binary: "solver.bin", Binding: "report.binding", "Not Binding": "report.notBinding" };
const titles: Record<string, [title: MessageKey, sheet: MessageKey]> = {
  Answer: ["report.answer", "report.answerSheet"], Sensitivity: ["report.sensitivity", "report.sensitivitySheet"], Limits: ["report.limits", "report.limitsSheet"],
};
const methods: Record<string, MessageKey> = { "Simplex LP": "solver.simplex", "GRG Nonlinear": "solver.grg", Evolutionary: "solver.evolutionary" };
const goals: Record<string, MessageKey> = { Max: "solver.max", Min: "solver.min" };

/** A line of a report's first column in the screens' words; null where it is none of the engine's. */
function lineOf(line: string, solved: Solved): string | null {
  const [, title] = /^\S+ (Answer|Sensitivity|Limits) Report$/u.exec(line) ?? [];
  if (title) return t(titles[title][0]);
  const [, about, said = ""] = /^(Worksheet|Result|Engine): ?(.*)$/su.exec(line) ?? [];
  if (about === "Worksheet") return t("report.ofSheet", { sheet: said });
  if (about === "Result") return t("report.ended", { how: t(endedAs(solved)) });
  if (about === "Engine") return t("report.method", { method: methods[said] ? t(methods[said]) : said });
  const [, goal] = /^Objective Cell \((.*)\)$/u.exec(line) ?? [];
  if (goal) return t("report.objective", { goal: goals[goal] ? t(goals[goal]) : t("solver.value") });
  return heads[line] ? t(heads[line]) : null;
}

/** A report's rows in the screens' words: what changes, by the cell. */
export function reworded(rows: unknown[][], solved: Solved): { range: string; values: string[][] }[] {
  const changed: { range: string; values: string[][] }[] = [];
  const put = (row: number, column: number, words: string) => changed.push({ range: `${String.fromCharCode(65 + column)}${row + 1}`, values: [[words]] });
  rows.forEach((row, at) => {
    const first = typeof row[0] === "string" ? lineOf(row[0], solved) : null;
    if (first !== null) return put(at, 0, first);
    // Over a table: in it, the second column has a cell's own name.
    const over = ["Cell", "Objective Cell", "Variable Cell"].includes(String(row[1]));
    row.forEach((cell, column) => {
      const words = typeof cell !== "string" ? null : over ? heads[cell] : column > 3 ? cells[cell] : null;
      if (words) put(at, column, t(words));
    });
  });
  return changed;
}

/** Writes the reports named so again in the screens' words, their sheets named in them too; answers their names. */
export async function rewordReports(engine: Engine, sheets: string[], solved: Solved): Promise<string[]> {
  const book = (await engine("document.inspect", {})) as { sheets: { name: string; usedRange?: string | null }[] };
  const taken = new Set(book.sheets.map(({ name }) => name.toLowerCase()));
  const named: string[] = [];
  for (const sheet of sheets) {
    const last = Number(/(\d+)$/u.exec(book.sheets.find(({ name }) => name === sheet)?.usedRange ?? "")?.[1] ?? 60);
    const { values = [] } = ((await engine("sheet.read", { sheet, range: `A1:H${last}` })) ?? {}) as { values?: unknown[][] };
    const areas = reworded(values, solved);
    if (areas.length) await engine("range.setValues", { sheet, areas });
    const words = titles[sheet.split(" ")[0]]?.[1];
    let name = sheet;
    taken.delete(sheet.toLowerCase());
    for (let n = 1; words && (n === 1 || taken.has(name.toLowerCase())); n += 1) name = t(words, { n });
    if (name !== sheet) await engine("sheet.rename", { sheet, name });
    taken.add(name.toLowerCase());
    named.push(name);
  }
  return named;
}
