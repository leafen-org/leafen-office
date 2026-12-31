// The number formats of a workbook's cells: whether two are one written two ways, to tell the cells whose number is
// shown another way in a version than in the one before it (tableMatch.ts), and what a number was shown as in one.
import { lightRegion } from "./menus/sheetLocale";
import type { Numbered } from "./numberedFormats";
import { formatOf } from "./ods/odsNumbers";

/** A cell format's number format: its number and code in the file, the code as every program's is spelled here, and whether the file names it by its number alone and each region has its own. */
export type NumberFormat = { id: number; code: string; spelled: string; numbered: boolean };

/** What a program that writes one of the formats named by number alone out says of it, where that isn't what formatOf does. */
const writtenOut: Record<number, string> = {
  5: '"$"#,##0_);("$"#,##0)', 6: '"$"#,##0_);[Red]("$"#,##0)', 7: '"$"#,##0.00_);("$"#,##0.00)', 8: '"$"#,##0.00_);[Red]("$"#,##0.00)',
  14: "m/d/yyyy", 22: "m/d/yyyy h:mm", 37: "#,##0_);(#,##0)", 38: "#,##0_);[Red](#,##0)", 39: "#,##0.00_);(#,##0.00)", 40: "#,##0.00_);[Red](#,##0.00)",
  41: '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)', 42: '_("$"* #,##0_);_("$"* (#,##0);_("$"* "-"_);_(@_)',
  43: '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)', 44: '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)', 47: "mm:ss.0",
};

const literal = /"([^"]*)"|\\(.)|[_*].|\[[^\]]*\]/gsu;

/** A currency's sign with the place it is of, which others write as any sign; and a place alone, but for what the system's own dates are asked for by. */
const [money, place] = [/^\[\$([^\]-]+)(?:-[\da-f]+)?\]$/iu, /^\[\$-(?!f[48]00\])[\da-f]{1,4}\]$/iu];
/** What a place says in its own words: the months' names, the days' and their halves', and an era's years. */
const named = /m{3}|d{3}|a{3}|am\/pm|a\/p|[gbe]/iu;

/**
 * A code as each program's comes to: one quotes a sign another puts a backslash before and a third writes bare, and
 * names a colour or a day's part in capitals; one says of what place a currency or a date is, where nothing in it is that
 * place's, and that words are shown as they are. A sign that would say something of the number keeps its backslash, but a
 * stroke or a full stop in a date, which has no fraction to part.
 */
export function spelledAlike(code: string): string {
  const bare = code.replace(literal, "");
  const says = /[0#?]/u.test(bare.replace(/s\.0+/giu, "")) ? /[0#?.,%@*_\\"[\];/a-z]/iu : /[0#?,%@*_\\"[\];a-z]/iu;
  let spelled = "", past = 0;
  for (const found of code.matchAll(literal)) {
    const [whole, quoted, escaped] = found, words = quoted ?? escaped ?? money.exec(whole)?.[1] ?? (place.test(whole) && !named.test(bare) ? "" : undefined);
    spelled += code.slice(past, found.index).toLowerCase();
    spelled += words === undefined ? whole.toLowerCase() : [...words].map((sign) => (says.test(sign) ? `\\${sign}` : sign)).join("");
    past = found.index + whole.length;
  }
  return (spelled + code.slice(past).toLowerCase()).replace(/;@$/u, "") || "general";
}

const said = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];

/** The number format of each of a workbook's cell formats, in their order, by its styles' part; `plain` reads what an attribute says, and `numbered` the formats named by a number alone. */
export function numberFormatsOf(styles: string, plain: (xml: string) => string, numbered: Numbered = () => undefined): NumberFormat[] {
  const codes = new Map([...styles.matchAll(/<(?:\w+:)?numFmt\s[^>]*>/gu)].map(([tag]) => [Number(said(tag, "numFmtId")), plain(said(tag, "formatCode") ?? "")]));
  const known = new Map<number, NumberFormat>();
  return [...(/<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/u.exec(styles)?.[0] ?? "").matchAll(/<(?:\w+:)?xf\b[^>]*>/gu)].map(([tag]) => {
    const id = Number(said(tag, "numFmtId") ?? 0);
    const had = known.get(id);
    if (had) return had;
    const own = codes.has(id) ? undefined : numbered(id);
    const code = codes.get(id) ?? own ?? writtenOut[id] ?? formatOf(id, null);
    const format = { id, code, spelled: spelledAlike(code), numbered: own !== undefined };
    known.set(id, format);
    return format;
  });
}

type Words = { numberWords?: (XLSX: unknown, format: string, number: number, date1904?: boolean, region?: { locale: string; date: string }) => string };

/** Says a cell's number as the light view of the package at `base` shows it in a format; as the file has it where the view can't be asked. */
export async function numbersSaid(base: string, from1904: boolean): Promise<(value: string, format: NumberFormat) => string> {
  const words = (await import(/* @vite-ignore */ new URL(`${base}light-number-words.js`, window.location.origin).href).catch(() => ({}))) as Words;
  const region = lightRegion();
  // The short date, and the one with the time, are as the region writes a day.
  const own: Record<number, string> = { 14: region.date, 22: `${region.date} h:mm` };
  return (value, { id, code }) => {
    const { XLSX } = window as { XLSX?: unknown };
    if (!XLSX || !words.numberWords || !Number.isFinite(Number(value))) return value;
    return words.numberWords(XLSX, own[id] ?? (/^general$/iu.test(code) ? "" : code), Number(value), from1904, region);
  };
}
