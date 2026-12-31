// A presentation's shapes and its straight, elbow and curved lines drawn with the pointer (SlideDrawing.tsx), as a text
// box is (drawnBox.ts): picked in Insert › Shape or Line, or in the toolbar's, one is put in where and as large as the
// person drags it, a line from where the pointer went down to where it was let go; pressed without a drag, or put in by
// Enter, it is of a first size. With Shift held a shape is as wide as it is high, and a line level, upright or halfway.
import type { Call } from "../engineCalls";
import { PRESS } from "./drawnBox";
import type { Do } from "./types";
import { stopZooming } from "./zoomTool";

/** A shape by the preset Office keeps it as; `line` where it goes from one end to the other, `arrow` with a head at the second. */
export type DrawnShape = { preset: string; line?: true; arrow?: true };
/** What can be drawn on a slide: a line by its points, a text box, or a shape. */
export type Drawn = "curve" | "polyline" | "scribble" | "textBox" | DrawnShape;
type Point = [number, number];

/** What the menus' lines and the toolbar's do to have the person draw. */
export const draws = (what: Drawn): Do => (doing) => (stopZooming(), doing.draw?.(what));

/** The tool of the toolbar that has it pressed while it is drawn. */
export const toolOf = (what: Drawn): "textBox" | "line" | "shape" =>
  (what === "textBox" ? what : typeof what === "string" || what.line ? "line" : "shape");

/** One at first, in points: a line through the middle of nothing is level, an elbow or a curve as wide and half as high. */
export const firstShape = ({ preset, line }: DrawnShape): readonly [number, number] => (!line ? [160, 100] : /^(?:bent|curved)/u.test(preset) ? [200, 100] : [200, 0]);

/** Where the pointer is taken to be with Shift held. */
export function squared([x, y]: Point, [u, v]: Point, line?: boolean): Point {
  const [wide, high] = [Math.abs(u - x), Math.abs(v - y)], most = Math.max(wide, high);
  // Within an eighth of a turn of level or upright, a line is that; else both ways are as long.
  if (line && Math.min(wide, high) < most * Math.tan(Math.PI / 8)) return wide > high ? [u, y] : [x, v];
  return [x + Math.sign(u - x || 1) * most, y + Math.sign(v - y || 1) * most];
}

/** What puts a shape in the slide between where the pointer went down and where it was let go, in the slide's points. */
export function shapeOf([[x, y], [u, v]]: number[][], what: DrawnShape): Call[] {
  const { preset, line, arrow } = what, drawn = Math.abs(u - x) >= PRESS || Math.abs(v - y) >= PRESS;
  const [w, h] = drawn ? [Math.abs(u - x), Math.abs(v - y)] : firstShape(what);
  // A shape dragged along one way only is there to be seen and taken hold of all the same.
  const rect = [drawn ? Math.min(x, u) : x, drawn ? Math.min(y, v) : y, line ? w : Math.max(w, 1), line ? h : Math.max(h, 1)];
  const calls: Call[] = [["shape.insert", { preset, rect }]];
  // Turned over once either way, and half round where it goes both back and up: of two turns over the undo tells one (deckUndo.ts).
  const [back, up] = [line && drawn && u < x, line && drawn && v < y];
  if (back && up) calls.push(["shape.rotate", { by: 180 }]);
  else if (back || up) calls.push(["shape.flip", { axis: back ? "h" : "v" }]);
  if (arrow) calls.push(["shape.line", { tail: "triangle" }]);
  return calls;
}

/** What is seen of it while it is dragged: a line as it will go, a shape by its box. */
export function outlineOf([[x, y], [u, v] = [x, y]]: Point[], what: DrawnShape | "textBox"): string {
  if (what === "textBox" || !what.line) return `M${x} ${y}H${u}V${v}H${x}Z`;
  const half = (x + u) / 2;
  if (what.preset.startsWith("bent")) return `M${x} ${y}H${half}V${v}H${u}`;
  if (what.preset.startsWith("curved")) return `M${x} ${y}C${half} ${y} ${half} ${v} ${u} ${v}`;
  return `M${x} ${y}L${u} ${v}`;
}
