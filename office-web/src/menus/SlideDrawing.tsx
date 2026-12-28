// Insert › Line › Curve, Polyline and Scribble of a presentation: a line drawn
// on the slide with the pointer. Curve and Polyline put a point at each press,
// the line to the next following the pointer, and end with a double press or
// Enter, or with a press on the first point, which closes the shape and fills
// it; Scribble draws as the pointer is dragged and ends as it is let go. Esc
// lets it be. A text box is dragged the same way (drawnBox.ts). The new shape
// is chosen, and the next press is the pointer's again; where the engine won't
// take it, the person is told why, as by any line of the menus. The
// presentations' engine makes such a line of its points (shape.freeform) and
// draws nothing with the pointer itself, so the page lays a sheet over the slide
// while it is drawn, the slide's place and scale on the screen the engine's own
// (slideRect, canvasScale).
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { drawn as pictured, together, type Call } from "../engineCalls";
import type { EngineControl } from "../engine";
import { keysForBox, type BoxKeys } from "./boxKeys";
import { boxOf, drawingNow, firstBox, noteDrawing } from "./drawnBox";
import "./slide-drawing.css";

export type Drawn = "curve" | "polyline" | "scribble" | "textBox";
type Point = [number, number];
/** Where the slide is on the screen and how many pixels a point is; the sheet over what the slide is shown in, and not its list. */
type Place = { left: number; top: number; scale: number; sheet: { left: number; top: number; width: number; height: number } };

/** How near the first point a press closes the line, in pixels. */
const CLOSES = 6;
/** How far the pointer goes before a scribble takes another point, in pixels. */
const STEP = 3;

const near = ([x, y]: Point, [u, v]: Point, by: number) => Math.hypot(x - u, y - v) <= by;

