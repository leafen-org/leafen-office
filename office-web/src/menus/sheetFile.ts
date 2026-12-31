// A sheet as the engine writes it in its file, for what it answers no question of (its data validation).
import { entriesOf, partOf } from "../zip";
import { firstTag, sheetsOf } from "./sheetShows";

type Engine = (command: string, params?: object) => Promise<unknown>;

/**
 * What the file has of the sheet named so as the workbook is now, and whether the workbook counts its days from 1904. It
 * is asked beside a person at work: a cell being typed in stays open as it is, which a file made without `draft` ends.
 */
export async function sheetWritten(engine: Engine, sheet: string): Promise<{ written: string; from1904: boolean }> {
  const { base64 = "" } = ((await engine("file.saveBytes", { format: "xlsx", draft: "keep" })) ?? {}) as { base64?: string };
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  const book = entriesOf(bytes)?.find(({ name }) => name === "xl/workbook.xml");
  const from1904 = book ? /\bdate1904="(1|true)"/u.test(await firstTag(bytes, book, "workbookPr", "sheets")) : false;
  const entry = (await sheetsOf(bytes)).find(({ name }) => name === sheet)?.entry;
  return { written: entry ? new TextDecoder().decode(await partOf(bytes, entry)) : "", from1904 };
}
