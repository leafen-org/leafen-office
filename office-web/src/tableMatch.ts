// What a sheet's cells held in the version before it, and which cell of a
// document's table is which (edits.ts), with the rows and the columns put in
// or taken out between the two paired first: a row taken out
// moves every one under it up, and none of those changed. The file says
// nothing of rows put in or taken out, so they are told by what the cells hold:
// the columns first, by the values in each whatever their rows, then the rows
// by their cells. A few cells are taken to have changed where they are rather
// than to have moved: nothing that changed goes unmarked for a guess.

import type { NumberFormat } from "./numberFormats";

/** What cells hold, by "row,column" from zero (cellValues.ts). */
type Cells = Map<string, string>;
/** The format each cell with a number shows it in, the same way, of the two versions; and what a number is shown as in one. */
type Formats = { before: Map<string, NumberFormat>; now: Map<string, NumberFormat>; said: (value: string, format: NumberFormat) => string };
/** A row or a column: its cells' places along it in order, and what each holds, by number. */
type Line = { places: number[]; values: number[] };
type Differ = (one: Line, other: Line) => number;

/** What a run of rows or columns put in or taken out is taken to weigh, in cells changed: more than a cell or two moved do. */
const RUN = 2;
/** The most steps a pairing takes; past it what differs is compared where it stands. */
const MOST = 60_000_000;
/** The most pairs of rows, or of columns, weighed at once. */
const MOST_PAIRS = 2_000_000;

function linesOf(cells: Cells, across: 0 | 1, number: (value: string) => number): Line[] {
  const lines: Line[] = [];
  const found = [...cells].map(([at, value]) => {
    const [row, column] = at.split(",").map(Number);
    return across ? [column, row, number(value)] : [row, column, number(value)];
  }).sort((one, other) => one[0] - other[0] || one[1] - other[1]);
  for (const [line, place, value] of found) {
    while (lines.length <= line) lines.push({ places: [], values: [] });
    lines[line].places.push(place);
    lines[line].values.push(value);
  }
  return lines;
}

/** How many cells of two rows hold another thing at the same place. */
const byPlace: Differ = (one, other) => {
  let [at, to, differ] = [0, 0, 0];
  while (at < one.places.length || to < other.places.length) {
    const [here, there] = [one.places[at] ?? Infinity, other.places[to] ?? Infinity];
    if (here !== there || one.values[at] !== other.values[to]) differ++;
    if (here <= there) at++;
    if (there <= here) to++;
  }
  return differ;
};

/** How many of two columns' values the other hasn't, wherever they stand; the columns' values are in order (sorted). */
const byValues: Differ = (one, other) => {
  let [at, to, shared] = [0, 0, 0];
  while (at < one.values.length && to < other.values.length) {
    if (one.values[at] === other.values[to]) (shared++, at++, to++);
    else if (one.values[at] < other.values[to]) at++;
    else to++;
  }
  return Math.max(one.values.length, other.values.length) - shared;
};
const sorted = (lines: Line[]) => lines.map(({ places, values }): Line => ({ places, values: [...values].sort((one, other) => one - other) }));

const keyOf = ({ places, values }: Line) => `${places.join()};${values.join()}`;

/**
 * Where each line of the version before is in the one after it, or -1 for one taken out: the pairing that leaves the
 * fewest cells changed. `open` where no line used follows either's: one past the other's last was emptied, or written in.
 */
function paired(before: Line[], now: Line[], differ: Differ, open = true): number[] {
  const same = (at: number, to: number) => at >= 0 && to >= 0 && at < before.length && to < now.length && !differ(before[at], now[to]);
  let head = 0;
  while (same(head, head)) head++;
  let tail = 0;
  while (before.length - tail > head && now.length - tail > head && same(before.length - 1 - tail, now.length - 1 - tail)) tail++;
  const [old, next] = [before.slice(head, before.length - tail), now.slice(head, now.length - tail)];
  const ends = open && !tail;
  const middle = !old.length ? [] : (heavy(old, next) ? apart(old, next, differ, ends) : null) ?? least(old, next, differ, ends);
  return before.map((_, at) => (at < head ? at : at >= head + old.length ? at + now.length - before.length : middle[at - head] < 0 ? -1 : head + middle[at - head]));
}

const cellsIn = (lines: Line[]) => lines.reduce((sum, line) => sum + line.values.length, 0);
const heavy = (old: Line[], next: Line[]) => old.length * next.length > MOST_PAIRS || cellsIn(old) * next.length + cellsIn(next) * old.length > MOST;

/** Too many to weigh each against each: a stretch at a time, between the lines each version has once; with none, where they stand. */
function apart(old: Line[], next: Line[], differ: Differ, open: boolean): number[] {
  const anchors = onlyOnes(old.map(keyOf), next.map(keyOf));
  if (!anchors.length) return old.map((_, at) => (at < next.length || open ? at : -1));
  const found: number[] = [];
  let past = 0;
  for (const [from, to] of [...anchors, [old.length, next.length]]) {
    const last = from === old.length;
    for (const there of paired(old.slice(found.length, from), next.slice(past, to), differ, open && last)) found.push(there < 0 ? -1 : past + there);
    if (!last) found.push(to);
    past = to + 1;
  }
  return found;
}

