// What is read, drawn again in the place of what was — a newer version of the file (readingFollows.ts): what was drawn stays
// before the person till what comes in its place is drawn, and they are left where they were in it, at the same height of the
// same page or slide, or at the same cells of the same sheet, with the cells they chose.
import { sameSheet } from "@leafen/shared-web/sameSheet";
import { lettersOf } from "./columnLetters";

type Cell = { r: number; c: number };
/** What is drawn to read, as what drew it is asked for more of it (the light view's light-sheet.js). */
type Drawn = HTMLElement & {
  sheetRead?: { chosen?: () => Cell | null; range?: () => (Cell & { to: Cell }) | null; reach?: (r: number, c: number) => HTMLElement | null };
  bookRead?: { go: (ref: string) => boolean };
};

/** What each drawing calls a page: Word's, PowerPoint's, Hangul's, and one the server draws. */
const PAGES = "section.docx, .hwp-page, [data-slide-index], .seen-page";
/** What stands in a document read that isn't its drawing's: the cards beside its page (ReadingMargin.tsx) and what marks its comments (partComments.tsx), which the screen puts beside the new one itself. */
const BESIDE = ".doc-margin, .part-comments";
/** How long what was drawn stays at most over what is drawn in its place, and the place is kept as that is laid out. */
const settles = 3_000;
/** How long what is drawn stays as it is laid out before it is seen: a deck's slides are laid out twice. */
const stands = 120;
/** How long words selected in it are left at most before it is drawn again, which lets go of them. */
const handsOff = 10_000;

