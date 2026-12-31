// What a sheet's filter asks of a column, as its box offers it, read from what a workbook's file says and made into the
// engine's command. The file keeps comparisons and words with "*" for any letters, one or two to a column, or the values
// let through; what it has besides, from another program — the ten highest, a colour, an icon —, is kept as it is and
// told as such.
import type { Control } from "../../engineCalls";
import { conditions as ofRules, numberOf, type Condition } from "../sheetRules";

export type Cell = string | number | boolean | null | { error: string };
export type Asking = "none" | Exclude<Condition, "duplicate" | "unique" | "expression">;
export type Asked = {
  /** Whether the filter asks anything of the column. */
  on: boolean;
  condition: Asking; values: [string, string];
  /** Where the filter goes by values, whether it lets one through: by its folded words, or what its cell holds. */
  passes: ((folded: string, cell: Cell) => boolean) | null;
};

const left: readonly string[] = ["duplicate", "unique", "expression"];
/** The conditions of the list in its order, "line" parting them: a rule's, but for those a filter has no place for in a file. */
export const askings: readonly ("line" | Asking)[] = ["none", "line", ...ofRules.filter((one) => !left.includes(one)) as ("line" | Asking)[]]
  .filter((one, n, all): one is "line" | Asking => one !== "line" || (n < all.length - 1 && all[n + 1] !== "line"));
export const asksDay = (condition: Asking) => condition === "dateIs" || condition === "dateBefore" || condition === "dateAfter";

/** A day by its number in the workbook, "2026-03-01", and back. */
const first = (from1904: boolean) => (from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30));
const oneDay = 86_400_000;
export const dayOf = (number: number, from1904: boolean): string => new Date(first(from1904) + number * oneDay).toISOString().slice(0, 10);
const numberOfDay = (day: string, from1904: boolean): number => (Date.parse(`${day}T00:00:00Z`) - first(from1904)) / oneDay;

/** Words as a filter's comparison takes them, where "*" and "?" stand for other letters; and back, with whether any letters may stand before and after them. */
const plain = (words: string) => words.replace(/[~*?]/gu, "~$&");
function wild(value: string): { words: string; before: boolean; after: boolean } | null {
  const parts = value.match(/~[~*?]|[\s\S]/gu) ?? [];
  const before = parts[0] === "*", after = parts.length > 1 && parts.at(-1) === "*";
  const middle = parts.slice(before ? 1 : 0, after ? -1 : undefined);
  return middle.some((one) => one === "*" || one === "?") ? null : { words: middle.map((one) => (one.length === 2 && one[0] === "~" ? one[1] : one)).join(""), before, after };
}

type Compares = { operator: string; value: string };
const comparing: Record<string, Asking> = { greaterThan: "greater", greaterThanOrEqual: "greaterOrEqual", lessThan: "less", lessThanOrEqual: "lessOrEqual" };
/** One comparison, or two, as the box has them; null where it hasn't. */
function conditionOf([one, other]: Compares[], both: boolean, days: boolean, from1904: boolean): Pick<Asked, "condition" | "values"> | null {
  const as = (condition: Asking, value = "", second = ""): Pick<Asked, "condition" | "values"> => ({ condition, values: [value, second] });
  const shown = (value: string) => (days && /^\d+$/u.test(value) ? dayOf(Number(value), from1904) : value);
  const [a, b] = [Number(one.value), Number(other?.value)];
  if (other) {
    if (days && both && one.operator === "greaterThanOrEqual" && other.operator === "lessThan" && b === a + 1) return as("dateIs", dayOf(a, from1904));
    if (both && one.operator === "greaterThanOrEqual" && other.operator === "lessThanOrEqual") return as("between", shown(one.value), shown(other.value));
    return !both && one.operator === "lessThan" && other.operator === "greaterThan" ? as("notBetween", shown(one.value), shown(other.value)) : null;
  }
  if (one.operator === "equal" || one.operator === "notEqual") {
    const not = one.operator === "notEqual";
    if (!one.value.trim()) return as(not ? "noBlanks" : "blanks");
    const { words, before, after } = wild(one.value) ?? { words: null, before: false, after: false };
    if (words === null) return null;
    if (before && after) return as(not ? "notContainsText" : "containsText", words);
    if (before || after) return not ? null : as(before ? "endsWith" : "beginsWith", words);
    return Number.isFinite(Number(words)) ? as(not ? "notEqual" : "equal", shown(words)) : as(not ? "notEqual" : "textIs", words);
  }
  if (days && /^\d+$/u.test(one.value)) {
    if (one.operator === "lessThan") return as("dateBefore", dayOf(a, from1904));
    if (one.operator !== "lessThanOrEqual") return as("dateAfter", dayOf(one.operator === "greaterThan" ? a : a - 1, from1904));
  }
  return comparing[one.operator] ? as(comparing[one.operator], shown(one.value)) : null;
}

