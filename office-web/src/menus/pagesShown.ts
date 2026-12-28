// Where a document's pages are on the screen, in its editor: the engine's own part of the stage, and each page it shows
// some of, followed frame by frame while something may be moving them — a wheel, a drag, a key, a command of the menus'.
// What the page draws over them stands by them: the marks on a typed column's cells (ColumnMarks.tsx), the cards beside
// them (EditorMargin.tsx), the edge of a table of contents (contents/ContentsEdge.tsx) and the box of a link that was
// pressed (links/word.ts).
import { useEffect, useState } from "react";
import { whenShown } from "../engineShows";
import type { Control } from "./context/place";

export type Box = [left: number, top: number, width: number, height: number];
/** What the engine's window shows of the document: its pages by their number, in the canvas's own points, and how far they are shown. */
export type Seen = {
  window: [number, number]; canvasRect: Box | null; pages: Box[]; pageIndexes?: number[];
  dialogs?: unknown[]; ui?: { backstage?: unknown }; view?: { zoom?: number; ruler?: boolean };
};
/** What of the stage shows the document, and the pages' places over the stage, in its pixels; `zoom` how large they are shown, 1 as large as they are. */
export type Shown = { view: Box; pages: Map<number, Box>; zoom: number };
/** A place on a page as the engine tells it (document.layout), in points from the page's corner. */
export type OnPage = { page: number; pageWidth: number; x: number; y: number; h: number };

/** How long the pages are followed after what may move them, a wheel's run-out with it. */
const follows = 700;
/** The width of the engine's rulers, over which nothing of the page shows. */
const ruler = 18;

/** Where the pages are, by what the engine told of itself; null where none shows, or the engine shows whole. */
export function shownOf(seen: Seen | null, stage: HTMLElement, rulers = seen?.view?.ruler !== false): Shown | null {
  const canvas = stage.querySelector("canvas:not([hidden])");
  if (!seen?.canvasRect || !seen.pageIndexes || seen.dialogs?.length || seen.ui?.backstage || !canvas?.classList.contains("crop")) return null;
  const [on, over] = [canvas.getBoundingClientRect(), stage.getBoundingClientRect()];
  const scale = on.width / seen.window[0];
  const [x, y] = [on.left - over.left, on.top - over.top];
  const box = ([left, top, width, height]: Box): Box => [x + left * scale, y + top * scale, width * scale, height * scale];
  const [left, top, width, height] = box(seen.canvasRect);
  const edge = rulers ? ruler * scale : 0;
  return { view: [left + edge, top + edge, width - edge, height - edge], pages: new Map(seen.pageIndexes.map((page, n) => [page, box(seen.pages[n])])), zoom: (seen.view?.zoom ?? 1) * scale };
}
const same = (one: Shown | null, other: Shown | null) => JSON.stringify(one && [one.view, one.zoom, [...one.pages]]) === JSON.stringify(other && [other.view, other.zoom, [...other.pages]]);

export const inspected = async (control: Control): Promise<Seen | null> => (await control.uiInspect().catch(() => null)) as Seen | null;

/** A box of a page, in points from its corner, as it is on the screen, from the view's corner; null for a page out of the view. */
export function onScreen(page: number, pageWidth: number, [left, top, width, height]: Box, { view, pages }: Shown): Box | null {
  const on = pages.get(page);
  if (!on) return null;
  const points = on[2] / pageWidth;
  return [on[0] + left * points - view[0], on[1] + top * points - view[1], width * points, height * points];
}

/** Tells `told` where the pages are, at once and each time they have moved, till the answer stops it. */
export function followPages(control: Control, stage: HTMLElement, rulers: boolean | undefined, told: (shown: Shown | null) => void): () => void {
  let live = true, until = 0, following = false;
  let last: Shown | null | undefined;
  const heard = (seen: Seen | null) => {
    const now = shownOf(seen, stage, rulers);
    if (!live || (last !== undefined && same(last, now))) return;
    told((last = now));
  };
  const follow = async () => {
    if (following) return;
    following = true;
    while (live && performance.now() < until) {
      heard(await inspected(control));
      await new Promise(requestAnimationFrame);
    }
    following = false;
  };
  // Moved by what else may be done to the file, a command of the menus' say.
  const stop = whenShown<Seen>(control, (seen) => following || heard(seen));
  const moved = () => ((until = performance.now() + follows), void follow());
  const dragged = (event: PointerEvent) => event.buttons && moved();
  moved();
  const resized = new ResizeObserver(moved);
  resized.observe(stage);
  // The canvas is cut away or shown whole, and given room, by its class and its style.
  const canvas = stage.querySelector("canvas");
  const cut = new MutationObserver(moved);
  if (canvas) cut.observe(canvas, { attributeFilter: ["class", "style"] });
  const events = ["wheel", "keydown", "keyup", "pointerdown", "pointerup"] as const;
  for (const name of events) window.addEventListener(name, moved, { capture: true, passive: true });
  window.addEventListener("pointermove", dragged, true);
  return () => {
    live = false;
    stop();
    resized.disconnect();
    cut.disconnect();
    for (const name of events) window.removeEventListener(name, moved, true);
    window.removeEventListener("pointermove", dragged, true);
  };
}

/** While `on`, where the pages are; null while the engine shows something else. `rulers` whether its rulers show; looked at anew as `zoom` or `again` changes. */
export function usePagesShown({ control, on, rulers, zoom, again }: { control: Control; on: boolean; rulers: boolean; zoom: unknown; again: unknown }): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null);
  const stage = document.querySelector<HTMLElement>(".office-stage");
  useEffect(() => {
    if (!on || !stage) return setShown(null);
    return followPages(control, stage, rulers, (now) => setShown((was) => (same(was, now) ? was : now)));
  }, [on, again, control, stage, rulers, zoom]);
  return shown;
}
