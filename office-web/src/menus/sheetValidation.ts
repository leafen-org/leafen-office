// A sheet's data validation as its side sheet has it (ValidationPanel.tsx). The engine tells of the rule of the cells
// chosen alone, in a window of its own, so the sheet's rules are read from the file it makes of the workbook
// (file.saveBytes); one written goes back by its command. A day and an hour are the numbers the file keeps them as: the
// engine takes 2026-01-02 for a subtraction.
import { t, type MessageKey } from "../i18n";
import { sheetWritten } from "./sheetFile";
import { areasOf, hasWords, isTextKind, textAsked, textFormula, textKinds, type TextKind } from "./textChecks";

type Engine = (command: string, params?: object) => Promise<unknown>;
/** The kinds a file has, and those of text, which it has as a formula (textChecks.ts). */
const inFiles = ["list", "whole", "decimal", "date", "time", "textLength", "custom", "any"] as const;
type InFile = (typeof inFiles)[number];
export type Kind = InFile | TextKind;
/** As they are chosen from. */
export const kinds: readonly Kind[] = ["list", ...textKinds, "whole", "decimal", "date", "time", "textLength", "custom", "any"];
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
  /** What it asks is told to no one who writes something else: as a file has it, and the engine's command has no word for (silentChecks.ts). */
  silent?: boolean;
};

export const kindWords: Record<Kind, MessageKey> = {
  list: "check.list", containsText: "rule.contains", notContainsText: "rule.notContains", textIs: "rule.textIs", email: "check.email", webAddress: "check.webAddress",
  whole: "check.whole", decimal: "check.decimal", date: "check.date", time: "check.time", textLength: "check.textLength", custom: "check.custom", any: "check.any",
};
export const compareWords: Record<Compare, MessageKey> = {
  between: "rule.between", notBetween: "rule.notBetween", equal: "rule.equal", notEqual: "rule.notEqual", greater: "rule.greater", less: "rule.less",
  greaterOrEqual: "rule.greaterOrEqual", lessOrEqual: "rule.lessOrEqual",
};
const ofFile: Record<string, Compare> = { greaterThan: "greater", lessThan: "less", greaterThanOrEqual: "greaterOrEqual", lessThanOrEqual: "lessOrEqual" };
export const operatorsInFile = Object.fromEntries(compares.map((one) => [one, Object.keys(ofFile).find((name) => ofFile[name] === one) ?? one])) as Record<Compare, string>;
export const compared = (kind: Kind) => !["list", "custom", "any"].includes(kind) && !isTextKind(kind);
/** How many values a rule asks. */
export const valuesOf = ({ kind, compare }: Pick<Check, "kind" | "compare">): 0 | 1 | 2 =>
  kind === "any" || (isTextKind(kind) && !hasWords(kind)) ? 0 : compared(kind) && (compare === "between" || compare === "notBetween") ? 2 : 1;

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
  if (isTextKind(kind)) return { told: words };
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

/** A rule as the engine's command takes it. */
export type Told = {
  range: string; type: InFile; operator?: Compare; formula1?: string; formula2?: string; ignoreBlank: boolean; dropdown: boolean;
  inputTitle: string; inputMessage: string; errorStyle: Wrong; errorTitle: string; errorMessage: string;
};
/** The command's parameters for a rule — for each area of one of text, whose formula is of its first cell —, or what it lacks. */
export function toldCheck(check: Check, from1904: boolean): { params: Told[] } | { lacks: MessageKey } {
  if (!check.range.trim()) return { lacks: "check.lacksRange" };
  const { kind } = check;
  if (isTextKind(kind)) {
    if (hasWords(kind) && !check.values[0].trim()) return { lacks: "check.lacksValue" };
    const each = areasOf(check.range).map((range) => ({ ...check, range, kind: "custom" as const, values: [`=${textFormula(kind, check.values[0], range)}`, ""] as [string, string] }));
    if (each.some(({ values }) => values[0].length > mostWords)) return { lacks: "check.longText" };
    return { params: each.flatMap((one) => { const told = toldCheck(one, from1904); return "params" in told ? told.params : []; }) };
  }
  const values = check.values.slice(0, valuesOf(check)).map((value) => toldValue(value, check.kind, from1904));
  for (const value of values) if ("lacks" in value) return value;
  const [formula1, formula2] = values.map((value) => ("told" in value ? value.told : ""));
  return { params: [{
    range: check.range, type: kind, ...(compared(check.kind) ? { operator: check.compare } : {}), ...(formula1 === undefined ? {} : { formula1 }), ...(formula2 === undefined ? {} : { formula2 }),
    ignoreBlank: check.blank, dropdown: check.arrow, inputTitle: check.hintTitle.trim(), inputMessage: check.hint.trim(), errorStyle: check.wrong, errorTitle: check.wrongTitle.trim(),
    errorMessage: check.wrongSays.trim(),
  }] };
}

