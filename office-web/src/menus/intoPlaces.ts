// The places for pictures a slide's layout has, and a picture put into one or beside them.
import { showPlaying } from "../showPlaying";

export type Execute = (command: string, params?: object) => Promise<unknown>;
type Rect = [left: number, top: number, width: number, height: number];
type Shape = { id: number; box: Rect; rotation?: number; kind: string; placeholder?: string; text?: string };
type OnSlide = { shapes: Shape[]; chosen: number[] };
/** The slide shown: where it is drawn on the engine's canvas, in the engine's points, and what is on it, the topmost last. */
export type Slide = OnSlide & { window: [number, number]; rect: Rect; scale: number };
/** A point of the page over the engine's canvas. */
export type At = { canvas: HTMLCanvasElement; x: number; y: number };

const isPlace = ({ placeholder }: Shape) => placeholder === "pic";
const isEmpty = (shape: Shape) => isPlace(shape) && shape.kind === "placeholder" && !shape.text;

async function onSlide(execute: Execute): Promise<OnSlide> {
  const { selection } = (await execute("document.inspect")) as { selection: { slide: number; shapes?: number[] } };
  const { shapes = [] } = (await execute("slide.inspect", { index: selection.slide })) as { shapes?: Shape[] };
  return { shapes, chosen: selection.shapes ?? [] };
}

/** Null where the engine shows something else than the slide to edit. */
export async function slideShown({ execute, uiInspect }: { execute: Execute; uiInspect: () => Promise<unknown> }): Promise<Slide | null> {
  const seen = (await uiInspect()) as { window: [number, number]; slideRect?: Rect | null; canvasScale?: number; showing?: unknown; dialog?: unknown };
  if (!seen.slideRect || !seen.canvasScale || seen.showing || seen.dialog || showPlaying()) return null;
  return { window: seen.window, rect: seen.slideRect, scale: seen.canvasScale, ...(await onSlide(execute)) };
}

/** The empty place for a picture under a point, where nothing else on the slide lies over it. */
export function placeUnder({ window, rect, scale, shapes }: Slide, { canvas, x, y }: At): Shape | null {
  const { left, top, width } = canvas.getBoundingClientRect();
  const points = window[0] / width;
  const [across, down] = [((x - left) * points - rect[0]) / scale, ((y - top) * points - rect[1]) / scale];
  const holds = ({ box: [from, over, wide, high], rotation = 0 }: Shape) => {
    // Turned back round its middle, where the shape is turned.
    const [turn, dx, dy] = [(-rotation * Math.PI) / 180, across - from - wide / 2, down - over - high / 2];
    return Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) <= wide / 2 && Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn)) <= high / 2;
  };
  const shape = [...shapes].reverse().find(holds);
  return shape && isEmpty(shape) ? shape : null;
}

/** A place is chosen, empty or with its picture: the engine puts the next picture in there, wherever it is let go. */
export const placeChosen = ({ shapes, chosen }: OnSlide) => shapes.some((shape) => isPlace(shape) && chosen.includes(shape.id));

/**
 * A picture put on the slide: into the empty place that is chosen, else beside what is there. The engine would put it
 * in a chosen place that has its picture too, and that picture, put in a moment before and still chosen, was lost.
 */
export async function putPicture(execute: Execute, run: Execute, picture: { data: string; name?: string }): Promise<unknown> {
  const { shapes, chosen } = await onSlide(execute).catch((): OnSlide => ({ shapes: [], chosen: [] }));
  if (shapes.some((shape) => isPlace(shape) && !isEmpty(shape) && chosen.includes(shape.id))) await execute("edit.deselect");
  return run("insert.picture", picture);
}
