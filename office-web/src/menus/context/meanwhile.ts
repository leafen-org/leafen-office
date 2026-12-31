// The menu of the right button till the engine has told what was pressed. That takes several answers, one after another,
// each as long as the engine is over a picture: on a busy computer the menu came seconds after the press, and people
// pressed again. So it opens at the press with the lines of what is most likely there, by what the engine told last of its
// window. What only the engine knows is off meanwhile — whether anything is chosen to cut, and the lines under others —,
// and a line pressed is done once it is known what it is for. Then the lines are those of the place (ContextMenu.tsx).
import type { Kind } from "../../engine";
import { linesOf, type Here, type Line, type Page } from "../types";
import { linesAt } from "./lines";
import { likelyInSheets, likelyInSlides, likelyInWords, type Place, type Press } from "./place";

/** What an engine told last of its window and of what is open in it (pageEngine.ts). */
export type LastTold = { window?: unknown; document?: unknown };
type Named = Exclude<Line, "line">;

const likely: Record<Kind, (press: Press, last: LastTold) => Place | null> = { docx: likelyInWords, xlsx: likelyInSheets, pptx: likelyInSlides };

/** The same where the menu opens by its keys, where the person is. */
const likelyHere: Record<Kind, Place> = {
  docx: { in: "words", chosen: false, link: null, suggestions: [], spelled: null, table: null, unlisted: false, contents: false },
  xlsx: { in: "cells", rows: [1, 1], columns: [1, 1], whole: null, linked: null }, pptx: { in: "onSlide" },
};

/** The lines to open with where it was pressed, null by its keys, and whether they are a sheet's tab's; null where there may be no menu, or it is the engine's. */
export function linesMeanwhile(kind: Kind, press: Press | null, last: LastTold | undefined): { lines: Line[]; tab: boolean } | null {
  const place = last?.window ? (press ? likely[kind](press, last) : likelyHere[kind]) : null;
  if (!place) return null;
  const off = () => true;
  return { tab: place.in === "tab", lines: linesAt(place).map((line) => (line !== "line" && !line.do ? { ...line, off } : line)) };
}

/** The line of a name that does something here and now, or one under another: a comment's stands there in a table. */
export function lineNamed(lines: Line[], label: string | undefined, here: Here, page: Page): Named | undefined {
  const all = label ? lines.filter((line): line is Named => line !== "line" && !line.off?.(here, page)) : [];
  return all.find((line) => line.label === label && !line.text && line.do)
    ?? all.reduce<Named | undefined>((found, { sub }) => found ?? (sub && lineNamed(linesOf(sub, here), label, here, page)), undefined);
}

/** Where each line stands, by its name, before others take its place. */
export type Stood = { at: number; lines: { label: string; box: DOMRect }[] };
/** How long after other lines came under the pointer a press is still for those that were there (ms). */
const seenWithin = 350;
export function stoodIn(menu: Element | null | undefined, lines: Line[]): Stood {
  const boxes = [...(menu?.children ?? [])];
  return { at: performance.now(), lines: lines.flatMap((line, n) => (line === "line" || !boxes[n] ? [] : [{ label: line.label, box: boxes[n].getBoundingClientRect() }])) };
}
/** The line that was meant by a press at a place: null where it is the one there now, "" where none was there. */
export function meantBy(stood: Stood | null, { clientX: x, clientY: y }: { clientX: number; clientY: number }, now: string | undefined): string | null {
  if (!stood || performance.now() - stood.at > seenWithin) return null;
  const was = stood.lines.find(({ box }) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)?.label ?? "";
  return was === now ? null : was;
}
