// A presentation's text box drawn with the pointer (SlideDrawing.tsx), and whether a drawing is on. Pressed, the
// toolbar's Text box — Insert's line of it too — puts nothing in by itself: it stays pressed till the box is drawn
// where and as large as the person drags it, or, pressed without a drag, put there as wide as a box is at first. The
// caret is in it. Esc, the toolbar's arrow or a press off the slide ends it with nothing put in.
import type { Call } from "../engineCalls";

let now: string | null = null;
/** What is being drawn on the slide now: the toolbar's tool of it is pressed, and its arrow is not. */
export const drawingNow = (): string | null => now;
export const noteDrawing = (kind: string | null): void => void (now = kind);

/** A box at first, in points: its width, and a height the engine makes a line's. */
export const firstBox = [300, 50] as const;
/** A drag of less than this many points either way is a press: a hand moves a little. */
export const PRESS = 5;
/** A box is no narrower than a letter or two; as low as a line it is left to the engine, which makes it a line's height. */
const NARROW = 20;
const LINE = 30;

/** What puts a box in the slide between where the pointer went down and where it was let go, in the slide's points. */
export function boxOf([[x, y], [u, v]]: number[][]): Call[] {
  const [w, h] = [Math.abs(u - x), Math.abs(v - y)];
  if (w < PRESS && h < PRESS) return [["insert.textBox", { rect: [x, y, ...firstBox] }]];
  const box = { x: Math.min(x, u), y: Math.min(y, v), w: Math.max(w, NARROW), h };
  const put: Call = ["insert.textBox", { rect: [box.x, box.y, box.w, box.h] }];
  // The engine's own box is as high as its words, whatever it is given: this one is as high as it was drawn.
  return h <= LINE ? [put] : [put, ["format.autofit", { mode: "none" }], ["shape.setBounds", box]];
}
