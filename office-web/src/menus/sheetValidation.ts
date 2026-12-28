// A sheet's data validation as its side sheet has it (ValidationPanel.tsx). The engine tells of the rule of the cells
// chosen alone, in a window of its own, so the sheet's rules are read from the file it makes of the workbook
// (file.saveBytes); one written goes back by its command. A day and an hour are the numbers the file keeps them as: the
// engine takes 2026-01-02 for a subtraction.
import { t, type MessageKey } from "../i18n";
import { sheetWritten } from "./sheetFile";

type Engine = (command: string, params?: object) => Promise<unknown>;
export const kinds = ["list", "whole", "decimal", "date", "time", "textLength", "custom", "any"] as const;
export type Kind = (typeof kinds)[number];
export const compares = ["between", "notBetween", "equal", "notEqual", "greater", "less", "greaterOrEqual", "lessOrEqual"] as const;
export type Compare = (typeof compares)[number];
export type Wrong = "stop" | "warning" | "information";
export type Check = {
  /** The cells it is over: "B2:B9,D2". */
  range: string; kind: Kind; compare: Compare;
  /** As the boxes hold them: a list's words, a day, an hour, a number, or a formula with its "=". */
  values: [string, string];
  /** An empty cell is let be. */
  blank: boolean; arrow: boolean;
  hintTitle: string; hint: string; wrong: Wrong; wrongTitle: string; wrongSays: string;
};

export const kindWords: Record<Kind, MessageKey> = {
  list: "check.list", whole: "check.whole", decimal: "check.decimal", date: "check.date", time: "check.time", textLength: "check.textLength", custom: "check.custom", any: "check.any",
};
export const compareWords: Record<Compare, MessageKey> = {
  between: "rule.between", notBetween: "rule.notBetween", equal: "rule.equal", notEqual: "rule.notEqual", greater: "rule.greater", less: "rule.less",
  greaterOrEqual: "rule.greaterOrEqual", lessOrEqual: "rule.lessOrEqual",
};
const inFile: Record<string, Compare> = { greaterThan: "greater", lessThan: "less", greaterThanOrEqual: "greaterOrEqual", lessThanOrEqual: "lessOrEqual" };
export const compared = (kind: Kind) => !["list", "custom", "any"].includes(kind);
/** How many values a rule asks. */
export const valuesOf = ({ kind, compare }: Pick<Check, "kind" | "compare">): 0 | 1 | 2 =>
  kind === "any" ? 0 : compared(kind) && (compare === "between" || compare === "notBetween") ? 2 : 1;

export const fresh = (range: string, kind: Kind = "list"): Check => ({
  range, kind, compare: "between", values: ["", ""], blank: true, arrow: true, hintTitle: "", hint: "", wrong: "stop", wrongTitle: "", wrongSays: "",
});

