// What changed in a version against the one before it, marked on the version
// as the history draws it (read.ts): words put in over their author's
// colour, words taken out struck through where they were, and a workbook's
// changed cells filled, each telling what it held, between them the rows
// nothing changed in folded into a line that counts them. The light view draws
// slides and cells as they come near, so those are marked as they are drawn;
// a Hangul file's pages are drawn again with the marks (hangulEdits.ts).
import { sameSheet } from "@leafen/shared-web/sameSheet";
import { cellValues } from "./cellValues";
import { deckEdits, type NoteLine } from "./deckEdits";
import { showSlide } from "./deckParts";
import { editsOf, type Edit } from "./edits";
import { t } from "./i18n";
import { inHangul } from "./hangulEdits";
import { readInLight } from "./read";
import { cellsChanged } from "./tableMatch";
import "./show-edits.css";

export type Shown = {
  /** How many places changed. */
  count: number;
  /** Brings one of them into view, as the arrows beside the count do. */
  go: (at: number) => void;
  /** A workbook's: draws the rows nothing changed in, or folds them. */
  rows?: (all: boolean) => Promise<void>;
  /** A presentation's: the slides something changed in, and each slide's speaker notes with what changed in them. */
  deck?: { slides: ReadonlySet<number>; notes: NoteLine[][] };
  /** A Hangul file's: draws every page with its marks, to print them. */
  drawAll?: () => void;
};

export type Version = { bytes: Uint8Array; into: HTMLElement; sheets: HTMLElement };

/**
 * Marks what changed. A file's first version has none before it: a workbook's counts each sheet's cells as put in at once,
 * and marks none; another's is null.
 */
export async function showEdits(kind: string, base: string, name: string, language: string, now: Version, before: Uint8Array | null): Promise<Shown | null> {
  if (kind === "xlsx") return inWorkbook(now, before);
  if (!before) return null;
  if (kind === "docx") return inDocument(base, name, language, now, before);
  if (kind === "pptx") return inSlides(now, before);
  return inHangul(base, now, before);
}

/** Wraps a paragraph's words that came in marks, and puts those that went where they were. */
function mark(paragraph: HTMLElement, edit: Edit): HTMLElement | null {
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  let at = 0;
  let within = 0;
  let first: HTMLElement | null = null;
  const marked = (how: string, text: string) => {
    const span = Object.assign(document.createElement("span"), { className: `edit-${how}`, textContent: text });
    first ??= span;
    return span;
  };
  for (const { how, text } of edit.pieces) {
    if (how === "removed") {
      const gone = marked("removed", text);
      const here = texts[at];
      if (!here) paragraph.append(gone);
      else if (within === 0) here.before(gone);
      else {
        const rest = here.splitText(within);
        texts.splice(at + 1, 0, rest);
        rest.before(gone);
        at++;
        within = 0;
      }
      continue;
    }
    for (let left = text.length; left > 0 && texts[at];) {
      const here = texts[at];
      const take = Math.min(left, here.data.length - within);
      if (how === "added" && take > 0) {
        const part = within ? here.splitText(within) : here;
        const rest = part.data.length > take ? part.splitText(take) : null;
        const span = marked("added", "");
        part.before(span);
        span.append(part);
        texts.splice(at, 1, ...(within ? [here] : []), part, ...(rest ? [rest] : []));
        at += within ? 2 : 1;
        within = 0;
      } else if (within + take < here.data.length) within += take;
      else (at++, (within = 0));
      left -= take;
    }
  }
  return first;
}

const goTo = (places: () => (HTMLElement | null)[]) => (at: number) => {
  const all = places();
  for (const place of all) place?.classList.remove("edit-here");
  all[at]?.classList.add("edit-here");
  all[at]?.scrollIntoView({ block: "center", behavior: "smooth" });
};

/** What the light view answers of a document it drew: `whole` has its paragraphs as the file has them while something reads them, where a page ends in one. */
type WordRead = { wordRead?: { whole: <Done>(run: () => Done) => Done } };
const whole = <Done>(root: HTMLElement & WordRead, run: () => Done): Done => (root.wordRead ? root.wordRead.whole(run) : run());

