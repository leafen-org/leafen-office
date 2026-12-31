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

/** How far a point of the page is from a shape's middle, in the slide's points, turned back with the shape where that is turned. */
function fromMiddle({ window, rect, scale }: Slide, { canvas, x, y }: At, { box: [from, over, wide, high], rotation = 0 }: Shape): [number, number] {
  const { left, top, width } = canvas.getBoundingClientRect();
  const points = window[0] / width;
  const [dx, dy] = [((x - left) * points - rect[0]) / scale - from - wide / 2, ((y - top) * points - rect[1]) / scale - over - high / 2];
  const turn = (-rotation * Math.PI) / 180;
  return [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
}

/** The place for a picture under a point, empty or with its picture, where nothing else on the slide lies over it. */
export function placeUnder(slide: Slide, at: At): (Shape & { empty: boolean }) | null {
  const shape = [...slide.shapes].reverse().find((one) => {
    const [dx, dy] = fromMiddle(slide, at, one);
    return Math.abs(dx) <= one.box[2] / 2 && Math.abs(dy) <= one.box[3] / 2;
  });
  return shape && isPlace(shape) ? { ...shape, empty: isEmpty(shape) } : null;
}

/** The picture the engine draws in an empty place, in the slide's points: how large, by the place's shorter side, and how far over its middle. */
function markOf({ box: [, , wide, high] }: Shape): { size: number; over: number } {
  const size = Math.min(50, 0.18 * Math.min(wide, high));
  return { size, over: 0.29 * size };
}
/** The least half of what a finger presses, in the page's pixels; and the most of a small place's side, which is left to choose and move it by. */
const finger = 24, most = 1 / 3;

/** Whether a point is on the picture drawn in the middle of an empty place, which is its button. */
export function onMark(slide: Slide, at: At, place: Shape): boolean {
  const { size, over } = markOf(place);
  const [dx, dy] = fromMiddle(slide, at, place);
  const pixels = (slide.scale * at.canvas.getBoundingClientRect().width) / slide.window[0];
  const half = Math.min(Math.max(size / 2 + 6 / pixels, finger / pixels), most * Math.min(place.box[2], place.box[3]));
  return Math.abs(dx) <= half && Math.abs(dy + over) <= half;
}

/** Where a place's middle is on the page. */
export function middleOf({ window, rect, scale }: Slide, canvas: HTMLCanvasElement, { box: [from, over, wide, high] }: Shape): { x: number; y: number } {
  const { left, top, width } = canvas.getBoundingClientRect();
  const pixels = width / window[0];
  return { x: left + (rect[0] + (from + wide / 2) * scale) * pixels, y: top + (rect[1] + (over + high / 2) * scale) * pixels };
}

/** A place is chosen, empty or with its picture: the engine puts the next picture in there, wherever it is let go. */
export const placeChosen = ({ shapes, chosen }: OnSlide) => shapes.some((shape) => isPlace(shape) && chosen.includes(shape.id));

/** The one thing chosen, where that is an empty place. */
export const emptyChosen = ({ shapes, chosen }: OnSlide) => (chosen.length === 1 && shapes.find((shape) => shape.id === chosen[0] && isEmpty(shape))) || null;

/**
 * What Enter does with an empty place chosen, as PicturePlaces.tsx has it: `maybe`, the slide shown has places, so that
 * the key waits till it is known whether one is chosen (slideKeys.ts); `open` shows the ways to choose a picture for the
 * one that is, and answers whether one was.
 */
export const enterPlace = { maybe: false, open: async () => false };
/** Whether the slide shown has places for pictures. */
export const hasPlaces = async (execute: Execute): Promise<boolean> => (await onSlide(execute)).shapes.some(isPlace);

/**
 * A picture put on the slide: into the empty place that is chosen, else beside what is there. The engine would put it
 * in a chosen place that has its picture too, and that picture, put in a moment before and still chosen, was lost.
 */
export async function putPicture(execute: Execute, run: Execute, picture: { data: string; name?: string }): Promise<unknown> {
  const { shapes, chosen } = await onSlide(execute).catch((): OnSlide => ({ shapes: [], chosen: [] }));
  if (shapes.some((shape) => isPlace(shape) && !isEmpty(shape) && chosen.includes(shape.id))) await execute("edit.deselect");
  return run("insert.picture", picture);
}