/** Where each thing stands that both lists have, and have once, in the longest run of them that keeps the order of both. */
export function onlyOnes<T>(before: T[], now: T[]): [number, number][] {
  const once = (list: T[]) => {
    const at = new Map<T, number>();
    list.forEach((one, index) => at.set(one, at.has(one) ? -1 : index));
    return at;
  };
  const there = once(now);
  const pairs: [number, number][] = [];
  for (const [one, from] of once(before)) {
    const to = there.get(one) ?? -1;
    if (from >= 0 && to >= 0) pairs.push([from, to]);
  }
  // The run that ends lowest of each length, and what each came after.
  const ends: number[] = [];
  const after: number[] = [];
  pairs.forEach(([, to], index) => {
    let [low, high] = [0, ends.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (pairs[ends[middle]][1] < to) low = middle + 1;
      else high = middle;
    }
    after[index] = low ? ends[low - 1] : -1;
    ends[low] = index;
  });
  const run: [number, number][] = [];
  for (let at = ends.at(-1) ?? -1; at >= 0; at = after[at]) run.push(pairs[at]);
  return run.reverse();
}

const [PAIR, OUT, IN] = [0, 1, 2];

/** Each weighed against each. */
function least(old: Line[], next: Line[], differ: Differ, open: boolean): number[] {
  const width = next.length + 1;
  const weigh = (line: Line) => Math.max(1, line.values.length);
  // The fewest cells changed from each two lines on, by the step taken before them: a run goes on for nothing more.
  const left = [PAIR, OUT, IN].map(() => new Float64Array((old.length + 1) * width));
  const steps = [PAIR, OUT, IN].map(() => new Uint8Array((old.length + 1) * width));
  for (let at = old.length; at >= 0; at--) {
    for (let to = next.length; to >= 0; to--) {
      const here = at * width + to;
      const [more, others] = [at < old.length, to < next.length];
      if (!more && !others) continue;
      const pair = more && others ? differ(old[at], next[to]) + left[PAIR][here + width + 1]
        : !open ? Infinity : more ? old[at].values.length + left[PAIR][here + width] : next[to].values.length + left[PAIR][here + 1];
      const gone = more ? weigh(old[at]) + left[OUT][here + width] : Infinity;
      const came = others ? weigh(next[to]) + left[IN][here + 1] : Infinity;
      for (const amid of [PAIR, OUT, IN]) {
        const [out, into] = [gone + (amid === OUT ? 0 : RUN), came + (amid === IN ? 0 : RUN)];
        const fewest = Math.min(pair, out, into);
        left[amid][here] = fewest;
        steps[amid][here] = fewest === pair ? PAIR : fewest === out ? OUT : IN;
      }
    }
  }
  const found: number[] = [];
  for (let to = 0, amid = PAIR; found.length < old.length;) {
    // Past the last of the other's, the rest were emptied where they were.
    amid = to > next.length ? PAIR : steps[amid][found.length * width + to];
    if (amid === IN) to++;
    else found.push(amid === OUT ? -1 : to++);
  }
  return found;
}

/**
 * Where each column and each row of the version before is in the one after it, or -1; the columns first, and the rows by
 * them. `open` for a sheet, whose last rows are emptied where they are and not taken out of it, as a table's are.
 */
function linesPaired(before: Cells, now: Cells, open = true): { rows: number[]; columns: number[] } {
  const numbers = new Map<string, number>();
  const number = (value: string) => numbers.get(value) ?? (numbers.set(value, numbers.size), numbers.size - 1);
  const columns = paired(sorted(linesOf(before, 1, number)), sorted(linesOf(now, 1, number)), byValues, open);
  const across = moved(before, (row, column) => [row, columns[column]]);
  const rows = paired(linesOf(across, 0, number), linesOf(now, 0, number), byPlace, open);
  return { rows, columns };
}

/**
 * The cells of a sheet that hold another thing than in the version before, by "row,column", with what each held: "" for
 * one new, or in a row or column put in. With `formats`, also those that show the number they held in another format,
 * which may read as another thing ("0.15" and "15%"); a number held is told as it was shown.
 */
export function cellsChanged(before: Cells, now: Cells, formats?: Formats): Cells {
  const inPlace = changes(before, now);
  // Fewer than a run put in or taken out could account for.
  if (inPlace.size <= RUN) return formats ? shownElse(inPlace, before, formats.before, formats) : inPlace;
  const { rows, columns } = linesPaired(before, now);
  const place = (row: number, column: number): [number, number] => [rows[row] ?? row, columns[column] ?? column];
  const there = moved(before, place);
  const changed = changes(there, now);
  for (const at of emptyPutIn(now, rows, 0)) changed.set(at, "");
  for (const at of emptyPutIn(now, columns, 1)) changed.set(at, "");
  return formats ? shownElse(changed, there, moved(formats.before, place), formats) : changed;
}

/** The most cells marked of what was put in with nothing in it: past it a line moved far down would have all the sheet above it marked. */
const MOST_EMPTY = 100_000;

