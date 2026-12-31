// Which part of a chart is at a place of it. The engine says which chart was pressed and where it stands, not what of it
// is there, so that is read off what it has drawn: the title is the first words from the top, the legend and the axes'
// titles the first from their sides, and what is between the lines across is of the series whose colour it has.
import { coloursOf, kindOfChart, onAxes, type ChartTold } from "../sheetCharts";

/** A part of the chart editor's Customize, with what is chosen in it. */
export type ChartPart = { fold: "titles" | "series" | "legend"; titled?: "title" | "xTitle" | "yTitle"; series?: number };
type Side = "top" | "bottom" | "left" | "right";
/** From one pixel to another, both of it. */
type Box = { left: number; right: number; top: number; bottom: number };
/** A chart as drawn; `unit` pixels stand for one at its natural size, `own` for one of the screen, and the sides of it that are in sight are `seen`. */
export type Drawing = { image: ImageData; unit: number; own: number; seen: Record<Side, boolean> };

export function partAt({ image, unit, own, seen }: Drawing, x: number, y: number, chart: ChartTold): ChartPart | null {
  const { width, height, data } = image, { parts } = chart;
  const kind = kindOfChart(chart);
  const colourAt = (column: number, row: number): number => {
    const at = (Math.round(row) * width + Math.round(column)) * 4;
    return column < 0 || row < 0 || column >= width || row >= height || !data[at + 3] ? -1 : (data[at] << 16) | (data[at + 1] << 8) | data[at + 2];
  };
  const apart = (one: number, other: number) => Math.max(...[16, 8, 0].map((shift) => Math.abs(((one >> shift) & 255) - ((other >> shift) & 255))));
  // The colour behind it all is the commonest along its edge.
  const counts = new Map<number, number>();
  const count = (colour: number) => colour >= 0 && counts.set(colour, (counts.get(colour) ?? 0) + 1);
  const rim = Math.round(4 * own);
  for (let column = rim; column < width - rim; column += 2) count(colourAt(column, rim)), count(colourAt(column, height - 1 - rim));
  for (let row = rim; row < height - rim; row += 2) count(colourAt(rim, row)), count(colourAt(width - 1 - rim, row));
  const behind = [...counts].sort(([, one], [, other]) => other - one)[0]?.[0];
  if (behind === undefined) return null;
  const inked = (column: number, row: number) => {
    const colour = colourAt(column, row);
    return colour >= 0 && apart(colour, behind) > 8;
  };
  /** The first and the last pixel with something in it, of a line of the box across or down. */
  const spanOn = (across: boolean, line: number, { left, right, top, bottom }: Box): [number, number] | null => {
    const [from, to] = across ? [left, right] : [top, bottom];
    let first = -1, last = -1;
    for (let at = from; at <= to; at += 1) if (across ? inked(at, line) : inked(line, at)) [first, last] = [first < 0 ? at : first, at];
    return first < 0 ? null : [first, last];
  };
  /** The words nearest a side of the box, till a gap: null where that is more than such a part of the box, which no words are where more than words is in it. */
  const nearest = (box: Box, side: Side, gap: number, most = 0.5): Box | null => {
    const across = side === "top" || side === "bottom";
    const step = side === "top" || side === "left" ? 1 : -1, end = { top: box.bottom, bottom: box.top, left: box.right, right: box.left }[side];
    let from = -1, to = -1, low = Infinity, high = -1;
    for (let line = box[side], blank = 0; (end - line) * step >= 0 && !(from >= 0 && blank >= gap); line += step) {
      const span = spanOn(across, line, box);
      if (!span) blank += 1;
      else [from, to, low, high, blank] = [from < 0 ? line : from, line, Math.min(low, span[0]), Math.max(high, span[1]), 0];
    }
    if (from < 0 || Math.abs(to - from) > most * Math.abs(end - box[side])) return null;
    const [near, far] = step > 0 ? [from, to] : [to, from];
    return across ? { left: low, right: high, top: near, bottom: far } : { left: near, right: far, top: low, bottom: high };
  };
  // Within the round marks a chart chosen has on its edge.
  const rest: Box = { left: Math.round(7 * own), top: Math.round(7 * own), right: Math.round(width - 1 - 7 * own), bottom: Math.round(height - 1 - 7 * own) };
  const slack = 5 * unit;
  const on = (box: Box | null) => box !== null && x >= box.left - slack && x <= box.right + slack && y >= box.top - slack && y <= box.bottom + slack;
  /** Takes the words nearest a side off the rest, and says whether they are pressed. A legend's mark stands off its words, and an axis' numbers off the axis' title a little more. */
  const taken = (side: Side): boolean => {
    if (!seen[side]) return false;
    const words = nearest(rest, side, (side === "top" || side === "bottom" ? 4 : 6) * unit);
    if (!words) return false;
    const inner = { top: words.bottom + 1, bottom: words.top - 1, left: words.right + 1, right: words.left - 1 };
    rest[side] = inner[side];
    return on(words);
  };
  if (chart.title && taken("top")) return { fold: "titles", titled: "title" };
  if (parts && ["top", "bottom", "left", "right"].includes(parts.legend) && taken(parts.legend as Side)) return { fold: "legend" };
  if (onAxes(kind)) {
    if (parts?.xTitle && taken("bottom")) return { fold: "titles", titled: "xTitle" };
    if (parts?.yTitle && taken("left")) return { fold: "titles", titled: "yTitle" };
    // The lines across, or down where its bars lie: what is under them and to their left are the axes' numbers and names.
    const plot: Box = { left: Infinity, right: -1, top: Infinity, bottom: -1 };
    const reach = (across: boolean, from: number, to: number, first: number, last: number) => {
      for (let line = first; line <= last; line += 1) {
        for (let at = from, begun = from; at <= to + 1; at += 1) {
          if (at <= to && (across ? inked(at, line) : inked(line, at))) continue;
          if (at - begun > 0.4 * (to - from)) {
            const [columns, rows] = across ? [[begun, at - 1], [line, line]] : [[line, line], [begun, at - 1]];
            [plot.left, plot.right, plot.top, plot.bottom] = [Math.min(plot.left, columns[0]), Math.max(plot.right, columns[1]), Math.min(plot.top, rows[0]), Math.max(plot.bottom, rows[1])];
          }
          begun = at + 1;
        }
      }
    };
    reach(true, rest.left, rest.right, rest.top, rest.bottom);
    reach(false, rest.top, rest.bottom, rest.left, rest.right);
    if (plot.right >= 0) {
      const away = 2 * unit;
      if (y > plot.bottom + away) return on(nearest({ ...rest, top: Math.round(plot.bottom + away) }, "top", 4 * unit, 1)) ? { fold: "titles", titled: "xTitle" } : null;
      if (x < plot.left - away) return on(nearest({ ...rest, right: Math.round(plot.left - away) }, "right", 6 * unit, 1)) ? { fold: "titles", titled: "yTitle" } : null;
    }
  }
  // A series by its colour, as near as a line is pressed: its own, or the theme's in their order.
  const colours = coloursOf(chart).map((colour) => parseInt(colour?.slice(1) ?? "", 16));
  for (let away = 0; away <= 4 * unit; away += 1) {
    for (let across = -away; across <= away; across += 1) {
      for (let down = -away; down <= away; down += Math.abs(across) === away || !away ? 1 : 2 * away) {
        const colour = colourAt(x + across, y + down);
        const series = colour < 0 ? -1 : colours.findIndex((one) => one >= 0 && apart(one, colour) < 4);
        if (series >= 0) return { fold: "series", series };
      }
    }
  }
  // A slice, or a bar of a colour not told: more than a line, all of one colour.
  const here = colourAt(x, y), wide = Math.round(2 * unit);
  return inked(x, y) && [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([across, down]) => apart(colourAt(x + across * wide, y + down * wide), here) < 4) ? { fold: "series" } : null;
}