const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const frame = () => new Promise<void>((done) => window.requestAnimationFrame(() => done()));
const gridOf = (root: HTMLElement) => root.querySelector<HTMLElement>(".grid");
const tabNow = (tabs: HTMLElement | null) => tabs?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.textContent ?? null;
const tabsOf = (tabs: HTMLElement | null) => [...(tabs?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
const namesOf = (tabs: HTMLElement[]) => tabs.map((tab) => tab.textContent ?? "");

/** What scrolls what is drawn: itself, or, in the drive's preview, what stands around it. */
function scrollerOf(root: HTMLElement): HTMLElement {
  for (let at: HTMLElement | null = root; at; at = at.parentElement) if (/auto|scroll/u.test(getComputedStyle(at).overflowY)) return at;
  return root;
}

/** The first of the things standing one under another that ends below a line. */
function firstBelow<T extends Element>(all: ArrayLike<T>, line: number): number {
  let [low, high] = [0, all.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (all[middle].getBoundingClientRect().bottom > line) high = middle;
    else low = middle + 1;
  }
  return low;
}

const offIn = (grid: HTMLElement, cell: HTMLElement): [number, number] => {
  const [box, at] = [grid.getBoundingClientRect(), cell.getBoundingClientRect()];
  return [at.left - box.left, at.top - box.top];
};

/** The first cell a sheet shows some of, past its letters and numbers, and how far from the grid's corner it stands. */
function cellShown(grid: HTMLElement): (Cell & { off: [number, number] }) | null {
  const head = grid.querySelector("thead th")?.getBoundingClientRect();
  const rows = grid.querySelectorAll<HTMLTableRowElement>("tbody tr");
  const row = rows[firstBelow(rows, head?.bottom ?? grid.getBoundingClientRect().top)];
  const cells = [...(row?.querySelectorAll<HTMLElement>("td[data-r]") ?? [])];
  const cell = cells.find((one) => one.getBoundingClientRect().right > (head?.right ?? 0)) ?? cells[0];
  return cell ? { r: Number(cell.dataset.r), c: Number(cell.dataset.c), off: offIn(grid, cell) } : null;
}

/** Where the person is in what is drawn: how they are brought there in what is drawn in its place. */
function placeIn(root: Drawn, scroller: HTMLElement, tabs: HTMLElement | null): () => void {
  const [sheet, names] = [tabNow(tabs), namesOf(tabsOf(tabs))];
  const grid = gridOf(root);
  const top = scroller.getBoundingClientRect().top;
  const pages = root.querySelectorAll<HTMLElement>(PAGES);
  const page = firstBelow(pages, top);
  const at = pages[page]?.getBoundingClientRect();
  const into = at ? (top - at.top) / Math.max(1, at.height) : 0;
  const [across, down] = [scroller.scrollLeft, scroller.scrollTop];
  const [chosen, range, first] = grid ? [root.sheetRead?.chosen?.() ?? null, root.sheetRead?.range?.() ?? null, cellShown(grid)] : [null, null, null];
  const [left, under] = grid ? [grid.scrollLeft, grid.scrollTop] : [0, 0];
  return () => {
    let named = sheet ?? "";
    if (sheet !== null && tabNow(tabs) !== sheet) {
      const all = tabsOf(tabs);
      const tab = all[sameSheet({ name: sheet, names }, namesOf(all))];
      // Its sheet is gone: the first shows, from its top.
      if (!tab) return;
      named = tab.textContent ?? "";
      if (tabNow(tabs) !== named) tab.click();
    }
    const now = gridOf(root);
    if (now && grid) {
      const same = root.sheetRead?.chosen?.();
      const ref = ({ r, c }: Cell) => `${lettersOf(c)}${r + 1}`;
      const go = (cells: string) => root.bookRead?.go(`'${named.replace(/'/gu, "''")}'!${cells}`);
      if (range) go(`${ref(range)}:${ref(range.to)}`);
      else if (chosen && (same?.r !== chosen.r || same.c !== chosen.c)) go(ref(chosen));
      // A sheet is drawn only as far as it was scrolled; its rows may stand taller or lower above the one shown first now.
      const cell = first && root.sheetRead?.reach?.(first.r, first.c);
      now.scrollTo(left, under);
      if (!first || !cell) return;
      const [across, down] = offIn(now, cell);
      return now.scrollBy(across - first.off[0], down - first.off[1]);
    }
    const all = root.querySelectorAll<HTMLElement>(PAGES);
    const box = all[Math.min(page, all.length - 1)]?.getBoundingClientRect();
    if (!box) return;
    // At its very start it stays there, whatever is put before its first page.
    scroller.scrollTo(across, down <= 0 ? 0 : scroller.scrollTop + box.top - scroller.getBoundingClientRect().top + into * box.height);
  };
}

/** Whether a page that shows isn't drawn yet: a Hangul file's, a deck's and one of the server's are as they come near. */
function stillBlank(root: HTMLElement, scroller: HTMLElement): boolean {
  const { top, bottom } = scroller.getBoundingClientRect();
  return [...root.querySelectorAll<HTMLElement>(".hwp-page:not([data-drawn]), [data-slide-index]:empty, .seen-page:not([data-drawn=whole])")].some((page) => {
    const box = page.getBoundingClientRect();
    return box.bottom > top && box.top < bottom;
  });
}

/** Waits, a while at most, till the person has none of its words selected, to copy or as they read. */
async function noneSelected(root: HTMLElement): Promise<void> {
  const selects = () => {
    const words = window.getSelection();
    return words !== null && !words.isCollapsed && root.contains(words.anchorNode);
  };
  for (const till = performance.now() + handsOff; selects() && performance.now() < till;) await pause(200);
}

/**
 * Draws in `root` again by `draw`, which puts what it draws in the place of what is there. `drawn` hears that it is, before
 * it shows. Where it can't be drawn, what was there stands again, and the failure is the caller's.
 */
export async function drawAgain(root: Drawn, tabs: HTMLElement | null, draw: () => Promise<unknown>, drawn: () => void): Promise<void> {
  await noneSelected(root);
  const scroller = scrollerOf(root);
  // What was drawn, over what is drawn in its place: as `root` looks, taking no press, which goes to what is under it.
  const cover = root.cloneNode(false) as HTMLElement;
  cover.removeAttribute("id");
  cover.inert = true;
  cover.setAttribute("aria-hidden", "true");
  // Where it stands and is scrolled is lost with what is taken out: kept as it is scrolled.
  const standing = () => ({ top: `${root.offsetTop}px`, left: `${root.offsetLeft}px`, width: `${root.offsetWidth}px`, height: `${root.offsetHeight}px` });
  const scrolled = () => [root, gridOf(root)].map((one) => (one ? ([one.scrollLeft, one.scrollTop] as const) : null));
  let [back, at, box] = [placeIn(root, scroller, tabs), scrolled(), standing()];
  const moved = () => ([back, at, box] = [placeIn(root, scroller, tabs), scrolled(), standing()]);
  scroller.addEventListener("scroll", moved, { capture: true, passive: true });
  const focused = root.contains(document.activeElement);
  let before: Node[] = [];
  const replaced = new MutationObserver((records) => {
    const out = records.flatMap(({ removedNodes }) => [...removedNodes]);
    if (!out.length) return;
    replaced.disconnect();
    scroller.removeEventListener("scroll", moved, { capture: true });
    const cards = (one: Node): one is HTMLElement => one instanceof HTMLElement && one.matches(BESIDE);
    before = out.filter((one) => !cards(one));
    Object.assign(cover.style, { position: "absolute", ...box, visibility: "" });
    cover.append(...before, ...out.filter(cards).map((one) => one.cloneNode(true)));
    root.after(cover);
    // A Hangul page not drawn yet has no height of its own: that of the one there before, so that nothing above or below moves as it is drawn.
    const tall = cover.querySelectorAll<HTMLElement>(".hwp-page");
    root.querySelectorAll<HTMLElement>(".hwp-page").forEach((page, index) => tall[index]?.dataset.drawn && (page.style.minHeight = `${tall[index].offsetHeight}px`));
    [cover, gridOf(cover)].forEach((one, index) => at[index] && one?.scrollTo(...at[index]));
    // A workbook's sheet is the one it was before the first is seen.
    if (tabs && !tabs.hidden) back();
  });
  replaced.observe(root, { childList: true });
  const moves = ["wheel", "pointerdown", "keydown", "touchstart"] as const;
  // Laid out a little later too, as its faces and what stands beside it come: the place is kept till then, or till the person moves in it.
  let still = 0;
  const laid = new ResizeObserver(() => ((still = performance.now()), back()));
  const leave = () => {
    laid.disconnect();
    cover.remove();
    for (const what of moves) window.removeEventListener(what, leave, { capture: true });
  };
  try {
    await draw();
  } catch (error) {
    if (cover.isConnected) root.replaceChildren(...before);
    leave();
    throw error;
  } finally {
    replaced.disconnect();
    scroller.removeEventListener("scroll", moved, { capture: true });
  }
  drawn();
  if (focused) (gridOf(root) ?? root).focus({ preventScroll: true });
  back();
  for (const what of moves) window.addEventListener(what, leave, { once: true, capture: true, passive: true });
  for (const one of [root, ...root.children]) laid.observe(one);
  window.setTimeout(leave, settles);
  do await frame();
  while (cover.isConnected && (performance.now() - still < stands || stillBlank(root, scroller)));
  cover.remove();
}
