// Keeps a document's page clear of the sidebar down its left in the editor,
// one page to a row (pageRow.ts). The engine puts the page in the middle of
// its canvas, with the column it keeps beside it for the cards of its comments
// and suggestions where they need one: the canvas starts as far right as has
// the page stand at least a little room past the sidebar (pagePlace.ts). Where
// the engine has drawn the page is read again as the window changes, as cards
// come (EditorMargin.tsx), and after what may lay the page out anew: a key that
// types no letter, or a press. From under a pointer the page doesn't go, though:
// with no card left it is in the middle again with the next key or a press beside
// it, and it makes room for one that comes once it isn't about to be pressed
// again. Moved after a press, it had a second one at the same place in the margin,
// which chose the whole line, and what was typed took the line's place.
import { imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { drawn } from "../engineCalls";
import { canvasClear, canvasClearDrawn, commentsColumn, startCanvas } from "../pagePlace";
import { cardsShow, layRows, rowFor, type Shown } from "../pageRow";
import type { Control } from "./context/place";

/** How long after a key or a press the page is looked at: the engine does what was asked in a frame, and lays the page out in the next ones. */
const looks = [20, 60, 200, 600];
/** A key that lays nothing out anew: a letter, one composing, or one the caret moves by. */
const plain = (event: KeyboardEvent) =>
  imeComposing(event) || (!event.metaKey && !event.ctrlKey && !event.altKey && (event.key.length === 1 || /^(?:Arrow|Page)/u.test(event.key)));

/** The keys that do nothing alone. */
const holds = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
/** How long after a press the page may be pressed again at the same place, in milliseconds. */
const pressedAgain = 1_000;

/**
 * What the person did last, each by when: a key, or a press elsewhere; the pointer brought over the engine's canvas; a press
 * on it, and whether it is held there. Heard from before the engine's package comes, which has keys and presses wait (its
 * keys-held.js): nobody after it hears of those as they come, and what it gives the engine later is none of the person's.
 */
let done = -Infinity, aimed = -Infinity, pressed = -Infinity, held = false, at = "";
/** Has the page looked at after a key. */
let lookAfter: ((event: KeyboardEvent) => void) | null = null;
const onStage = ({ target }: Event) => target instanceof HTMLCanvasElement && target.closest(".office-stage") !== null;
const heard = {
  keydown: (event: KeyboardEvent) => {
    if (holds.has(event.key)) return;
    done = performance.now();
    lookAfter?.(event);
  },
  pointerdown: (event: PointerEvent) => {
    held = onStage(event);
    if (held) aimed = pressed = performance.now();
    else done = performance.now();
  },
  // The browser tells of a pointer at rest too, once what is under it moved.
  pointermove: (event: PointerEvent) => {
    const now = `${event.screenX} ${event.screenY}`;
    if (now !== at && onStage(event)) aimed = performance.now();
    at = now;
  },
  pointerup: () => { if (held) [held, pressed] = [false, performance.now()]; },
  pointercancel: () => { if (held) [held, pressed] = [false, performance.now()]; },
};
for (const [kind, hear] of Object.entries(heard)) globalThis.window?.addEventListener(kind, (event) => event.isTrusted && (hear as (event: Event) => void)(event), true);
/** How much longer the page stays where it is, in milliseconds: with no card beside it, till something is done elsewhere. */
const stays = (cards: boolean): number =>
  !cards ? (aimed > done ? Infinity : 0) : held ? Infinity : pressed > done ? Math.max(0, pressed + pressedAgain - performance.now()) : 0;

let lookNow: (() => void) | null = null;
/** Has the page looked at again as cards come beside it, or the last of them goes. */
export const commentsMayCome = (): void => lookNow?.();

/** `ruler` the width of the engine's ruler down the left, `side` the sidebar's. Answers what stops it; the canvas stays where it is. */
export function keepPageClear(control: Control, canvas: HTMLCanvasElement, { ruler, side }: { ruler: number; side: number }): () => void {
  let live = true;
  let timers: number[] = [];
  let looked = 0;
  /** `moves` off where only something came that may have laid it out anew. */
  const place = async (mine: number, again: number, moves = true): Promise<void> => {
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
    if (!moves && stays(cards)) return;
    // Fitted to the window, the page leaves the cards no room: the canvas ends before them.
    const end = cards && seen.view?.fit === "pageWidth" ? commentsColumn : 0;
    const room = whole - end;
    const was = whole - by - canvas.clientWidth;
    // On the canvas as wide as it is: one the engine drew as wide as it was is read again once it draws the next frame.
    if (Math.abs(width - canvas.clientWidth) <= 1) {
      const row = rowFor(seen);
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
  const may = () => {
    const left = stays(cardsShow({}));
    if (!left) void place(++looked, 4, false);
    else if (left < Infinity) timers.push(window.setTimeout(may, left));
  };
  const look = (waits: number[]) => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers = waits.map((wait) => window.setTimeout(may, wait));
  };
  const asked = () => look(looks);
  lookNow = asked;
  const after = (event: Event) => look(event instanceof KeyboardEvent && plain(event) ? looks.slice(-1) : looks);
  lookAfter = after;
  // A bar come or gone over the page leaves it as wide as it was, and moves it no more than a key does.
  let wide = -1;
  const resized = new ResizeObserver(() => {
    const was = wide;
    wide = canvas.parentElement?.clientWidth ?? 0;
    if (wide === was) may();
    else now();
  });
  resized.observe(canvas.parentElement!);
  const cut = new MutationObserver(now);
  cut.observe(canvas, { attributeFilter: ["class"] });
  window.addEventListener("keydown", after, true);
  window.addEventListener("pointerup", after, true);
  now();
  return () => {
    live = false;
    if (lookNow === asked) lookNow = lookAfter = null;
    timers.forEach((timer) => window.clearTimeout(timer));
    resized.disconnect();
    cut.disconnect();
    window.removeEventListener("keydown", after, true);
    window.removeEventListener("pointerup", after, true);
  };
}
