// A spreadsheet's File › Import: a file of the drive picked, or one of the
// person's computer, then where its data goes. A CSV or a tab-separated file's rows go in a new sheet, over the
// sheet shown, after its rows or from the cell chosen, split as asked and its
// text read as numbers, dates and formulas or kept as written. A workbook makes
// a new spreadsheet of itself, its sheets kept whole as they are; the engine
// can't copy a sheet in from another workbook with its formatting, so its
// sheets aren't put in this one. The window stays at work till the rows are in.
// Rows that would go past the sheet's last row or column aren't put in, and the
// person is told why.
import { readShownText } from "@leafen/shared-web/readText";
import { together, type Call } from "../engineCalls";
import { t } from "../i18n";
import { Said } from "../refusals";
import { place } from "./smartChips";
import type { Choice, DriveFile, Doing, Line } from "./types";
import { wordsRead } from "./wordsRead";
import type { FileChange, FileResource } from "../filesWire.generated";

const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const texts = ["text/csv", "text/tab-separated-values", "text/plain"];
/** What the files taken from the person's computer end in. */
const endings = [".xlsx", ".csv", ".tsv", ".tab", ".txt"];
/** A file picked, of the drive's or of the person's computer. */
type Named = Pick<DriveFile, "name" | "mimeType">;
const textual = (file: Named) => texts.includes(file.mimeType) || /\.(csv|tsv|tab|txt)$/iu.test(file.name);
/** A file's name without its ending, which a sheet of its rows is named. */
const stemOf = (name: string) => name.replace(/\.[^.]+$/u, "");
/** How long a sheet's name may be, as Excel counts it. */
const longestName = 31;
/**
 * A name a sheet may have by Excel's rules, none of those `taken`: `name` as far as it goes, "_" for a letter no sheet's
 * name has and after "History", which Excel keeps for a sheet of its own.
 */