/**
 * The cells of the rows, or of the columns, put in with nothing in them: they hold no more than the place did in the
 * version before, but what was there has moved on. As far as the nearest with cells on either side goes; those past the
 * last that was there moved nothing.
 */
function emptyPutIn(now: Cells, to: number[], across: 0 | 1): string[] {
  const [lines, were] = [linesOf(now, across, () => 0), new Set(to)];
  let last = lines.length - 1;
  while (last >= 0 && !(lines[last].places.length && were.has(last))) last--;
  const cells: string[] = [];
  for (let next = 0, before = -1; next <= last; next++) {
    if (!lines[next].places.length) continue;
    const places = new Set([...(lines[before]?.places ?? []), ...lines[next].places]);
    for (let line = before + 1; line < next; line++) {
      if (were.has(line)) continue;
      if (cells.length + places.size > MOST_EMPTY) return [];
      for (const place of places) cells.push(across ? `${place},${line}` : `${line},${place}`);
    }
    before = next;
  }
  return cells;
}

/** The cells changed, and those whose number is shown in another format than it was: by the version before's cells and their formats, where they are now. */
function shownElse(changed: Cells, before: Cells, were: Map<string, NumberFormat>, { now, said }: Formats): Cells {
  for (const [at, format] of now) if (!changed.has(at) && (were.get(at) ?? format).spelled !== format.spelled) changed.set(at, before.get(at) ?? "");
  for (const [at, value] of changed) {
    const format = value ? were.get(at) : undefined;
    if (format) changed.set(at, said(value, format));
  }
  return changed;
}

/** A version's paragraphs, with the box each is in: "table:row:cell", or "" for one in none. */
type Boxed = { texts: string[]; boxes: string[] };

/** Which table of the version after it a table is, and where each of its rows and columns is there, or -1 for one taken out. */
export type TablePair = { to: string; rows: number[]; columns: number[] };

/** Each table of the version before in the one after it, by its name; null for one no longer there. */
export function tablesPaired(before: Boxed, now: Boxed): Map<string, TablePair | null> {
  const [old, next] = [before, now].map(({ texts, boxes }) => {
    const all = new Map<string, Cells>();
    // Every table's rows in the document's order, to tell which table is which by them.
    const every: Cells = new Map();
    const rows: { name: string; table: string }[] = [];
    boxes.forEach((box, at) => {
      if (!box) return;
      const [table, row, column] = box.split(":");
      const cells = all.get(table) ?? all.set(table, new Map()).get(table)!;
      const held = cells.get(`${row},${column}`);
      cells.set(`${row},${column}`, held === undefined ? texts[at] : `${held}\n${texts[at]}`);
      if (rows.at(-1)?.name !== `${table}:${row}`) rows.push({ name: `${table}:${row}`, table });
      every.set(`${rows.length - 1},${column}`, cells.get(`${row},${column}`)!);
    });
    return { all, every, rows };
  });
  if (!old.all.size) return new Map();
  // Each table is the one most of its rows are in.
  const votes = new Map<string, Map<string, number>>();
  linesPaired(old.every, next.every, false).rows.forEach((to, at) => {
    const [from, there] = [old.rows[at]?.table, next.rows[to]?.table];
    if (from === undefined || there === undefined) return;
    const one = votes.get(from) ?? votes.set(from, new Map()).get(from)!;
    one.set(there, (one.get(there) ?? 0) + 1);
  });
  return new Map([...old.all].map(([table, cells]) => {
    const to = [...(votes.get(table) ?? [])].sort((one, other) => other[1] - one[1])[0]?.[0];
    return [table, to === undefined ? null : { to, ...linesPaired(cells, next.all.get(to)!, false) }];
  }));
}

/**
 * The boxes of the version before by what they are in the one after it: a table's rows and columns put in or taken out
 * between the two are paired as a sheet's are, and one no longer there is told by a name of none.
 */
export function boxesMoved(boxes: string[], tables: Map<string, TablePair | null>): string[] {
  return boxes.map((box) => {
    if (!box) return "";
    const [table, row, column] = box.split(":");
    const pair = tables.get(table);
    const [there, across] = [pair?.rows[Number(row)] ?? -1, pair?.columns[Number(column)] ?? -1];
    return pair && there >= 0 && across >= 0 ? `${pair.to}:${there}:${across}` : `gone ${box}`;
  });
}

/** The cells where the rows and columns they were in are now; those of one taken out are gone. */
function moved<Held>(cells: Map<string, Held>, to: (row: number, column: number) => [number, number]): Map<string, Held> {
  const out = new Map<string, Held>();
  for (const [at, value] of cells) {
    const [row, column] = to(...(at.split(",").map(Number) as [number, number]));
    if (row >= 0 && column >= 0) out.set(`${row},${column}`, value);
  }
  return out;
}

function changes(before: Cells, now: Cells): Cells {
  const changed: Cells = new Map();
  for (const [at, value] of now) if ((before.get(at) ?? "") !== value) changed.set(at, before.get(at) ?? "");
  for (const [at, value] of before) if (!now.has(at)) changed.set(at, value);
  return changed;
}