/** What a file's filter (its `autoFilter`) asks of a column, by its place in it; null where there is none, and so no arrow. */
export function askedOf(filter: string, column: number, days: boolean, from1904: boolean): Asked | null {
  if (!filter) return null;
  // What other programs add of their own is named in ways declared elsewhere in the file.
  const root = new DOMParser().parseFromString(filter.replace(/<extLst\b[\s\S]*?<\/extLst>/gu, ""), "application/xml").documentElement;
  const its = [...root.children].find((one) => one.localName === "filterColumn" && Number(one.getAttribute("colId")) === column);
  const nothing: Asked = { on: false, condition: "none", values: ["", ""], passes: null }, kept: Asked = { ...nothing, on: true, condition: "kept" };
  const what = its?.children[0];
  if (!what) return nothing;
  const items = [...what.children];
  if (what.localName === "customFilters") {
    const found = conditionOf(items.map((one) => ({ operator: one.getAttribute("operator") ?? "equal", value: one.getAttribute("val") ?? "" })), what.getAttribute("and") === "1", days, from1904);
    return found ? { ...nothing, on: true, ...found } : kept;
  }
  if (what.localName !== "filters") return kept;
  // Days let through by their year or month, as other programs write them, the engine doesn't take in: nothing is left of what was asked.
  if (!items.length && what.getAttribute("blank") !== "1") return nothing;
  const blanks = what.getAttribute("blank") === "1", words = new Set(items.filter(({ localName }) => localName === "filter").map((one) => (one.getAttribute("val") ?? "").trim().toLowerCase()));
  if (blanks && !items.length) return { ...nothing, on: true, condition: "blanks" };
  return { ...nothing, on: true, passes: (folded, cell) => (folded ? words.has(folded) || (typeof cell === "number" && words.has(String(cell))) : blanks) };
}

/** The number typed, read as the workbook reads one typed in a cell — a day, a share, an amount too —; the words themselves where it is none. */
async function readAs(engine: Control["execute"], typed: string, point: string): Promise<string> {
  const own = numberOf(typed, { theme: [], point, days: new Map() });
  if (Number.isFinite(own)) return String(own);
  const told = (await engine("formulas.evaluate", { formula: `=VALUE("${typed.trim().replaceAll('"', '""')}")` }).catch(() => null)) as { value?: unknown } | number | null;
  const value = typeof told === "object" ? told?.value : told;
  return typeof value === "number" ? String(value) : typed.trim();
}
const operators: Partial<Record<Asking, string>> = { greater: ">", greaterOrEqual: ">=", less: "<", lessOrEqual: "<=" };

/** What is asked of a column, as the engine takes it (`data.filterBy`). `point`, the mark before a number's fraction as it is typed. */
export async function asksFor(engine: Control["execute"], condition: Asking, [value, second]: [string, string], point: string, from1904: boolean): Promise<object> {
  const words = plain(value.trim());
  const custom = (op: string, one: string | number, op2?: string, other?: string | number, and = true) => ({ custom: { op, value: String(one), ...(op2 ? { op2, value2: String(other), and } : {}) } });
  switch (condition) {
    case "none": case "kept": return { clear: true };
    case "blanks": return { values: [], blanks: true };
    case "noBlanks": return custom("<>", " ");
    case "containsText": return custom("=", `*${words}*`);
    case "notContainsText": return custom("<>", `*${words}*`);
    case "beginsWith": return custom("=", `${words}*`);
    case "endsWith": return custom("=", `*${words}`);
    case "textIs": return custom("=", words);
    case "dateIs": return custom(">=", numberOfDay(value, from1904), "<", numberOfDay(value, from1904) + 1);
    case "dateBefore": return custom("<", numberOfDay(value, from1904));
    case "dateAfter": return custom(">=", numberOfDay(value, from1904) + 1);
  }
  const [one, other] = await Promise.all([readAs(engine, value, point), readAs(engine, second, point)]);
  if (condition === "between" || condition === "notBetween") {
    const [least, most] = Number(one) > Number(other) ? [other, one] : [one, other];
    return condition === "between" ? custom(">=", least, "<=", most) : custom("<", least, ">", most, false);
  }
  return operators[condition] ? custom(operators[condition], one) : custom(condition === "equal" ? "=" : "<>", Number.isFinite(Number(one)) ? one : plain(one));
}