export function sheetNameOf(name: string, taken: string[] = []): string {
  const had = new Set(taken.map((one) => one.toLowerCase()));
  const cut = (most: number) => {
    let kept = "";
    for (const letter of name.replace(/[\p{Cc}:\\/?*[\]]/gu, "_").replace(/^[\s']+/u, "")) {
      if (kept.length + letter.length > most) break;
      kept += letter;
    }
    return kept.replace(/[\s']+$/u, "").replace(/^history$/iu, "$&_") || "Sheet";
  };
  let named = cut(longestName);
  for (let n = 2; had.has(named.toLowerCase()); n += 1) named = `${cut(longestName - ` (${n})`.length)} (${n})`;
  return named;
}

/** The rows of a CSV, as RFC 4180 writes them: quoted fields may hold the separator, quotes doubled and line ends. */
export function rowsOf(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quoted) {
      if (letter === '"' && text[at + 1] === '"') (field += '"'), (at += 1);
      else if (letter === '"') quoted = false;
      else field += letter;
    } else if (letter === '"' && !field) quoted = true;
    else if (letter === separator) row.push(field), (field = "");
    else if (letter === "\n" || letter === "\r") {
      if (letter === "\r" && text[at + 1] === "\n") at += 1;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += letter;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows;
}

/** The separator found by itself: a tab where the first line has one, else a semicolon where it has more of them than commas. */
const detected = (text: string) => {
  const first = text.split(/\r?\n/u, 1)[0] ?? "";
  if (first.includes("\t")) return "\t";
  return (first.match(/;/gu)?.length ?? 0) > (first.match(/,/gu)?.length ?? 0) ? ";" : ",";
};
const cellOf = (row: number, column: number) => {
  let letters = "";
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `${letters}${row}`;
};

type Inspected = { activeSheet?: number; activeCell?: string; sheets?: { name: string; usedRange?: string }[] };

/** A sheet's last row and column, as Excel's: what would go past them has nowhere to go. */
const lastRow = 1_048_576;
const lastColumn = 16_384;

/** Puts the rows where the person chose, as the Import location says. */
async function putRows(doing: Doing, rows: string[][], where: string, name: string, parse: boolean) {
  // Counted a row at a time: a file has more rows than a call takes arguments.
  const wide = rows.reduce((most, row) => Math.max(most, row.length), 0);
  if (!rows.length || !wide) return;
  const at = ((await doing.run("document.inspect")) ?? {}) as Inspected;
  const { name: shown, usedRange } = at.sheets?.[at.activeSheet ?? 0] ?? {};
  const used = usedRange ?? "A1";
  let sheet = shown, start = "A1";
  // The sheet the rows go in is named: a new one refused leaves the one shown as it is.
  const calls: Call[] = [], after: Call[] = [];
  const names = at.sheets?.map((sheet) => sheet.name) ?? [];
  if (where === "newSheet") {
    sheet = sheetNameOf(name, names);
    calls.push(["home.insertSheet", { name: sheet, before: names.length }]);
  } else if (where === "replaceSheet") calls.push(["edit.clearContents", { range: used }]);
  else if (where === "append") start = cellOf(Number(/\d+$/u.exec(used)?.[0] ?? 0) + 1, 1);
  else if (where === "atCell") start = at.activeCell ?? "A1";
  // Said before anything is changed: none of the file goes in rather than the part of it that fits.
  const [column, row] = place(start);
  if (row + rows.length - 1 > lastRow || column + wide - 1 > lastColumn) {
    throw new Said(t("import.pastEnd", { rows: lastRow, columns: lastColumn }));
  }
  const values = rows.map((row) => [...row, ...Array<string>(wide - row.length).fill("")]);
  const read = parse ? await wordsRead({ execute: doing.run }) : {};
  if (where === "onlySheet" && name && names.length === 1) after.push(["sheet.rename", { sheet, name: sheetNameOf(name) }]);
  const answers = await together({ execute: doing.run }, [...calls, ["range.setValues", { sheet, range: start, values, parse, ...read }], ...after]);
  // The rows refused (and said so), the sheet they were to replace has what it had again.
  if (where === "replaceSheet" && answers.at(-1) === undefined && answers[0] !== undefined) await doing.run("edit.undo");
}

/**
 * The rows of a file of them, by its bytes, read and split as the window's first choices do, in a new spreadsheet's one
 * sheet, which is named after the file; one with something in it already stays as it is. Answers whether they were put in.
 */
export async function putInRows(doing: Doing, bytes: Uint8Array, name: string): Promise<boolean> {
  const at = ((await doing.run("document.inspect")) ?? {}) as Inspected;
  if ((at.sheets?.[at.activeSheet ?? 0]?.usedRange ?? "A1") !== "A1" || ((await doing.run("cell.get", { cell: "A1" })) as { input?: string } | undefined)?.input) return false;
  const { text } = readShownText(bytes);
  await putRows(doing, rowsOf(text, detected(text)), "onlySheet", stemOf(name), true);
  return true;
}

/** A new spreadsheet of the workbook picked, in the folder new files go to, opened beside: a copy of the drive's, or the computer's put in the drive. */
async function newSpreadsheet(file: DriveFile | File) {
  // Fetched as it is pressed: the menus are read where no drive is signed in to (scripts/command-coverage.mjs).
  const [{ openOwnPlaceLater }, { fetchSignedIn }, { answer, folderForNew, uploadFile }, { putInWith }] = await Promise.all([
    import("@leafen/shared-web/ownPlaces"), import("@leafen/shared-web/signedInRequests"), import("../api"), import("@leafen/shared-web/workbookLocale"),
  ]);
  const tab = openOwnPlaceLater();
  try {
    const folder = await folderForNew();
    const made = file instanceof File ? await uploadFile(file, folder, putInWith(file))
      : await answer<Pick<FileResource, "id">>(await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(file.id)}/copy?supportsAllDrives=true&fields=id`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: file.name, parents: [folder] } satisfies FileChange),
      }));
    tab.to(`/office/spreadsheets/d/${encodeURIComponent(made.id)}/edit`);
  } catch (error) {
    tab.no();
    throw error;
  }
}

const choices = (pairs: [string, Parameters<typeof t>[0]][]): Choice[] => pairs.map(([value, label]) => ({ value, label: t(label) }));

/** Asks where a file's data goes; `workbook` is what a workbook makes a new spreadsheet of. */
function asked(doing: Doing, file: Named, bytes: Uint8Array, workbook: DriveFile | File) {
  const told: [Parameters<typeof t>[0], string][] = [["import.file", file.name]];
  if (!textual(file)) {
    return doing.ask({
      title: "import.title", told, press: "import.do", waits: true,
      fields: [{ name: "where", label: "import.where", kind: "choice", value: "newSpreadsheet", choices: choices([["newSpreadsheet", "import.newSpreadsheet"]]) }],
      then: () => newSpreadsheet(workbook),
    });
  }
  // Its letters are told by its bytes, as the drive's preview tells them: a spreadsheet of Windows saves a CSV in its language's own.
  const { text } = readShownText(bytes);
  doing.ask({
    title: "import.title", told, press: "import.do", waits: true,
    fields: [
      { name: "where", label: "import.where", kind: "choice", value: "newSheet",
        choices: choices([["newSheet", "import.newSheet"], ["replaceSheet", "import.replaceSheet"], ["append", "import.append"], ["atCell", "import.atCell"]]) },
      { name: "separator", label: "import.separator", kind: "choice", value: "auto",
        choices: choices([["auto", "import.auto"], ["\t", "import.tab"], [",", "import.comma"], ["custom", "import.custom"]]) },
      { name: "custom", label: "import.customSeparator", optional: true, longest: 1 },
      { name: "parse", label: "import.parse", kind: "check", value: "true" },
    ],
    then: ({ where, separator, custom, parse }) => {
      const split = separator === "auto" ? detected(text) : separator === "custom" ? custom || "," : separator;
      return putRows(doing, rowsOf(text, split), where, stemOf(file.name), parse === "true");
    },
  });
}

/** File › Import. */
export const importLine: Line = {
  label: "import.line",
  do: (doing) => doing.driveFile?.([xlsx, ...texts], "import.title", (file, bytes) => asked(doing, file, bytes, file), {
    endings, then: (file, bytes) => asked(doing, { name: file.name, mimeType: file.type }, bytes, file),
  }),
};
