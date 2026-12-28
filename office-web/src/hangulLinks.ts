// The links of a Hangul file only read (read.ts drawPages): rhwp draws their words and says where the file has them, so
// each one a page may follow (mayDraw.ts), or that leads to a bookmark of the file, is laid over its words, in the page's
// drawing over the canvas, which is there for its links (shared-web hangulWords.js). Asked for once the first page is
// seen, and only of a file that has any.
import { besideWhatIsRead, leadsOut } from "./mayDraw";

/** What rhwp says of a file's fields and of where some words of it stand, as JSON. */
export type HangulLinked = {
  getFieldList?: () => string;
  getBookmarks?: () => string;
  getCursorRect?: (section: number, paragraph: number, at: number) => string;
  getCursorRectByPath?: (section: number, paragraph: number, path: string, at: number) => string;
  getSelectionRects?: (section: number, paragraph: number, start: number, endParagraph: number, end: number) => string;
  getSelectionRectsInCellByPath?: (section: number, paragraph: number, path: string, startParagraph: number, start: number, endParagraph: number, end: number) => string;
};
type Field = {
  fieldType: string; command?: string; startCharIdx: number; endCharIdx: number;
  location: { sectionIndex: number; paraIndex: number; path?: { controlIndex: number; cellIndex: number; paraIndex: number }[] };
};
type Rect = { pageIndex: number; x: number; y: number; width: number; height: number };
type Bookmark = { name: string; start: number; place: { section: number; para: number; cellPath: [control: number, cell: number, paragraph: number][] } };
/** Where a bookmark stands: its page, and how far down it. */
export type HangulPlace = { page: number; down: number };
/** A link over its words: to an address, or to a place in the file (`place`). */
export type HangulLink = Rect & { to: string; place?: HangulPlace };

/** The address of a link's command: up to its first ; that isn't written \;, each letter after a \ as it is. */
const addressOf = (command: string): string => (/^(?:\\.|[^\\;])*/su.exec(command)?.[0] ?? "").replace(/\\(.)/gsu, "$1").trim();

/** The place in the file an address leads to, #name or ?name as a file writes a bookmark's; undefined for one to none. */
function placeOf(doc: HangulLinked, address: string): HangulPlace | undefined {
  if (!/^[#?]./su.test(address)) return undefined;
  try {
    const name = address.slice(1);
    const found = (JSON.parse(doc.getBookmarks?.() ?? "[]") as Bookmark[]).find((one) => one.name === name || one.name === unescaped(name));
    if (!found) return undefined;
    const { start, place: { section, para, cellPath } } = found;
    const cells = JSON.stringify(cellPath.map(([controlIndex, cellIndex, cellParaIndex]) => ({ controlIndex, cellIndex, cellParaIndex })));
    const said = cellPath.length ? doc.getCursorRectByPath?.(section, para, cells, start) : doc.getCursorRect?.(section, para, start);
    const { pageIndex, y } = JSON.parse(said ?? "") as Rect;
    return { page: pageIndex, down: y };
  } catch {
    return undefined;
  }
}

const unescaped = (name: string): string => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** Where the links a page may follow stand, page by page. */
export function hangulLinks(doc: HangulLinked): Map<number, HangulLink[]> {
  const links = new Map<number, HangulLink[]>();
  let fields: Field[] = [];
  try {
    fields = JSON.parse(doc.getFieldList?.() ?? "[]") as Field[];
  } catch {
    return links;
  }
  for (const { fieldType, command = "", startCharIdx: from, endCharIdx: to, location: { sectionIndex: section, paraIndex: paragraph, path } } of fields) {
    const address = fieldType === "hyperlink" ? addressOf(command) : "";
    const place = leadsOut(address) ? undefined : placeOf(doc, address);
    if (!place && !leadsOut(address)) continue;
    try {
      const inCell = path?.at(-1);
      const cells = JSON.stringify(path?.map(({ controlIndex, cellIndex, paraIndex }) => ({ controlIndex, cellIndex, cellParaIndex: paraIndex })));
      const said = inCell ? doc.getSelectionRectsInCellByPath?.(section, paragraph, cells, inCell.paraIndex, from, inCell.paraIndex, to)
        : doc.getSelectionRects?.(section, paragraph, from, paragraph, to);
      for (const rect of JSON.parse(said ?? "[]") as Rect[]) links.set(rect.pageIndex, [...(links.get(rect.pageIndex) ?? []), { ...rect, to: address, place }]);
    } catch {
      // Words rhwp doesn't say the place of (in a note) stay words.
    }
  }
  return links;
}

/** Lays a page's links over its words, in its drawing, which then stands over the boxes the words are picked in; `go` shows a place in the file. */
export function layLinks(drawing: SVGSVGElement, links: HangulLink[], go: (place: HangulPlace) => void): void {
  const made = (name: string, what: Record<string, string>) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(what)) element.setAttribute(key, value);
    return element;
  };
  for (const { x, y, width, height, to, place } of links) {
    const link = made("a", { href: place ? `#${to.slice(1)}` : to, "aria-label": place ? to.slice(1) : to });
    if (place) link.addEventListener("click", (event) => (event.preventDefault(), go(place)));
    else besideWhatIsRead(link);
    link.append(made("rect", { x: String(x), y: String(y), width: String(width), height: String(height), fill: "transparent" }));
    drawing.append(link);
  }
  if (links.length) drawing.style.zIndex = "1";
}
