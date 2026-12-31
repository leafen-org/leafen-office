// The tab of the sheet shown, under the cells. The spreadsheet's engine draws the tabs and says neither where they are nor
// how far along they are turned; the one of the sheet shown it draws in a colour of its own, from side to side.
import type { EngineControl } from "../../engine";
import { drawnAt, type Rect } from "../engineDrawing";

export type Tab = {
  sheet: number;
  name: string;
  /** What the workbook's other sheets are called. */
  others: string[];
  /** Its sides on the page, and how high over the foot of the page the row of the tabs begins. */
  left: number;
  right: number;
  over: number;
};
type Seen = { window: [number, number]; grid: Rect | null };
type Book = { activeSheet: number; sheets: { name: string }[] };

/** The row of the tabs, in the engine's own points: how high it is, where the first tab begins, and where nothing is before it; and how far down a tab is of its colour alone, over its name. */
const row = { high: 32, from: 88, before: 83, bare: 9 };

/** Whether a press is in the row of the tabs, at one or after them: on neither arrow before them, nor on the list. */
export function amongTabs({ clientX, clientY }: { clientX: number; clientY: number }, canvas: HTMLCanvasElement, { window: engine, grid }: Seen): boolean {
  const { left, top, width } = canvas.getBoundingClientRect(), scale = width / engine[0];
  const x = (clientX - left) / scale, y = (clientY - top) / scale - (grid ? grid[1] + grid[3] : Infinity);
  return x >= row.from && y > 0 && y <= row.high;
}

/** The tab of the sheet shown where `x` on the page is on it; null where it is on no tab, or on another. */
export async function tabAt(control: EngineControl, canvas: HTMLCanvasElement, x: number): Promise<Tab | null> {
  const seen = (await control.uiInspect()) as Seen;
  if (!seen.grid) return null;
  const { left, top, width } = canvas.getBoundingClientRect(), scale = width / seen.window[0], own = canvas.width / width;
  const begins = (seen.grid[1] + seen.grid[3]) * scale;
  const [image, { activeSheet, sheets }] = await Promise.all([
    drawnAt(canvas, [0, Math.round((begins + row.bare * scale) * own), canvas.width, 1]),
    control.execute("document.inspect", {}) as Promise<Book>,
  ]);
  const name = sheets[activeSheet]?.name;
  if (!image || name === undefined) return null;
  const like = (one: number, other: number) => [0, 1, 2].every((part) => Math.abs(image.data[one * 4 + part] - image.data[other * 4 + part]) < 4);
  const at = Math.round((x - left) * own), before = Math.round(row.before * scale * own);
  if (at <= before || at >= image.width || like(at, before)) return null;
  let [from, to] = [at, at];
  while (from > before && like(from - 1, at)) from -= 1;
  while (to < image.width - 1 && like(to + 1, at)) to += 1;
  const others = sheets.flatMap((one, n) => (n === activeSheet ? [] : [one.name]));
  return { sheet: activeSheet, name, others, left: left + from / own, right: left + (to + 1) / own, over: window.innerHeight - top - begins };
}
