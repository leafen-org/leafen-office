// What a workbook's cells hold, as the file says it: numbers, words, and
// what formulas came to — to compare two versions of it (showEdits.ts).
import { numberFormatsOf, type NumberFormat } from "./numberFormats";
import type { Numbered } from "./numberedFormats";
import { entriesOf, partOf } from "./zip";

const plain = (xml: string) =>
  xml.replace(/<[^>]*>/gu, "").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&quot;/gu, '"').replace(/&apos;/gu, "'").replace(/&#(\d+);/gu, (_, code: string) => String.fromCodePoint(Number(code))).replace(/&amp;/gu, "&");
const said = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];
const columnAt = (letters: string) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** What else a workbook says of its cells, each by its sheet's name: the rows hidden, and the format each number is shown in; whether it counts its days from 1904. The formats it names by a number alone are as `numbered` says. */
export type Beside = { hidden: Map<string, Set<number>>; formats: Map<string, Map<string, NumberFormat>>; from1904: boolean; numbered?: Numbered };
export const noneBeside = (numbered?: Numbered): Beside => ({ hidden: new Map(), formats: new Map(), from1904: false, numbered });

/** Each sheet's cells by its name: what each holds, by "row,column" from zero. `beside`, given, takes what else it says. */
export async function cellValues(bytes: Uint8Array, beside?: Beside): Promise<Map<string, Map<string, string>>> {
  const entries = new Map((entriesOf(bytes) ?? []).map((entry) => [entry.name, entry]));
  const part = async (path: string) => {
    const entry = entries.get(path);
    return entry ? new TextDecoder().decode(await partOf(bytes, entry)) : "";
  };
  // A reading beside the letters of a word (rPh) is no part of it.
  const strings = [...(await part("xl/sharedStrings.xml")).matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/gu)]
    .map(([, item]) => plain((item ?? "").replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/gu, "")));
  const targets = new Map([...(await part("xl/_rels/workbook.xml.rels")).matchAll(/<(?:\w+:)?Relationship\s[^>]*>/gu)].map(([tag]) => [said(tag, "Id"), said(tag, "Target") ?? ""]));
  const looks = beside ? numberFormatsOf(await part("xl/styles.xml"), plain, beside.numbered) : [];
  const book = await part("xl/workbook.xml");
  if (beside) beside.from1904 = /^(?:1|true)$/u.test(said(/<(?:\w+:)?workbookPr\b[^>]*>/u.exec(book)?.[0] ?? "", "date1904") ?? "");
  const sheets = new Map<string, Map<string, string>>();
  for (const [tag] of book.matchAll(/<(?:\w+:)?sheet\s[^>]*>/gu)) {
    const target = targets.get(/\s(?:\w+:)id="([^"]*)"/u.exec(tag)?.[1]) ?? "";
    const cells = new Map<string, string>();
    const unseen = new Set<number>();
    const formats = new Map<string, NumberFormat>();
    const name = plain(said(tag, "name") ?? "");
    sheets.set(name, cells);
    beside?.hidden.set(name, unseen);
    beside?.formats.set(name, formats);
    let row = -1;
    let column = -1;
    for (const [whole, what, inside] of (await part(target.startsWith("/") ? target.slice(1) : `xl/${target}`))
      .matchAll(/<(?:\w+:)?(row|c)\b(?:[^>"]|"[^"]*")*?(?:\/>|>(?:((?:(?!<\/?(?:\w+:)?(?:c|row)\b)[\s\S])*)<\/(?:\w+:)?c>)?)/gu)) {
      const open = whole.slice(0, whole.indexOf(">") + 1);
      const at = said(open, "r");
      if (what === "row") {
        row = at ? Number(at) - 1 : row + 1;
        if (beside && /^(?:1|true)$/u.test(said(open, "hidden") ?? "")) unseen.add(row);
        column = -1;
        continue;
      }
      column = at ? columnAt(/^[A-Z]+/u.exec(at)?.[0] ?? "A") : column + 1;
      const value = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/u.exec(inside ?? "")?.[1];
      const type = said(open, "t") ?? "n";
      const words = type === "s" ? strings[Number(value)] : type === "inlineStr" ? plain(inside ?? "") : plain(value ?? "");
      if (!words) continue;
      cells.set(`${row},${column}`, words);
      const look = type === "n" ? looks[Number(said(open, "s") ?? 0)] : undefined;
      if (look) formats.set(`${row},${column}`, look);
    }
  }
  return sheets;
}

/** The number cells of a sheet in a format the file names by a number alone, each by "row,column" from zero with that format as `numbered` says it. */
export async function numberedCells(bytes: Uint8Array, sheet: string, numbered: Numbered): Promise<[string, string][]> {
  const styles = (entriesOf(bytes) ?? []).find(({ name }) => name === "xl/styles.xml");
  if (!styles || !numberFormatsOf(new TextDecoder().decode(await partOf(bytes, styles)), plain, numbered).some((format) => format.numbered)) return [];
  const beside = noneBeside(numbered);
  await cellValues(bytes, beside);
  return [...(beside.formats.get(sheet) ?? [])].filter(([, format]) => format.numbered).map(([at, { code }]) => [at, code]);
}
