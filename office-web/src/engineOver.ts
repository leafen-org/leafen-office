// While one of an engine's own windows is up, the engine keeps its place under the page's bars, whose rows stand over
// the engine's title bar and its folded ribbon (menubar.css): the window, in the middle of all the engine draws, may
// reach up under them, or down where the status bar is cut away. It is shown over them then, as a window is, and
// nothing else of the engine is; the page's menus and tools are off till it closes. Each engine says where its open
// window is (`dialogRect`, in its window's points, `window`). Shown whole in place of that, the engine left an empty
// strip where the page's rows had been, and the file jumped as each window opened and closed.

/** What an engine's inspection says of its open window. */
export type Seen = { dialogRect?: unknown; window?: unknown };

const numbers = (value: unknown, count: number): number[] | null =>
  Array.isArray(value) && value.length === count && value.every((n) => typeof n === "number" && Number.isFinite(n)) ? value : null;

/** Whether an engine says where its open window is, so that it can be shown over the page's bars. */
export const saysWhere = (seen: Seen): boolean => numbers(seen.dialogRect, 4) !== null && Boolean(numbers(seen.window, 2)?.every((side) => side > 0));

/** How round a window's corners are, in the engine's points. */
const corner = 8;
/** The page's rows over the engine. */
const bars = ".menu-bar, .tool-bar, .slide-rail";
let off: HTMLElement[] = [];

/** Shows the engine's window that `seen` tells of over the page's bars around `stage`, which are off meanwhile; or, with null, no more. */
export function showOver(stage: HTMLElement | null, seen: Seen | null): void {
  const canvas = stage?.querySelector<HTMLCanvasElement>(":scope > canvas");
  const at = numbers(seen?.dialogRect, 4), size = numbers(seen?.window, 2);
  const held = Boolean(stage && canvas && at && size && size[0] && size[1]);
  for (const bar of off) if (!held || !bar.isConnected) bar.inert = false;
  off = held ? [...document.querySelectorAll<HTMLElement>(bars)] : [];
  for (const bar of off) bar.inert = true;
  if (!stage || !canvas) return;
  stage.toggleAttribute("data-window", held);
  if (!held) return void canvas.style.removeProperty("clip-path");
  const [sx, sy] = [canvas.clientWidth / size![0], canvas.clientHeight / size![1]];
  const style = getComputedStyle(canvas);
  const [top, end] = ["--cut", "--cut-end"].map((name) => parseFloat(style.getPropertyValue(name)) || 0);
  const [x, y, w, h] = [at![0] * sx, at![1] * sy, at![2] * sx, at![3] * sy].map(Math.round);
  const round = Math.round(corner * sx);
  const arc = (dx: number, dy: number) => `a${round} ${round} 0 0 1 ${dx} ${dy}`;
  // What shows of the engine under the bars, and the window.
  canvas.style.clipPath = `path("M0 ${top}H${canvas.clientWidth}V${canvas.clientHeight - end}H0Z M${x + round} ${y}h${w - 2 * round}${arc(round, round)}v${h - 2 * round}${arc(-round, round)}`
    + `h${2 * round - w}${arc(-round, -round)}v${2 * round - h}${arc(round, -round)}Z")`;
}