/** A Word file: both versions drawn, paragraph against paragraph. */
async function inDocument(base: string, name: string, language: string, now: Version, before: Uint8Array): Promise<Shown> {
  const older = document.createElement("main");
  older.className = "light edit-unseen";
  now.into.after(older);
  let was: Was;
  try {
    await readInLight(base, "docx", before, name, language, older, document.createElement("nav"));
    was = whole(older, () => {
      const all = paragraphs(older);
      return { old: all.map((one) => one.textContent ?? ""), oldBoxes: boxesOf(older, all), looks: all.map((one) => one.className) };
    });
  } finally {
    older.remove();
  }
  const places = whole(now.into, () => markedIn(now.into, was));
  return { count: places.length, go: goTo(() => places) };
}

/** The paragraphs of the version before: their words, the boxes they are in, and the styles they are drawn by. */
type Was = { old: string[]; oldBoxes: string[]; looks: string[] };

/** Marks in a document drawn what it has another way than the one before it. */
function markedIn(into: HTMLElement, { old, oldBoxes, looks }: Was): (HTMLElement | null)[] {
  const here = paragraphs(into);
  const boxes = boxesOf(into, here);
  const places: (HTMLElement | null)[] = [];
  // Several gone one after another are put by the same paragraph: each after the one before it, as they stood.
  const lastBy = new Map<Element, HTMLElement>();
  const putAfter = (by: Element | undefined, gone: HTMLElement) => {
    if (!by) return;
    (lastBy.get(by) ?? by).after(gone);
    lastBy.set(by, gone);
  };
  // A style is drawn by its class, named for it in both versions.
  const drawnAs = new Set(here.map((one) => one.className)), styles = [...into.querySelectorAll("style")].map((one) => one.textContent).join("\n");
  const draws = (look: string) => drawnAs.has(look) || (look !== "" && look.split(" ").every((name) => styles.includes(`.${name}`)));
  for (const edit of editsOf(old, here.map((one) => one.textContent ?? ""), { before: oldBoxes, now: boxes })) {
    const beside = here[edit.to];
    if (!edit.gone) places.push(beside ? mark(beside, edit) : null);
    else {
      // One gone of the body, or of a cell no longer there, by a cell of a table goes by the table instead.
      const table = beside && edit.box !== boxes[edit.to] ? outermostTable(beside) : null;
      const by = table ?? beside;
      const gone = document.createElement("p");
      // In the style it had, where the version still draws one so; else as what it stands by.
      const own = looks[edit.from ?? -1] ?? "";
      gone.className = draws(own) ? own : ((table ? here.find((one) => !one.closest("td, th")) : beside)?.className ?? here.at(-1)?.className ?? "");
      gone.append(Object.assign(document.createElement("span"), { className: "edit-removed", textContent: edit.pieces[0].text }));
      if (by && !edit.after) by.before(gone);
      else putAfter(by ?? here.at(-1), gone);
      places.push(gone);
    }
  }
  return places;
}

/** A document's paragraphs with words, and a table's cell with none by its first: what was in a cell emptied is told in it. */
const paragraphs = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("section.docx p")].filter((one) => {
  const cell = one.closest("td, th");
  return Boolean(one.textContent?.trim()) || (cell !== null && !cell.textContent?.trim() && cell.querySelector("p") === one);
});

/** The table a paragraph is in that no other table holds. */
function outermostTable(paragraph: HTMLElement): HTMLElement | null {
  let table = paragraph.closest("table");
  for (let outer = table?.parentElement?.closest("table"); outer; outer = outer.parentElement?.closest("table")) table = outer;
  return table;
}

/** The table's cell each paragraph is in — the table's place among the document's, its row's, the cell's — or "" for the body. */
function boxesOf(root: HTMLElement, all: HTMLElement[]): string[] {
  const tables = [...root.querySelectorAll("section.docx table")];
  return all.map((one) => {
    const cell = one.closest<HTMLTableCellElement>("td, th");
    const row = cell?.parentElement;
    return cell && row instanceof HTMLTableRowElement ? `${tables.indexOf(cell.closest("table")!)}:${row.rowIndex}:${cell.cellIndex}` : "";
  });
}

/** The innermost element around each text of a slide that holds all of a paragraph's. */
function paragraphOf(slide: HTMLElement, text: string): HTMLElement | null {
  const plain = (words: string | null) => (words ?? "").replace(/\s+/gu, " ").trim();
  const wanted = plain(text);
  const around = [...slide.querySelectorAll<HTMLElement>("*")].filter((one) => !one.querySelector(".edit-added, .edit-removed") && plain(one.textContent) === wanted);
  return around.at(-1) ?? null;
}

