// The link pressed in a document: the engine puts its caret where the press was, and tells the paragraph it is in and
// where each of its letters stands on the page. A place in the document is called by its heading's words, or a bookmark's
// name, and gone to with the caret put before it.
import type { Chosen, Spot } from "../../chosenCells";
import { together } from "../../engineCalls";
import { linkIcons } from "@leafen/shared-web/linkBox";
import { t } from "../../i18n";
import type { Control } from "../context/place";
import type { Paragraph } from "../wordObjectChosen";
import { followPages, inspected, onScreen, shownOf, type Shown } from "../pagesShown";
import { addressShown, holds, type LinkAt, type LinkHere } from "./link";
import { linksIn, wordLines, type WordLine, type Words } from "./wordPlaces";

/** A line of words as it stands on the screen now, as far as the view shows it; null out of it. */
export function lineOnScreen({ page, pageWidth, box }: WordLine, shown: Shown, stage: HTMLElement): DOMRect | null {
  const on = onScreen(page, pageWidth, box, shown);
  if (!on) return null;
  const [left, top, width, height] = on;
  if (top + height <= 0 || top >= shown.view[3] || left + width <= 0 || left >= shown.view[2]) return null;
  const over = stage.getBoundingClientRect();
  return new DOMRect(over.left + shown.view[0] + left, over.top + shown.view[1] + top, width, height);
}
export const stageOf = (canvas: Element) => canvas.closest<HTMLElement>(".office-stage")!;

type Block = { text?: string; objects?: { type?: string; name?: string }[] };
const atTop = (name: string) => !name || name === "_top";
/** Goes to a place in the document a link leads to (#name), the caret before it. */
export async function goToPlace(execute: Control["execute"], name: string): Promise<unknown> {
  if (atTop(name)) return execute("caret.set", { pos: { story: "body", path: [0], off: 0 } });
  // The engine chooses what the bookmark is on; the caret goes before it, as a person pressing there would have it.
  await execute("edit.goto", { bookmark: name });
  const { anchor } = (await execute("document.selection")) as Chosen;
  return execute("caret.set", { pos: anchor });
}

/** A place in the document a link leads to: called by the words of the heading marked with it, else its name. */
async function placeShown(control: Control, name: string): Promise<Pick<LinkHere, "words" | "icon" | "go" | "address">> {
  const go = () => goToPlace(control.execute, name);
  if (atTop(name)) return { words: t("link.top"), icon: linkIcons.place, go, address: null };
  const { blocks = [] } = ((await control.execute("document.inspect").catch(() => null)) ?? {}) as { blocks?: Block[] };
  const marked = blocks.find(({ objects }) => objects?.some((one) => one.type === "bookmarkStart" && one.name === name));
  return { words: marked?.text?.replace(/[\s\uFFFC]+/gu, " ").trim() || name, icon: linkIcons.place, go, address: null };
}

export const wordLink: LinkAt = async (control, press) => {
  const [{ anchor, focus }, seen] = (await Promise.all([control.execute("document.selection"), inspected(control)])) as [Chosen, Awaited<ReturnType<typeof inspected>>];
  if (JSON.stringify(anchor) !== JSON.stringify(focus)) return null;
  const { path, story, off } = focus;
  const { paragraph } = ((await control.execute("document.paragraph", { path, story }).catch(() => null)) ?? {}) as { paragraph?: Paragraph };
  const near = linksIn(paragraph, focus).filter(({ from, to }) => off >= from && off <= to);
  if (!near.length) return null;
  const stage = stageOf(press.canvas);
  const shown = shownOf(seen, stage);
  if (!shown) return null;
  const lines = await wordLines(control, near);
  // The caret stands at the end of a link's words too where what is after them was pressed, or the white of their line.
  for (const [n, link] of near.entries()) {
    const line = lines[n].find((one) => {
      const at = lineOnScreen(one, shown, stage);
      return at && holds(at, press);
    });
    if (!line) continue;
    const spot = (at: number): Spot => ({ path, story, off: at });
    const words = { anchor: spot(link.from), focus: spot(link.to) };
    const { address } = link;
    return {
      ...(address.startsWith("#") ? await placeShown(control, address.slice(1)) : addressShown(address)),
      at: lineOnScreen(line, shown, stage)!, from: 0, edits: true,
      follow: (told) => followPages(control, stage, undefined, (now) => now && told(lineOnScreen(line, now, stage))),
      choose: () => control.execute("select.range", words),
      // The caret stays where the person put it.
      remove: ({ run }) => Promise.all([run("select.range", words), run("insert.removeLink"), run("caret.set", { pos: focus })]),
    };
  }
  return null;
};

/** The links on the pages shown, as lines on their pages: a page's body, its tables' cells with it. */
export async function linksShown(control: Control, shown: Shown): Promise<WordLine[]> {
  type Told = { index: number; type: string; text?: string; runs?: { start: number; end: number; props?: { link?: string } }[]; cells?: string[][] };
  const [{ pages = [] }, { blocks = [] }] = (await together(control, [["document.layout"], ["document.inspect"]])) as [{ pages?: { firstBlock?: number }[] }, { blocks?: Told[] }];
  const numbers = [...shown.pages.keys()];
  if (!numbers.length) return [];
  // The paragraph a page begins in the midst of is the page before's.
  const from = (pages[Math.min(...numbers)]?.firstBlock ?? 0) - 1;
  const until = pages[Math.max(...numbers) + 1]?.firstBlock ?? Infinity;
  const near = blocks.filter(({ index }) => index >= from && index <= until);
  const links: Words[] = near.flatMap(({ index, runs = [], text = "" }) =>
    runs.filter(({ props }) => props?.link).map(({ start, end }) => ({ path: [index], story: "body", from: start, to: end, text })));
  const cells = near.flatMap(({ index, cells: rows = [] }) => rows.flatMap((row, r) => row.flatMap((said, c) => (said.trim() ? said.split("\n").map((_, p) => [index, r, c, p]) : []))));
  const read = (await together({ execute: (command, params) => control.execute(command, params).catch(() => null) },
    cells.slice(0, 400).map((path) => ["document.paragraph", { path }]))) as ({ paragraph?: Paragraph } | null)[];
  read.forEach((one, n) => links.push(...linksIn(one?.paragraph, { path: cells[n], story: "body" })));
  return links.length ? (await wordLines(control, links)).flat() : [];
}
