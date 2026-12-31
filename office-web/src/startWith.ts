// What a file opened from File › New, or made of another file, asks to be done
// as it opens — a spreadsheet's New › Table, a table put in its first cell; one
// made of a file of rows, those rows put in it. The page's address asks it once:
// it is taken off there and kept for the tab, by the file the page opened, till
// it is done and the drive has it. A page read again before that still does it;
// one read again later, or an address copied elsewhere, asks nothing.
import "./engineAddress";

type Asked = { then: string; from: string };

const keptAs = `leafen:office:then:${/\/d\/([^/]+)\//u.exec(window.location.pathname)?.[1] ?? ""}`;

function read(): Asked | null {
  const { pathname, search, hash } = window.location, address = new URLSearchParams(search);
  const [then, from] = ["then", "from"].map((name) => address.get(name) ?? "");
  const asked = then ? { then, from } : null;
  try {
    if (asked) {
      sessionStorage.setItem(keptAs, JSON.stringify(asked));
      address.delete("then");
      address.delete("from");
      window.history.replaceState(window.history.state, "", `${pathname}${address.size ? `?${address}` : ""}${hash}`);
    }
    return JSON.parse(sessionStorage.getItem(keptAs) ?? "null") as Asked | null;
  } catch {
    // Kept nowhere, it stays on the address.
    return asked;
  }
}
const asked = read();

/** What the page was opened to do first, once: "table", or null. */
let left = asked?.then === "table";
export function startWith(): string | null {
  const now = left;
  left = false;
  return now ? "table" : null;
}

/** An editor's address, asking for the rows of a file to be put in the spreadsheet as it opens. */
export const withRows = (editor: string, from: string): string => `${editor}?then=rows&from=${encodeURIComponent(from)}`;

/** The file whose rows are still to be put in the spreadsheet opened, or null. */
export const rowsFrom = (): string | null => (asked?.then === "rows" ? asked.from : null);

/** Whether the page was opened to do any of it. */
export const askedOnOpening = asked !== null;

/** It is done and kept, or can't be: a page read again does it no more. */
export function askedDone(): void {
  try {
    sessionStorage.removeItem(keptAs);
  } catch {
    // Nothing was kept.
  }
}