/** A presentation: what changed from the files (deckEdits.ts), the words marked on each slide as it is drawn; its notes' are marked beside it (VersionDeck.tsx). */
async function inSlides(now: Version, before: Uint8Array): Promise<Shown> {
  const { places, notes } = await deckEdits(before, now.bytes);
  const marks: (HTMLElement | null)[] = places.map(() => null);
  const slideOf = (at: number) => now.into.querySelector<HTMLElement>(`[data-slide-index="${places[at]?.slide}"]`);
  // The place the arrows came to: edged round where its words are, else its slide; not the one after a slide taken out.
  let here = -1;
  // A slide larger than its room is brought to the words, once they are drawn.
  let coming = false;
  const reach = () => {
    const mark = coming && marks[here]?.isConnected ? marks[here] : null;
    if (!mark) return;
    coming = false;
    const [place, room] = [mark.getBoundingClientRect(), now.into.getBoundingClientRect()];
    if (place.top < room.top || place.bottom > room.bottom || place.left < room.left || place.right > room.right) mark.scrollIntoView({ block: "center", inline: "center" });
  };
  const edge = () => {
    const to = here < 0 || places[here].notes || places[here].cut ? null : marks[here]?.isConnected ? marks[here] : slideOf(here);
    for (const one of now.into.querySelectorAll(".edit-here")) if (one !== to) one.classList.remove("edit-here");
    to?.classList.add("edit-here");
  };
  const dress = () => {
    places.forEach(({ words }, at) => {
      if (!words || words.edit.gone || marks[at]?.isConnected) return;
      const slide = slideOf(at);
      const found = slide && paragraphOf(slide, words.text);
      if (!found) return;
      marks[at] = mark(found, words.edit);
    });
    // A slide drawn again stands without it.
    edge();
    reach();
  };
  let planned = 0;
  new MutationObserver(() => {
    window.clearTimeout(planned);
    planned = window.setTimeout(dress, 120);
  }).observe(now.into, { childList: true, subtree: true });
  dress();
  const go = (at: number) => {
    here = at;
    showSlide(now.into, places[at].slide);
    edge();
    coming = true;
    reach();
  };
  return { count: places.length, go, deck: { slides: new Set(places.flatMap(({ slide, cut }) => (cut ? [] : [slide]))), notes } };
}

/** What the light view answers of a workbook it drew (light-sheet.js): a cell drawn however far it is, and its sheets folded to some of their rows. */
type SheetRead = {
  sheetRead?: { reach?: (row: number, column: number) => HTMLElement | null; cell?: (row: number, column: number) => HTMLElement | null };
  bookRead?: { fold?: (kept: Map<string, number[]> | null, words: (count: number) => string) => Promise<void> };
};

/** Cells changed together: from one to another, rows and columns from zero. */
export type Block = { top: number; left: number; bottom: number; right: number };

/**
 * The cells changed, counted a block each: those side by side in a row, and with them the same columns of the rows
 * right under it; by their first rows and columns.
 */
export function blocksOf(cells: Iterable<string>): Block[] {
  const rows = new Map<number, number[]>();
  for (const at of cells) {
    const [row, column] = at.split(",").map(Number);
    const columns = rows.get(row);
    if (columns) columns.push(column);
    else rows.set(row, [column]);
  }
  const blocks: Block[] = [];
  // The blocks the row before ended with, by their columns.
  let above = new Map<string, Block>();
  for (const [row, columns] of [...rows].sort((one, other) => one[0] - other[0])) {
    const here = new Map<string, Block>();
    columns.sort((one, other) => one - other);
    for (let from = 0, to = 0; from < columns.length; from = to) {
      for (to = from + 1; to < columns.length && columns[to] === columns[to - 1] + 1; to++);
      const [left, right] = [columns[from], columns[to - 1]];
      let block = above.get(`${left}:${right}`);
      if (block?.bottom === row - 1) block.bottom = row;
      else blocks.push((block = { top: row, left, bottom: row, right }));
      here.set(`${left}:${right}`, block);
    }
    above = here;
  }
  return blocks.sort((one, other) => one.top - other.top || one.left - other.left);
}