/** Whether a rule's formula says the same of any cell: with no cell in it but by its fixed place. */
export const fixed = (value: string) => !value.startsWith("=") || !/(?:^|[^$A-Z\d])(?:[A-Z]{1,3}\$?\d|\$[A-Z]{1,3}\d)/iu.test(value.replace(/"[^"]*"/gu, ""));

/** Rules that tell no one, and those of text, each area of theirs a rule of its own as they were put there (silentChecks.ts, toldCheck), as the one they are. */
function joined(checks: Check[]): Check[] {
  const same = new Map<string, Check>();
  return checks.filter((check) => {
    if (!isTextKind(check.kind) && (!check.silent || !check.values.every(fixed))) return true;
    const key = JSON.stringify({ ...check, range: "" }), first = same.get(key);
    if (first) first.range += `,${check.range}`;
    else same.set(key, check);
    return !first;
  });
}

/** The rules a sheet's part has, those another program keeps apart for their lists of other sheets among them. Its rows, the most of it, aren't parsed. */
export function checksIn(written: string, from1904: boolean): Check[] {
  const rules = [...written.matchAll(/<(?:\w+:)?dataValidations\b.*?<\/(?:\w+:)?dataValidations>/gsu)].map(([one]) => one).join("");
  // A name begins with no digit: a time of day among a list's items isn't one, and as one no rule at all was read.
  const prefixes = new Set([...rules.matchAll(/[<\s]([A-Za-z_]\w*):\w/gu)].map(([, prefix]) => prefix).filter((prefix) => prefix !== "xml" && prefix !== "xmlns"));
  const named = (from: Element | Document, name: string) => [...from.getElementsByTagName("*")].filter((one) => one.localName === name);
  const read = new DOMParser().parseFromString(`<all ${[...prefixes].map((prefix) => `xmlns:${prefix}="${prefix}"`).join(" ")}>${rules}</all>`, "application/xml");
  return joined(named(read, "dataValidation").flatMap((one): Check[] => {
    const said = (name: string) => named(one, name)[0]?.textContent ?? "";
    const its = (name: string) => one.getAttribute(name) ?? "";
    const on = (name: string) => ["1", "true"].includes(its(name));
    const range = (its("sqref") || said("sqref")).trim().split(/\s+/u).join(",");
    const inFile = (inFiles as readonly string[]).includes(its("type")) ? (its("type") as InFile) : "any";
    const text = inFile === "custom" && range ? textAsked(said("formula1"), range) : null, kind = text?.kind ?? inFile;
    const [compare, wrong] = [its("operator") || "between", its("errorStyle")];
    return range ? [{
      range, kind, compare: ofFile[compare] ?? (compare as Compare),
      values: text ? [text.words, ""] : [shownValue(said("formula1"), kind, from1904), shownValue(said("formula2"), kind, from1904)],
      blank: on("allowBlank"), arrow: !on("showDropDown"), hintTitle: its("promptTitle"), hint: its("prompt"),
      wrong: wrong === "warning" || wrong === "information" ? wrong : "stop", wrongTitle: its("errorTitle"), wrongSays: its("error"),
      silent: !on("showErrorMessage"),
    }] : [];
  }));
}

/** The rules of the sheet named so, and whether the workbook counts its days from 1904. */
export async function checksOf(engine: Engine, sheet: string): Promise<{ checks: Check[]; from1904: boolean }> {
  const { written, from1904 } = await sheetWritten(engine, sheet);
  return { checks: checksIn(written, from1904), from1904 };
}

/** What a rule asks, in a line of the list. */
export function saidOfCheck({ kind, compare, values: [one, other] }: Check): string {
  const name = t(kindWords[kind]);
  if (kind === "any" || (isTextKind(kind) && !hasWords(kind))) return name;
  if (!compared(kind)) return t("check.saidOf", { kind: name, what: one });
  return t("check.saidOf", { kind: name, what: compare === "between" || compare === "notBetween" ? t(compare === "between" ? "check.saidBetween" : "check.saidNotBetween", { one, other })
    : t("check.saidThan", { compare: t(compareWords[compare]), value: one }) });
}