/** The number a workbook counts its first of January 1970 as: a Mac's old ones count from 1904. */
const epoch = (from1904: boolean) => (from1904 ? 24107 : 25569);
const two = (n: number) => String(n).padStart(2, "0");
/** A day typed, as the number the file has it as; null where it is none. */
export function dayNumber(typed: string, from1904: boolean): number | null {
  const [, year, month, day] = /^\s*(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?\s*$/u.exec(typed) ?? [];
  if (!year) return null;
  const at = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return at.getUTCMonth() === Number(month) - 1 && at.getUTCDate() === Number(day) ? at.getTime() / 86_400_000 + epoch(from1904) : null;
}
const dayOf = (number: number, from1904: boolean) => new Date((Math.floor(number) - epoch(from1904)) * 86_400_000).toISOString().slice(0, 10);
export function hourNumber(typed: string): number | null {
  const [, hours, minutes, seconds = "0"] = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/u.exec(typed) ?? [];
  if (!hours || Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) return null;
  return (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) / 86_400;
}
const hourOf = (number: number) => {
  const all = Math.round(number * 86_400);
  return `${two(Math.floor(all / 3600))}:${two(Math.floor(all / 60) % 60)}${all % 60 ? `:${two(all % 60)}` : ""}`;
};
const isNumber = (words: string) => /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/iu.test(words.trim());

/** What the file says a rule asks, as its box holds it. */
export function shownValue(said: string, kind: Kind, from1904: boolean): string {
  const words = said.trim();
  if (!words) return "";
  if (kind === "list" && /^".*"$/su.test(words)) return words.slice(1, -1).replaceAll('""', '"');
  if (compared(kind) && isNumber(words)) {
    const number = Number(words);
    return kind === "date" && number >= 1 ? dayOf(number, from1904) : kind === "time" && number >= 0 && number < 1 ? hourOf(number) : words;
  }
  return `=${words.replace(/^=/u, "")}`;
}

/** The most Excel takes of a list's words, with the commas between them, and of the messages' titles and words: it finds a file with more broken, and leaves the rule out. */
export const mostWords = 255;
export const mostTitle = 32;
/** What a box holds, as the engine takes it; what is wrong with it, where it can't. */
export function toldValue(typed: string, kind: Kind, from1904: boolean): { told: string } | { lacks: MessageKey } {
  const words = typed.trim();
  if (!words || words === "=") return { lacks: kind === "list" ? "check.lacksList" : kind === "custom" ? "check.lacksFormula" : "check.lacksValue" };
  if (kind === "custom") return { told: `=${words.replace(/^=/u, "")}` };
  if (words.startsWith("=")) return { told: words };
  if (kind === "list") {
    const told = words.split(/[,\n]/u).map((item) => item.trim()).filter(Boolean).join(",");
    return !told ? { lacks: "check.lacksList" } : told.length > mostWords ? { lacks: "check.longList" } : { told };
  }
  const number = kind === "date" ? dayNumber(words, from1904) : kind === "time" ? hourNumber(words) : isNumber(words) ? Number(words) : null;
  if (number === null || (kind !== "date" && kind !== "time" && kind !== "decimal" && !Number.isInteger(number))) {
    return { lacks: kind === "date" ? "check.lacksDate" : kind === "time" ? "check.lacksTime" : kind === "decimal" ? "check.lacksNumber" : "check.lacksWhole" };
  }
  return { told: String(number) };
}

/** The command's parameters for a rule, or what it lacks. */
export function toldCheck(check: Check, from1904: boolean): { params: object } | { lacks: MessageKey } {
  if (!check.range.trim()) return { lacks: "check.lacksRange" };
  const values = check.values.slice(0, valuesOf(check)).map((value) => toldValue(value, check.kind, from1904));
  for (const value of values) if ("lacks" in value) return value;
  const [formula1, formula2] = values.map((value) => ("told" in value ? value.told : ""));
  return { params: {
    range: check.range, type: check.kind, ...(compared(check.kind) ? { operator: check.compare } : {}), ...(formula1 === undefined ? {} : { formula1 }), ...(formula2 === undefined ? {} : { formula2 }),
    ignoreBlank: check.blank, dropdown: check.arrow, inputTitle: check.hintTitle.trim(), inputMessage: check.hint.trim(), errorStyle: check.wrong, errorTitle: check.wrongTitle.trim(),
    errorMessage: check.wrongSays.trim(),
  } };
}

/** The rules a sheet's part has, those another program keeps apart for their lists of other sheets among them. Its rows, the most of it, aren't parsed. */
export function checksIn(written: string, from1904: boolean): Check[] {
  const rules = [...written.matchAll(/<(?:\w+:)?dataValidations\b.*?<\/(?:\w+:)?dataValidations>/gsu)].map(([one]) => one).join("");
  const prefixes = new Set([...rules.matchAll(/[<\s](\w+):\w/gu)].map(([, prefix]) => prefix).filter((prefix) => prefix !== "xml" && prefix !== "xmlns"));
  const named = (from: Element | Document, name: string) => [...from.getElementsByTagName("*")].filter((one) => one.localName === name);
  const read = new DOMParser().parseFromString(`<all ${[...prefixes].map((prefix) => `xmlns:${prefix}="${prefix}"`).join(" ")}>${rules}</all>`, "application/xml");
  return named(read, "dataValidation").flatMap((one): Check[] => {
    const said = (name: string) => named(one, name)[0]?.textContent ?? "";
    const its = (name: string) => one.getAttribute(name) ?? "";
    const on = (name: string) => ["1", "true"].includes(its(name));
    const range = (its("sqref") || said("sqref")).trim().split(/\s+/u).join(",");
    const kind = (kinds as readonly string[]).includes(its("type")) ? (its("type") as Kind) : "any";
    const [compare, wrong] = [its("operator") || "between", its("errorStyle")];
    return range ? [{
      range, kind, compare: inFile[compare] ?? (compare as Compare), values: [shownValue(said("formula1"), kind, from1904), shownValue(said("formula2"), kind, from1904)],
      blank: on("allowBlank"), arrow: !on("showDropDown"), hintTitle: its("promptTitle"), hint: its("prompt"),
      wrong: wrong === "warning" || wrong === "information" ? wrong : "stop", wrongTitle: its("errorTitle"), wrongSays: its("error"),
    }] : [];
  });
}

/** The rules of the sheet named so, and whether the workbook counts its days from 1904. */
export async function checksOf(engine: Engine, sheet: string): Promise<{ checks: Check[]; from1904: boolean }> {
  const { written, from1904 } = await sheetWritten(engine, sheet);
  return { checks: checksIn(written, from1904), from1904 };
}

/** What a rule asks, in a line of the list. */
export function saidOfCheck({ kind, compare, values: [one, other] }: Check): string {
  const name = t(kindWords[kind]);
  if (kind === "any") return name;
  if (!compared(kind)) return t("check.saidOf", { kind: name, what: one });
  return t("check.saidOf", { kind: name, what: compare === "between" || compare === "notBetween" ? t(compare === "between" ? "check.saidBetween" : "check.saidNotBetween", { one, other })
    : t("check.saidThan", { compare: t(compareWords[compare]), value: one }) });
}
