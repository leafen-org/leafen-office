// What a file opened from File › New, or made of another file, asks to be done
// as it opens — a spreadsheet's New › Table, a table put in its first cell; one
// made of a file of rows, those rows put in it —, read from the page's address
// before the editor writes its own there.
const address = new URLSearchParams(window.location.search);
const asked = address.get("then");

/** What the page was opened to do first, once: "table", or null. */
let left: string | null = asked === "table" ? asked : null;
export function startWith(): string | null {
  const now = left;
  left = null;
  return now;
}

/** An editor's address, asking for the rows of a file to be put in the spreadsheet as it opens. */
export const withRows = (editor: string, from: string): string => `${editor}?then=rows&from=${encodeURIComponent(from)}`;

// Kept for the tab, by the file the page opened, till they are in: a page read again before that still puts them in.
let rows: string | null = asked === "rows" ? address.get("from") : null;
const keptAs = `leafen:office:rows-from:${/\/d\/([^/]+)\//u.exec(window.location.pathname)?.[1] ?? ""}`;

/** The file whose rows are still to be put in the spreadsheet opened, or null. */
export function rowsFrom(): string | null {
  try {
    if (rows) sessionStorage.setItem(keptAs, rows);
    return sessionStorage.getItem(keptAs);
  } catch {
    return rows;
  }
}

/** The rows are in, or can't be: they are put in no more. */
export function rowsDone(): void {
  rows = null;
  try {
    sessionStorage.removeItem(keptAs);
  } catch {
    // Nothing was kept.
  }
}
