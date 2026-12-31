// What is drawn to read (read.ts), printed: wherever it is read — the office, a version of a file, a page on the web, the
// drive's preview — and however it is asked for, a button of Leafen's or the browser's own menu, all of it is on paper
// and nothing of the screen round it: a document's and a Hangul file's pages and a deck's slides each whole on a sheet of
// its own, a sheet's cells as far as it uses them. What a screen draws only as it comes near is drawn as the browser says
// it is about to print, which gives no time; a screen's own button has it drawn first (`printRead`, shared-web printRead.ts).
import type { ReadToPrint } from "@leafen/shared-web/printRead";

/** What the light view draws a file with (light-sheet.js, light-deck-paper.js, light.js), as far as printing it goes. */
type Drawn = ReadToPrint & {
  sheetRead?: { drawUsed?: (atOnce?: boolean) => Promise<void>; drawOver?: () => Promise<void> };
  deckRead?: { ready: () => Promise<void>; now: () => HTMLElement; release: () => void };
  wordRead?: { ready?: () => Promise<void> };
};
/** What is read; "seen" are pages the server draws for one who may not take the file (seen.ts), which print as far as they are drawn. */
export type PaperKind = "docx" | "xlsx" | "pptx" | "hwp" | "seen";

// What is read and what holds it, alone, with nothing of the screen's: none of the rest is laid out, which would have a
// sheet of its own after the last page. Said weakly, so that what a file's maker keeps off paper stays off it (heldBack.ts).
const read = "[data-on-paper]";
const printed = `
@media screen {
  .deck-paper { position: fixed; inset-block-start: 0; left: -100000px; width: var(--slide-wide); visibility: hidden; }
  .deck-paper.whole { display: none; }
}
@media print {
  :where(html:has(${read}) body *:not(:has(${read}), ${read}, ${read} *)), :where(${read} .doc-margin) { display: none !important; }
  :where(:has(${read}), ${read}, ${read}.docx .docx-wrapper, ${read}.docx .fit) {
    display: block !important; position: static !important; float: none !important; width: auto !important; min-width: 0 !important; max-width: none !important;
    height: auto !important; min-height: 0 !important; max-height: none !important; margin: 0 !important; border: 0 !important; padding: 0 !important;
    overflow: visible !important; background: none !important; box-shadow: none !important; transform: none !important; zoom: 1 !important; contain: none !important;
    container-type: normal !important;
  }
  /* The file's own colours, which a browser leaves out of what it prints: white words on a dark ground were not there. */
  ${read}, ${read} * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  ${read}.docx section.docx { zoom: 1 !important; transform: none !important; margin: 0 !important; box-shadow: none !important; }
  ${read}.docx :is(section.docx + section.docx, .fit + .fit), ${read} .hwp-page + .hwp-page, .deck-paper > svg + svg { break-before: page; }
  /* The slides of a deck printed before are there a while. */
  .deck-paper:not(${read}) { display: none; }
  .deck-paper { color: #000; }
  .deck-paper > svg { display: block; width: 100%; height: auto; }
  ${read} .hwp-page { box-sizing: border-box; width: 100% !important; max-width: 100%; min-height: 0 !important; margin: 0 !important; border: 0; box-shadow: none !important; overflow: hidden; }
  /* A sheet is its cells, down to the last row with something in it or over it, as wide as the columns it uses. */
  ${read}.xlsx { page: cells; }
  ${read}.xlsx .grid { overflow: visible; }
  ${read}.xlsx .grid table { width: var(--used-wide) !important; zoom: 1 !important; }
  ${read}.xlsx .grid > .over { inset-block-start: 0; inset-inline-start: 0; zoom: 1 !important; }
  ${read}.xlsx :is(.formula, .note, .note-card, .past-used, .grid th, .grid col:first-child, .grid tbody tr:not(.under-things, :has(td > *), :has(~ tr td > *))) { display: none; }
}
@page cells { margin: 12mm; }
`;

const papers = new Set<string>();
const styles = (): HTMLElement => {
  const id = "leafen-read-on-paper";
  return document.getElementById(id) ?? document.head.appendChild(Object.assign(document.createElement("style"), { id, textContent: printed }));
};

/**
 * The name of a sheet of a size, given as a style says it: what is of that paper prints on a sheet of its own size, whatever
 * paper is chosen — a browser fits that sheet to the paper whole, where a page as wide as the paper lost its foot on one of
 * another shape. Where a browser doesn't take a sheet's size, what is past the paper goes on on the next.
 */
function paperOf(width: string, height: string): string {
  const paper = `read-${width}-${height}`.replace(/[^\w-]/gu, "_");
  if (papers.has(paper)) return paper;
  papers.add(paper);
  styles().append(`@page ${paper} { size: ${width} ${height}; margin: 0; }
@media print { html[data-paper="${paper}"], ${read} [data-paper="${paper}"] { page: ${paper}; } }
`);
  return paper;
}

