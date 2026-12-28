// A workbook's names as their side sheets have them (NamesPanel.tsx): the ranges named, and the functions, which are names
// of what =LAMBDA makes. Read by formulas.nameManager, put by formulas.defineName.
import { rangeOf } from "./sheetCells";

export type Name = { name: string; refersTo: string; scope: string; comment: string };
/** What the boxes hold: a range's cells, or a function's arguments and what it comes to. */
export type NameDraft = {
  name: string; scope: string; comment: string; range: string; takes: string; formula: string;
  /** The one it began as; null for a new one. */
  from: Name | null;
};
/** Of the whole workbook, as the engine says it. */
export const everywhere = "Workbook";

const lambda = /^=\s*(?:_xlfn\.)?LAMBDA\s*\((.*)\)\s*$/isu;
export const isFunction = ({ refersTo }: Pick<Name, "refersTo">) => lambda.test(refersTo);

/** The parts of a list that commas part, but for the commas in words, in names of sheets and in brackets. */
export function partsOf(words: string): string[] {
  const parts = [""];
  let deep = 0;
  let within = "";
  for (const letter of words) {
    if (within) within = letter === within ? "" : within;
    else if (letter === '"' || letter === "'") within = letter;
    else if ("([{".includes(letter)) deep += 1;
    else if (")]}".includes(letter)) deep -= 1;
    else if (letter === "," && !deep) {
      parts.push("");
      continue;
    }
    parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim());
}

/** A function's arguments and what it comes to. */
export function functionOf(refersTo: string): { takes: string[]; formula: string } {
  const parts = partsOf(lambda.exec(refersTo)?.[1] ?? "").map((one) => one.replace(/_xlpm\./giu, ""));
  return { takes: parts.slice(0, -1), formula: `=${parts[parts.length - 1] ?? ""}` };
}

/** The parts of a formula that are no words of it: its texts, and the names of sheets in quotes. */
const apart = /("(?:[^"]|"")*"|'(?:[^']|'')*')/u;
/** A formula's cells as they are, wherever it is asked for: A1 is $A$1. A name in it, or of `not`, that looks like cells is left. */
export function staying(formula: string, not: string[] = []): string {
  const names = new Set(not.map((one) => one.toLowerCase()));
  const cell = /(?<![\p{L}\p{N}_.$])(\$?)([A-Z]{1,3})(\$?)(\d{1,7})(?![\p{L}\p{N}_.(!])/giu;
  const whole = /(?<![\p{L}\p{N}_.$])\$?([A-Z]{1,3}|\d{1,7}):\$?([A-Z]{1,3}|\d{1,7})(?![\p{L}\p{N}_.(!])/giu;
  return formula.split(apart).map((part, at) => (at % 2 ? part : part
    .replace(cell, (said, _one, column: string, _two, row: string) => (names.has(said.toLowerCase()) ? said : `$${column.toUpperCase()}$${row}`))
    .replace(whole, (said, one: string, two: string) => (/^\d/u.test(one) === /^\d/u.test(two) ? `$${one.toUpperCase()}:$${two.toUpperCase()}` : said)))).join("");
}
/** A sheet's name as a formula has it. */
const inFormula = (sheet: string) => (/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(sheet) && !/^[a-z]{1,3}\d+$/iu.test(sheet) ? sheet : `'${sheet.replaceAll("'", "''")}'`);
/** Cells chosen in a sheet, as they are written for another: '큰 표'!B2:B4. */
export const onSheet = (sheet: string, cells: string) => cells.split(",").map((one) => `${inFormula(sheet)}!${one.trim()}`).join(",");
/** Cells typed, or chosen in the sheet shown, as a name refers to them: on their sheet, and staying where they are. */
export function cellsReferred(range: string, sheet: string): string {
  const words = staying(range.trim().replace(/^=/u, ""));
  return `=${words.split(",").every((one) => cells.test(one.trim())) ? onSheet(sheet, words) : words}`;
}
const cells = /^(\$[A-Z]+\$\d+(:\$[A-Z]+\$\d+)?|\$[A-Z]+:\$[A-Z]+|\$\d+:\$\d+)$/u;
/** Whether what is written for a range is cells there are, of the workbook's own `sheets`; what it said before stays, whatever it was. */
export function refersToCells({ range, from }: NameDraft, sheets: string[]): boolean {
  if (from && range.trim() === shownRange(from.refersTo)) return true;
  const known = new Set(sheets.map((one) => one.toLowerCase()));
  // By its commas, but for those in a sheet's name.
  return range.trim().replace(/^=/u, "").split(/,(?=(?:[^']*'[^']*')*[^']*$)/u).every((one) => {
    const [, quoted, plain, place] = /^\s*(?:'((?:[^']|'')+)'!|([^'!]+)!)?([^!]+?)\s*$/u.exec(one) ?? [];
    const sheet = quoted?.replaceAll("''", "'") ?? plain;
    return place !== undefined && cells.test(staying(place)) && (sheet === undefined || known.has(sheet.toLowerCase()));
  });
}
/** What a name refers to, as it is shown. */
export const shownRange = (refersTo: string) => refersTo.replace(/^=/u, "").split(apart).map((part, at) => (at % 2 ? part : part.replaceAll("$", ""))).join("");
/** Whether what a name refers to goes with the cell it is asked for in: another program's, whose cells the engine tells and takes as they are seen from one. */
export const goesAlong = (refersTo: string) => staying(refersTo) !== refersTo;