/** A path through the points: straight between them, or a curve through each (Catmull-Rom, as Bézier curves). */
function pathOf(points: Point[], smooth: boolean, closed = false): string {
  if (!points.length) return "";
  const [first, ...rest] = points;
  if (!smooth || points.length < 3) return `M${first.join(" ")}${rest.map((p) => `L${p.join(" ")}`).join("")}${closed ? "Z" : ""}`;
  const at = (n: number) => points[closed ? (n + points.length) % points.length : Math.max(0, Math.min(points.length - 1, n))];
  let d = `M${first.join(" ")}`;
  for (let n = 0; n < points.length - (closed ? 0 : 1); n += 1) {
    const [p0, p1, p2, p3] = [at(n - 1), at(n), at(n + 1), at(n + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1.join(" ")} ${c2.join(" ")} ${p2.join(" ")}`;
  }
  return d;
}

/** The box between two points. */
const boxed = ([[x, y], [u, v] = [x, y]]: Point[]) => `M${x} ${y}H${u}V${v}H${x}Z`;

function Sheet({ kind, place, onDrawing, onDone }: { kind: Drawn; place: Place; onDrawing: (finish: () => void) => void; onDone: (points: Point[] | null, closed: boolean) => void }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [pointer, setPointer] = useState<Point | null>(null);
  const drawn = useRef<Point[]>([]);
  const down = useRef(false);
  const { sheet } = place;
  const here = (event: { clientX: number; clientY: number }): Point => [event.clientX - sheet.left, event.clientY - sheet.top];
  const put = (all: Point[]) => setPoints((drawn.current = all));
  // Two presses at the end of a curve or a polyline put the last point twice.
  const ended = (all: Point[]) => all.filter((point, n) => n === 0 || !near(point, all[n - 1], 2));
  const finish = useRef((all: Point[], closed = false) => onDone(all.length >= 2 ? all : null, closed));
  finish.current = (all: Point[], closed = false) => onDone(all.length >= 2 ? all : null, closed);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      // A text box's are heard from before it is drawn on (boxKeys.ts).
      if (kind === "textBox") return;
      if (event.key !== "Escape" && event.key !== "Enter") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") finish.current([]);
      else finish.current(ended(drawn.current));
    };
    // A press anywhere else — the menus, the slides' list — lets the line be, as a new window size does.
    const away = (event: PointerEvent) => !(event.target instanceof Element && event.target.closest(".slide-drawing")) && finish.current([]);
    const resized = () => finish.current([]);
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", resized);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("resize", resized);
    };
  }, []);
  const smooth = kind !== "polyline";
  // Drawn as the pointer is dragged, not from press to press.
  const dragged = kind === "scribble" || kind === "textBox";
  const shown = dragged || !pointer ? points : [...points, pointer];
  return (
    <div className="slide-drawing" style={{ left: sheet.left, top: sheet.top, width: sheet.width, height: sheet.height }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const point = here(event);
        if (dragged) {
          down.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          onDrawing(() => finish.current(ended(drawn.current)));
          return put([point]);
        }
        if (points.length >= 2 && near(point, points[0], CLOSES)) return finish.current(ended(points), true);
        put([...points, point]);
      }}
      onPointerMove={(event) => {
        const point = here(event);
        if (!dragged) return setPointer(point);
        if (kind === "textBox") return void (down.current && put([points[0], point]));
        if (down.current && !near(point, points[points.length - 1] ?? [-99, -99], STEP)) put([...points, point]);
      }}
      onPointerUp={() => {
        if (!dragged || !down.current) return;
        down.current = false;
        const [from, to = from] = drawn.current;
        finish.current(kind === "textBox" ? [from, to] : drawn.current);
      }}
      onDoubleClick={() => !dragged && finish.current(ended(drawn.current))}>
      <svg width={sheet.width} height={sheet.height} aria-hidden="true">
        <path d={kind === "textBox" ? (shown.length ? boxed(shown) : "") : pathOf(shown, smooth)} />
      </svg>
    </div>
  );
}

/** How the line drawn is put in the file: the menus' own way (Doing's run), which says why where the engine won't. */
type Put = (command: string, params: object) => Promise<unknown>;
type Drawing = { kind: Drawn; place: Place; put: Put };

/** The drawing of a line on a presentation's slide, and the sheet it is drawn on while it is. */
export function useSlideDrawing(control: EngineControl | null): { draw: (kind: Drawn, put: Put) => void; sheet: ReactNode } {
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const on = drawing?.kind ?? null;
  // The toolbar, drawn with this, has the tool pressed.
  if (drawingNow() !== on) noteDrawing(on);
  // A text box's keys (boxKeys.ts), from the press that takes its tool on till they are the engine's again.
  const keys = useRef<BoxKeys | null>(null);
  const dragged = useRef<(() => void) | null>(null);
  const letGo = useCallback(() => (keys.current?.left(), (keys.current = null), undefined), []);
  useEffect(() => () => (noteDrawing(null), letGo()), [letGo]);
  /** Puts a text box in the slide, and what was written since in it, once its caret is there. */
  const box = useCallback((put: Put, calls: Call[]) => {
    const written = keys.current;
    keys.current = null;
    void together({ execute: (command, params = {}) => put(command, params) }, calls).then(pictured).then(() => written?.into(), () => written?.left());
  }, []);
  const done = useCallback(({ kind, place, put }: Drawing, points: Point[] | null, closed = false) => {
    setDrawing(null);
    if (!points || !control) return letGo();
    // The sheet's pixels as the slide's points.
    const onSlide = points.map(([x, y]) => [x + place.sheet.left - place.left, y + place.sheet.top - place.top].map((at) => Math.round((at / place.scale) * 10) / 10));
    if (kind === "textBox") return box(put, boxOf(onSlide));
    void put("shape.freeform", { points: onSlide, closed, smooth: kind !== "polyline" });
  }, [control, letGo, box]);
  const draw = useCallback((kind: Drawn, put: Put) => {
    if (!control) return;
    letGo();
    dragged.current = null;
    const canvas = document.querySelector<HTMLCanvasElement>(".office-stage canvas:not([hidden])");
    // What a text box's keys did, in the middle of the slide or let be: at once, or, the keys faster, as soon as it is known where the slide stands.
    let ends: ((put: boolean) => void) | null = null, early: boolean | null = null;
    const byKeys = (put: boolean) => (ends ? ends(put) : void (early = put));
    if (kind === "textBox") keys.current = keysForBox(control, canvas, { put: () => byKeys(true), ends: () => byKeys(false), drawn: () => dragged.current });
    void (control.uiInspect() as Promise<{ slideRect?: number[]; canvasRect?: number[]; canvasScale?: number; ui?: { view?: string } } | null>).then((seen) => {
      const stage = document.querySelector<HTMLElement>(".office-stage")?.getBoundingClientRect();
      if (early === false) return letGo();
      // Where all the slides are laid out, or one with its notes, there is none to draw on: a box goes in the slide's middle.
      const drawnOn = kind !== "textBox" || seen?.ui?.view === "normal" || seen?.ui?.view === "outline";
      if (!drawnOn || !seen?.slideRect || !seen.canvasScale || !canvas || !stage) {
        return void (kind === "textBox" && box(put, [["insert.textBox", { rect: [480 - firstBox[0] / 2, 270 - firstBox[1] / 2, ...firstBox] }]]));
      }
      const at = canvas.getBoundingClientRect();
      const [x, y, wide, high] = seen.canvasRect ?? [0, 0, at.width, at.height];
      const left = Math.max(stage.left, at.left + x), top = Math.max(stage.top, at.top + y);
      const width = Math.min(stage.right, at.left + x + wide) - left, height = Math.min(stage.bottom, at.top + y + high) - top;
      const [slideX, slideY, slideWide, slideHigh] = seen.slideRect, scale = seen.canvasScale;
      const slide = { left: at.left + slideX, top: at.top + slideY };
      const middle: Point = [slide.left + (slideWide - firstBox[0] * scale) / 2 - left, slide.top + (slideHigh - firstBox[1] * scale) / 2 - top];
      const now: Drawing = { kind, put, place: { ...slide, scale, sheet: { left, top, width, height } } };
      ends = (put) => done(now, put ? [middle, middle] : null);
      if (early) ends(true);
      else setDrawing(now);
    }, () => letGo());
  }, [control, letGo, box, done]);
  return {
    draw,
    sheet: drawing && (
      <Sheet key={drawing.kind} kind={drawing.kind} place={drawing.place} onDrawing={(finish) => void (dragged.current = finish)}
        onDone={(points, closed) => done(drawing, points, closed)} />
    ),
  };
}