/** Has a Hangul file's page print on a sheet of its own size: its drawing's proportion kept, so that its words stay over it, and a little under the sheet. */
export function onItsPaper(page: HTMLElement, drawing: SVGSVGElement): void {
  const { width, height } = drawing.viewBox.baseVal;
  if (!width || !height) return;
  const paper = paperOf(`${width}px`, `${height}px`);
  if (page.dataset.paper === paper) return;
  page.dataset.paper = paper;
  const rule = `${read} .hwp-page[data-paper="${paper}"] { width: ${width}px !important; aspect-ratio: ${width} / ${height - 1}; }`;
  if (!styles().textContent?.includes(rule)) styles().append(`@media print { ${rule} }\n`);
}

/** Has the columns a sheet's view is drawn with past those the sheet uses kept off its paper, which they had it drawn small for, and the empty rows its charts and pictures stand over on it. */
function usedAlone(root: HTMLElement): void {
  const table = root.querySelector<HTMLTableElement>(".grid table[data-columns]");
  if (!table) return;
  const used = Number(table.dataset.columns);
  let wide = 0;
  // The first is the rows' numbers'.
  table.querySelectorAll<HTMLElement>("col").forEach((column, at) => {
    column.classList.toggle("past-used", at > used);
    if (at && at <= used) wide += parseFloat(column.style.width) || 0;
  });
  for (const cell of table.querySelectorAll<HTMLElement>("td[data-c]")) cell.classList.toggle("past-used", Number(cell.dataset.c) >= used);
  table.style.setProperty("--used-wide", `${wide}px`);
  const foot = Math.max(0, ...[...root.querySelectorAll(".grid .over > .thing:not([hidden])")].map((thing) => thing.getBoundingClientRect().bottom));
  for (const row of foot ? table.tBodies[0]!.rows : []) row.classList.toggle("under-things", row.getBoundingClientRect().top < foot);
}

/**
 * What is read on this page, the last drawn last: where one lies over another, as a version over its file, it is what
 * prints. One that can't be read there but only seen (inert), as the head of a file in a message, prints with its page.
 */
const readHere = new Map<HTMLElement, { kind: PaperKind; drawAll?: () => void }>();
const shown = (): HTMLElement | undefined => {
  for (const root of readHere.keys()) if (!root.isConnected) readHere.delete(root);
  return [...readHere.keys()].reverse().find((root) => !root.closest("[inert]") && (root.checkVisibility?.() ?? !root.hidden));
};

/** Has what is drawn to read in `root` print whole, for as long as it is there; `drawAll` draws a Hangul file's pages that never came near, and `whole` is done once they are as they stay. */
export function printsWhole(root: HTMLElement, kind: PaperKind, drawAll?: () => void, whole?: () => Promise<void>): void {
  styles();
  readHere.delete(root);
  readHere.set(root, { kind, drawAll });
  const drawn = root as Drawn;
  drawn.printRead = async () => {
    drawAll?.();
    await whole?.();
    if (kind === "xlsx") await drawn.sheetRead?.drawUsed?.();
    if (kind === "pptx") await drawn.deckRead?.ready();
    if (kind === "docx") await drawn.wordRead?.ready?.();
  };
}

let deck: Drawn["deckRead"];
// What this module put on paper last: a page that reads with two packages has it twice (the drive's files/editors.ts), each for its own.
let onPaper: HTMLElement | null = null;
window.addEventListener("beforeprint", () => {
  if (onPaper) {
    onPaper.removeAttribute("data-on-paper");
    delete document.documentElement.dataset.paper;
    onPaper = null;
  }
  const root = shown() as Drawn | undefined;
  if (!root) return;
  const { kind, drawAll } = readHere.get(root)!;
  let paper: HTMLElement = root;
  drawAll?.();
  if (kind === "xlsx") {
    void root.sheetRead?.drawUsed?.(true);
    usedAlone(root);
  }
  if (kind === "docx") {
    for (const page of root.querySelectorAll<HTMLElement>("section.docx")) {
      const { width, minHeight } = page.style;
      if (width && minHeight) page.dataset.paper = paperOf(width, minHeight);
    }
  }
  if (kind === "pptx" && root.deckRead) {
    deck = root.deckRead;
    paper = deck.now();
    for (const slide of paper.querySelectorAll<SVGElement>(":scope > svg")) {
      const { width, height } = (slide.firstElementChild as SVGForeignObjectElement).attributes as unknown as Record<string, Attr>;
      slide.dataset.paper = paperOf(`${width.value}px`, `${height.value}px`);
    }
  }
  onPaper = paper;
  paper.setAttribute("data-on-paper", "");
  // What of the screen is before the first page, which prints nothing, is on its sheet, or that would have one of its own.
  const first = paper.querySelector<HTMLElement>("[data-paper]")?.dataset.paper;
  if (first) document.documentElement.dataset.paper = first;
});
window.addEventListener("afterprint", () => deck?.release());
/** How far down the window the pointer may last be seen as it leaves over its top, in pixels. */
const EDGE = 20;
// The browser's own menu is over the page: a deck's slides, and a sheet's charts, start to be drawn as the pointer leaves for it, to be whole when it prints.
document.documentElement.addEventListener("pointerleave", ({ clientY, pointerType }) => {
  if (pointerType !== "mouse" || clientY > EDGE) return;
  const root = shown() as Drawn | undefined;
  if (root && readHere.get(root)?.kind === "pptx") void root.deckRead?.ready();
  if (root && readHere.get(root)?.kind === "xlsx") void root.sheetRead?.drawOver?.();
});