export function nameDraft(name: Name | null, functions: boolean, chosen = ""): NameDraft {
  const { takes, formula } = name && functions ? functionOf(name.refersTo) : { takes: [], formula: "" };
  return {
    name: name?.name ?? "", scope: name?.scope ?? everywhere, comment: name?.comment ?? "", range: name ? shownRange(name.refersTo) : chosen, takes: takes.join(", "), formula, from: name,
  };
}
/** What a name is in the list: its cells, or the function with its arguments. */
export const saidOfName = (one: Name) => (isFunction(one) ? `${one.name}(${functionOf(one.refersTo).takes.join(", ")})` : shownRange(one.refersTo));
/** Whether a name is of cells there are to go to. */
export const hasCells = (one: Name) => !isFunction(one) && rangeOf(shownRange(one.refersTo).split("!").pop()).to[0] > 0 && /!\$?[A-Z]+\$?\d+(:|$)/u.test(one.refersTo);

/** What the command takes for a name written. */
export function toldName(draft: NameDraft, functions: boolean, sheet: string): Record<string, string> & { refersTo: string } {
  const { from } = draft;
  const takes = draft.takes.split(",").map((one) => one.trim()).filter(Boolean);
  const refersTo = functions && from && draft.takes === functionOf(from.refersTo).takes.join(", ") && draft.formula === functionOf(from.refersTo).formula ? from.refersTo
    : functions ? `=LAMBDA(${[...takes, staying(draft.formula.trim().replace(/^=/u, ""), takes)].join(",")})`
    // What isn't touched stays as it was: a formula, or cells that move with it.
    : from && draft.range.trim() === shownRange(from.refersTo) ? from.refersTo : cellsReferred(draft.range, sheet);
  return { name: draft.name.trim(), refersTo, scope: draft.scope, comment: draft.comment.trim(), ...(from ? { oldName: from.name, oldScope: from.scope } : {}) };
}
/** Names are the same in capitals and small letters. */
export const sameName = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: "accent" }) === 0;
/** Whether another name of the same place is called so already: the engine would put this one over it. */
export const isTaken = (draft: NameDraft, all: Name[]) => all.some((one) => one.scope === draft.scope && sameName(one.name, draft.name.trim())
  && !(draft.from && one.scope === draft.from.scope && one.name === draft.from.name));