/** A workbook: cell against cell of the sheets of the same name, the rows and columns put in or taken out paired first (tableMatch.ts), marked as they are drawn. */
async function inWorkbook(now: Version, before: Uint8Array | null): Promise<Shown | null> {
  const hidden = new Map<string, Set<number>>();
  const [old, next] = await Promise.all([before && cellValues(before), cellValues(now.bytes, hidden)]);
  const root = now.into as HTMLElement & SheetRead;
  const grid = root.querySelector<HTMLElement>(".grid");
  if (!grid) return null;
  const changed = new Map<string, Map<string, string>>();
  const blocks: (Block & { name: string })[] = [];
  const kept = new Map<string, number[]>();
  // A sheet hidden in the file has no tab, and isn't read here.
  const tabs = new Set([...now.sheets.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent ?? ""));
  // A sheet given another name is compared with what it was.
  const [were, are] = [[...(old?.keys() ?? [])], [...next.keys()]];
  for (const [name, cells] of next) {
    if (tabs.size && !tabs.has(name)) continue;
    if (!old) {
      const used = { name, top: 0, left: 0, bottom: -1, right: -1 };
      for (const at of cells.keys()) {
        const [row, column] = at.split(",").map(Number);
        used.bottom = Math.max(used.bottom, row);
        used.right = Math.max(used.right, column);
      }
      if (used.bottom < 0) continue;
      blocks.push(used);
      kept.set(name, Array.from({ length: used.bottom + 1 }, (_, row) => row));
      continue;
    }
    const of = cellsChanged(old.get(were[sameSheet({ name, names: are }, were)]) ?? new Map<string, string>(), cells);
    // What changed in a row hidden in the version is neither shown nor counted.
    const unseen = hidden.get(name);
    if (unseen?.size) for (const at of of.keys()) if (unseen.has(Number(at.split(",")[0]))) of.delete(at);
    if (!of.size) continue;
    changed.set(name, of);
    const own = blocksOf(of.keys());
    blocks.push(...own.map((block) => ({ name, ...block })));
    kept.set(name, own.flatMap(({ top, bottom }) => Array.from({ length: bottom - top + 1 }, (_, row) => top + row)));
  }
  root.toggleAttribute("data-first", !old);
  const shownName = () => now.sheets.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? "";
  // A sheet nothing changed in has no row to show where those are folded: it says so in its grid's place.
  const none = Object.assign(document.createElement("p"), { className: "edit-none", textContent: t("versions.sheetUnchanged"), hidden: true });
  grid.after(none);
  let folded = false;
  // The block the arrows came to, its edge drawn round all of it, on the cells drawn by now.
  let at: (Block & { name: string }) | null = null;
  const edges = ["edit-here", "edit-top", "edit-bottom", "edit-start", "edit-end"];
  const outline = () => {
    for (const cell of grid.querySelectorAll(".edit-here")) cell.classList.remove(...edges);
    if (!at || at.name !== shownName()) return;
    const { top, left, bottom, right } = at;
    const edge = (row: number, column: number, side: string) => root.sheetRead?.cell?.(row, column)?.classList.add("edit-here", side);
    for (let column = left; column <= right; column++) (edge(top, column, "edit-top"), edge(bottom, column, "edit-bottom"));
    for (let row = top; row <= bottom; row++) (edge(row, left, "edit-start"), edge(row, right, "edit-end"));
  };
  const dress = () => {
    const of = changed.get(shownName());
    none.hidden = !folded || kept.has(shownName());
    grid.hidden = !none.hidden;
    for (const cell of grid.querySelectorAll<HTMLElement>("td[data-r]")) {
      const was = of?.get(`${cell.dataset.r},${cell.dataset.c}`);
      cell.classList.toggle("edit-cell", was !== undefined);
      if (was !== undefined) cell.title = was;
    }
    outline();
  };
  let planned = 0;
  new MutationObserver(() => {
    window.cancelAnimationFrame(planned);
    planned = window.requestAnimationFrame(dress);
  }).observe(grid, { childList: true, subtree: true });
  dress();
  return {
    count: blocks.length,
    go(index) {
      at = blocks[index];
      const { name, top, left } = at;
      if (shownName() !== name) [...now.sheets.querySelectorAll<HTMLElement>('[role="tab"]')].find((one) => one.textContent === name)?.click();
      // The grid draws its rows as they come near: one further is drawn first.
      const cell = root.sheetRead?.reach?.(top, left);
      dress();
      cell?.scrollIntoView({ block: "center", inline: "center" });
    },
    // A package from before the Office Editor 1.0.88 folds none: every row is drawn, as it was.
    ...(root.bookRead?.fold && {
      async rows(all: boolean) {
        folded = !all;
        await root.bookRead!.fold!(folded ? kept : null, (count) => t("versions.rowsUnchanged", { count }));
        dress();
      },
    }),
  };
}
