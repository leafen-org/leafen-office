// A chart pressed twice opens the page's chart editor at what was pressed (pressedTwice.ts). The engine opens a window of
// its own by it, in English, that it says nothing of and shuts for no one: so the second press is kept from it.
//
// A cell being written in as an object is pressed stayed so behind it, and took neither a key nor an undo: what is
// written goes in.
import { useEffect, useRef } from "react";
import type { EngineControl } from "../../engine";
import { drawnAt, type Rect } from "../engineDrawing";
import { inFormula, watchTwice } from "../pressedTwice";
import type { ChartTold } from "../sheetCharts";
import { partAt, type ChartPart, type Drawing } from "./part";

type Chosen = { kind: string; id: number } | null;
type Seen = { selectedObject?: Chosen; editor?: { text?: string } | null; window?: [number, number]; grid?: Rect };
type Book = { activeSheet: number; sheets: { zoom?: number; charts?: ChartTold[] }[] };

/** How far off a chart's edge a press is still on it, in the engine's points. */
const slack = 6;
const same = (one: Chosen, other: Chosen) => one?.id === other?.id && one?.kind === other?.kind;
/** Whether a cell is being written in, but for a formula. */
const writes = (seen: Seen) => Boolean(seen.editor) && !inFormula(seen);
/** The shapes of the mouse over an object and the marks around one chosen: over the edge of the cells chosen it has one of them too. */
const overObject = /^(?:move|(?:ew|ns|nwse|nesw)-resize)$/u;

/** The chart chosen where the press is on it, and what of it is there. */
async function chartAt(control: EngineControl, canvas: HTMLCanvasElement, event: PointerEvent): Promise<{ part: ChartPart | null } | null> {
  const { selectedObject, window: engine, grid } = (await control.uiInspect()) as Seen;
  if (selectedObject?.kind !== "chart" || !engine) return null;
  // The engine tells where one stands as it is chosen, and draws it anew.
  const { rect } = ((await control.request("ui.object.select", { kind: "chart", id: selectedObject.id }).catch(() => null)) ?? {}) as { rect?: Rect };
  if (!rect) return null;
  const box = canvas.getBoundingClientRect(), scale = box.width / engine[0], own = canvas.width / box.width;
  const [x, y] = [(event.clientX - box.x) / scale, (event.clientY - box.y) / scale];
  if (x < rect[0] - slack || y < rect[1] - slack || x > rect[0] + rect[2] + slack || y > rect[1] + rect[3] + slack) return null;
  const pixels = (points: number) => Math.round(points * scale * own);
  const at = rect.map(pixels) as Rect, cells = grid ? [pixels(grid[0]), pixels(grid[1]), pixels(grid[0] + grid[2]), pixels(grid[1] + grid[3])] as Rect : ([0, 0, canvas.width, canvas.height] as Rect);
  const [image, book] = await Promise.all([drawnAt(canvas, at, cells).catch(() => null), control.execute("document.inspect", {}) as Promise<Book>]);
  const sheet = book.sheets[book.activeSheet], chart = sheet?.charts?.find(({ id }) => id === selectedObject.id);
  if (!image || !chart) return { part: null };
  const seen = { left: at[0] >= cells[0], top: at[1] >= cells[1], right: at[0] + at[2] <= cells[2], bottom: at[1] + at[3] <= cells[3] };
  const drawing: Drawing = { image, own, unit: own * ((sheet.zoom ?? 100) / 100), seen };
  return { part: partAt(drawing, pixels(x) - at[0], pixels(y) - at[1], chart) };
}

/** Has `opens` open the chart editor by a double press on a chart of the workbook open, at the part of it pressed where that is known. */
export function useChartPressed(control: EngineControl | null, opens: (part: ChartPart | null) => void): void {
  const opening = useRef(opens);
  opening.current = opens;
  useEffect(() => {
    if (!control) return;
    // The object chosen by what the engine last told, and whether a cell is written in; and, as of before the presses in a row, the same, and whether they are over an object.
    let chosen: Chosen = null, writing = false, was: Chosen = null, wrote = false, over = false;
    /** What is written in a cell going in. */
    let entering: Promise<unknown> | null = null;
    /** Whether the person last pressed, and not a key. */
    let pressed = false;
    const stop = watchTwice<Seen, { part: ChartPart | null }>(control, {
      tells: (seen) => {
        [chosen, writing] = [seen.selectedObject ?? null, writes(seen)];
        if (chosen && writing && pressed) entering ??= control.execute("file.saveBytes", { format: "xlsx" }).catch(() => null).finally(() => (entering = null));
      },
      begins: (_, canvas) => ([was, wrote, over, pressed] = [chosen, writing, overObject.test(canvas.style.cursor), true]),
      // Another object than before, or a cell where one was written in.
      known: () => (chosen ? !same(chosen, was) : wrote && !writing),
      // While a cell is written in the mouse is as over the cells wherever it is.
      mine: (known) => (known ? chosen?.kind === "chart" : over || wrote),
      find: async (canvas, event) => (await entering, chartAt(control, canvas, event)),
      opens: ({ part }) => opening.current(part),
    });
    const key = () => void (pressed = false);
    window.addEventListener("keydown", key, true);
    return () => (stop(), window.removeEventListener("keydown", key, true));
  }, [control]);
}
