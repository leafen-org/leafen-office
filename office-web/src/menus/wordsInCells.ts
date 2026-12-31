// The items a new drop-down begins with: what the cells it is to be over have in them already, each once, so that none
// of them is wrong by the rule made for it. A day is as its cell shows it, and any other number as it is.
import { together, type Call } from "../engineCalls";
import { rangeOf, type Cell, type Range } from "./sheetCells";
import { ofDay } from "./sheetRules";
import { mostWords } from "./sheetValidation";
import { letters } from "./sheetPlaces";

type Engine = (command: string, params?: object) => Promise<unknown>;
type Book = { sheets?: { name: string; usedRange?: string | null }[]; activeSheet?: number };

/** The most cells read for it. */
const most = 100_000;
const named = ({ from, to }: Range) => `${letters(from[0])}${from[1]}:${letters(to[0])}${to[1]}`;

/** The words in the cells of a range of the sheet shown, a line to each; "" where they have none, or more than a file's list takes. A list has its commas between its items, so what has one in it is none. */
export async function wordsInCells(engine: Engine, range: string): Promise<string> {
  const { sheets = [], activeSheet = 0 } = ((await engine("document.inspect", {})) ?? {}) as Book;
  const { name: sheet, usedRange } = sheets[activeSheet] ?? {};
  if (!sheet || !usedRange) return "";
  const used = rangeOf(usedRange);
  const areas = range.split(",").flatMap((one): Range[] => {
    const { from, to } = rangeOf(one);
    const end: [number, number] = [Math.min(to[0], used.to[0]), Math.min(to[1], used.to[1])];
    return from[0] > end[0] || from[1] > end[1] ? [] : [{ from, to: end }];
  });
  if (areas.reduce((sum, { from, to }) => sum + (to[0] - from[0] + 1) * (to[1] - from[1] + 1), 0) > most) return "";
  const read = async (area: Range, formatted: boolean) =>
    ((await engine("sheet.read", { sheet, range: named(area), formatted })) as { values?: Cell[][] } | null)?.values ?? [];
  const seen = new Map<Cell, { cell: string; shown: string }>();
  for (const area of areas) {
    const [plain, shown] = await Promise.all([read(area, false), read(area, true)]);
    plain.forEach((row, r) => row.forEach((value, c) => {
      if (value === null || typeof value === "object" || seen.has(value)) return;
      seen.set(value, { cell: `${letters(area.from[0] + c)}${area.from[1] + r}`, shown: String(shown[r]?.[c] ?? value) });
    }));
    // More than fit already.
    if (seen.size > mostWords) return "";
  }
  const numbers = [...seen].filter(([value]) => typeof value === "number");
  const formats = (await together({ execute: engine }, numbers.map(([, { cell }]): Call => ["cell.get", { sheet, cell }]))) as ({ style?: { num_fmt?: string } } | null)[];
  const days = new Set(numbers.filter((_, n) => ofDay(formats[n]?.style?.num_fmt ?? "")).map(([value]) => value));
  // A number is told by the 15 digits a sheet reads one by: 0.1 + 0.2 is 0.3 in a list, and is found in it.
  const items = [...seen].map(([value, { shown }]) =>
    (typeof value === "boolean" || days.has(value) ? shown : String(typeof value === "number" ? Number(value.toPrecision(15)) : value)).trim());
  const words = [...new Set(items)].filter((item) => item && !/[,\r\n]/u.test(item));
  // Words that begin with = are cells to take the items from.
  if (words[0]?.startsWith("=")) words.push(words.shift()!);
  return words.join().length > mostWords || words[0]?.startsWith("=") ? "" : words.join("\n");
}
