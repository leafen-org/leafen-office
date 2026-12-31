// The word processor shows a tip of its own over a link that is pointed at: an address, and the key it is pressed with
// to be gone to, Ctrl whatever the computer. The page has a box for a link that is pressed (usePressedLinks.ts), so the
// tip is kept away: a mouse that only moves isn't told of where it is over a link's words, which nothing else in the
// engine asks for. Where they are is read as the mouse first moves over the pages after something may have changed them,
// what the mouse does held back meanwhile, for a moment at most.
import type { Control } from "../context/place";
import { inspected, shownOf, type Shown } from "../pagesShown";
import { holds } from "./link";
import { lineOnScreen, linksShown, stageOf } from "./word";
import type { WordLine } from "./wordPlaces";

/** How long the mouse waits for that reading at most, and the pages may move on after a wheel. */
const waits = 250;
const rollsOn = 700;

/** Takes the engine's tip away, and has it show none for where the mouse was. */
export const dropTip = (canvas: HTMLCanvasElement): void => void canvas.dispatchEvent(new MouseEvent("mouseleave"));

export function keepTipsAway(control: Control): () => void {
  let lines: WordLine[] = [];
  let shown: Shown | null = null;
  // The words may have changed; the pages may have moved, till then for sure.
  let [changed, moving] = [true, 0];
  let reading: Promise<void> | null = null;
  let waiting: { event: MouseEvent; since: number } | null = null;
  let told = 0;
  const over = (event: MouseEvent) => {
    const canvas = event.target as HTMLCanvasElement, stage = stageOf(canvas);
    return shown !== null && lines.some((line) => {
      const at = lineOnScreen(line, shown!, stage);
      return at !== null && holds(at, { canvas, x: event.clientX, y: event.clientY });
    });
  };
  const pagesOf = (one: Shown | null) => [...(one?.pages.keys() ?? [])].join();
  const read = async (stage: HTMLElement) => {
    told = performance.now();
    const [was, whole] = [pagesOf(shown), changed];
    changed = false;
    shown = shownOf(await inspected(control), stage);
    if (shown && (whole || pagesOf(shown) !== was)) lines = await linksShown(control, shown);
  };
  const move = (event: MouseEvent) => {
    if (!(event.target instanceof HTMLCanvasElement) || !event.isTrusted || event.buttons || !event.target.closest(".office-stage")) return;
    if (changed || told < moving) reading ??= read(stageOf(event.target)).catch(() => undefined).finally(() => {
      reading = null;
      const last = waiting?.event;
      waiting = null;
      if (!last) return;
      const { target, clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey } = last;
      if (over(last)) dropTip(target as HTMLCanvasElement);
      else target!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, cancelable: true, view: window, clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey }));
    });
    if (reading) {
      waiting = { event, since: waiting?.since ?? performance.now() };
      if (performance.now() - waiting.since > waits) return;
    } else if (!over(event)) return;
    event.stopImmediatePropagation();
  };
  const changes = () => void (changed = true);
  const press = (event: PointerEvent) => {
    changed = true;
    if (event.target instanceof HTMLCanvasElement && over(event)) window.setTimeout(dropTip, 0, event.target);
  };
  const wheel = () => void (moving = performance.now() + rollsOn);
  window.addEventListener("mousemove", move, true);
  for (const kind of ["keyup", "input"]) window.addEventListener(kind, changes, true);
  window.addEventListener("pointerup", press, true);
  window.addEventListener("wheel", wheel, { capture: true, passive: true });
  window.addEventListener("resize", changes);
  return () => {
    window.removeEventListener("mousemove", move, true);
    for (const kind of ["keyup", "input"]) window.removeEventListener(kind, changes, true);
    window.removeEventListener("pointerup", press, true);
    window.removeEventListener("wheel", wheel, true);
    window.removeEventListener("resize", changes);
  };
}
