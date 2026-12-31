// The number formats a workbook names by their number alone and each region has its own of — an East Asian spreadsheet's
// dates among them —, as the Office Editor's package says them (its light-numbered-formats.js), for what the page makes
// of a workbook's cells itself: a version compared with another (showEdits.ts), an OpenDocument file (ods/odsOf.ts) and
// a published sheet's values (publishedBook.ts).
import { lightRegion } from "./menus/sheetLocale";

/** The format a number names in the region of the workbook open; undefined for one every spreadsheet has alike. */
export type Numbered = (id: number) => string | undefined;

/** Them of the package at `base`; none are known where it can't be asked. */
export async function numberedFormats(base: string | null): Promise<Numbered> {
  const said = base === null ? null : await (import(/* @vite-ignore */ new URL(`${base}light-numbered-formats.js`, window.location.origin).href) as
    Promise<{ numberedFormat: (id: number, region: { locale: string; date: string }) => string | undefined }>).catch(() => null);
  const region = lightRegion();
  return (id) => said?.numberedFormat(id, region);
}

/** A cell's format as a person writes it, of what the engine says: one of these has words with nothing in them around it there (the package's numbered-formats.js). */
export const asWritten = (code: string): string => (/^(?:""){3}/u.test(code) ? code.replace(/^(?:"")+/u, "").replace(/(?:"")+$/u, "") : code);
