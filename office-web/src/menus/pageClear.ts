// Keeps a document's page clear of the sidebar down its left in the editor,
// one page to a row (pageRow.ts). The engine puts the page in the middle of
// its canvas, with the column it keeps beside it for the cards of its comments
// and suggestions where they need one: the canvas starts as far right as has
// the page stand at least a little room past the sidebar (pagePlace.ts). Where
// the engine has drawn the page is read again as the window changes, as cards
// come (EditorMargin.tsx), and after what may lay the page out anew: a key that
// types no letter, or a press.
import { imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { drawn } from "../engineCalls";
import { canvasClear, canvasClearDrawn, cardsPast, commentsColumn, startCanvas } from "../pagePlace";
import { cardsShow, layRows, rowFor, type Shown } from "../pageRow";
import type { Control } from "./context/place";

/** How long after a key or a press the page is looked at: the engine does what was asked in a frame, and lays the page out in the next ones. */
const looks = [20, 60, 200, 600];
/** A key that lays nothing out anew: a letter, one composing, or one the caret moves by. */
const plain = (event: KeyboardEvent) =>
  imeComposing(event) || (!event.metaKey && !event.ctrlKey && !event.altKey && (event.key.length === 1 || /^(?:Arrow|Page)/u.test(event.key)));

let lookNow: (() => void) | null = null;
/** Has the page looked at again as cards come beside it, or the last of them goes. */
export const commentsMayCome = (): void => lookNow?.();

/** `ruler` the width of the engine's ruler down the left, `side` the sidebar's. Answers what stops it; the canvas stays where it is. */
export function keepPageClear(control: Control, canvas: HTMLCanvasElement, { ruler, side }: { ruler: number; side: number }): () => void {
  let live = true;
  let timers: number[] = [];
  let looked = 0;
  const place = async (mine: number, again: number): Promise<void> => {
    const seen = (await control.uiInspect().catch(() => null)) as Shown | null;
    const page = seen?.pages?.[0];
    if (!live || mine !== looked || !seen) return;
    // Not while the engine shows itself whole — its File screen, one of its windows (engineWhole.ts).
    if (!canvas.classList.contains("crop")) return startCanvas(canvas, 0);
    // Read in columns, which fill the canvas from its start and are no pages: all of it past the sidebar.
    if (seen.view?.readMode) return startCanvas(canvas, ruler + side);
    if (!page) return;
    const by = Number.parseFloat(canvas.style.marginLeft) || 0;
    const width = seen.canvasRect?.[2] ?? canvas.clientWidth;
    const whole = canvas.parentElement?.clientWidth ?? 0;
    const cards = cardsShow(seen);
    // Fitted to the window, the page leaves the cards no room: the canvas ends before them.
    const end = cards && seen.view?.fit === "pageWidth" ? commentsColumn : 0;
    const room = whole - end;
    const was = whole - by - canvas.clientWidth;
    // On the canvas as wide as it is: one the engine drew as wide as it was is read again once it draws the next frame.
    if (Math.abs(width - canvas.clientWidth) <= 1) {
      const row = rowFor(seen, cardsPast(by + page[0] + page[2], whole).fits);
      const zoom = seen.view?.zoom ?? 1;
      const next = row ? canvasClear(room, page[2], ruler, side, row.comments ? commentsColumn * Math.max(zoom, 1) : 0)
        : canvasClearDrawn(room, { width, left: page[0], page: page[2], fitted: seen.view?.fit === "pageWidth" }, ruler, side);
      // Both at once: a page moved over for its comments goes from where it was to where it stops, not by way of under the sidebar.
      startCanvas(canvas, next, end);
      if (row) await layRows(control, row);
      else if (next === by && Math.abs(was - end) <= 1) return;
    }
    if (again) await drawn().then(() => place(mine, again - 1));
  };
  const now = () => void place(++looked, 4);
  const look = (waits: number[]) => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers = waits.map((wait) => window.setTimeout(now, wait));
  };
  const asked = () => look(looks);
  lookNow = asked;
  const after = (event: Event) => look(event instanceof KeyboardEvent && plain(event) ? looks.slice(-1) : looks);
  const resized = new ResizeObserver(now);
  resized.observe(canvas.parentElement!);
  const cut = new MutationObserver(now);
  cut.observe(canvas, { attributeFilter: ["class"] });
  window.addEventListener("keydown", after, true);
  window.addEventListener("pointerup", after, true);
  now();
  return () => {
    live = false;
    if (lookNow === asked) lookNow = null;
    timers.forEach((timer) => window.clearTimeout(timer));
    resized.disconnect();
    cut.disconnect();
    window.removeEventListener("keydown", after, true);
    window.removeEventListener("pointerup", after, true);
  };
}
