// A row or a column put in a document's table is written as the cells beside it are. The engine gives a new row's cells the
// look of the words beside them and not their paragraphs' — the spacing, the indents, the alignment, the style —, and a new
// column's cells neither: in a table set closely the row added stood twice as high as the others, its figures at the left.
// Of several rows or columns chosen it put the new rows in the midst of them, and one column whatever their number.
//
// The menus' lines go through the one way the page asks its engine anything (pageEngine.ts), and a row the engine adds by
// itself, for Tab in a table's last cell, is told by whether there was a row under that as the key came. Either is one undo.
import { cellsBetween, type Chosen, type Spot } from "./chosenCells";
import { aside, together, type Call, type Control } from "./engineCalls";
import { keysWait } from "./held";

type Props = Record<string, unknown>;
type Read = { paragraph?: { text?: string; props?: Props; mark?: Props; runs?: { props?: Props }[] } } | null;
/** Cells side by side that are to look alike: the first and the last of them, by row and column. */
type Block = { from: [number, number]; to: [number, number]; paragraph: Props; words: Props; fill?: string };
type Table = { story: unknown; table: number[] };

const inserts = /^table\.insert(Row|Column)(Above|Below|Left|Right)$/u;
/** What of a run is its words' look: not where it leads, nor who wrote it. */
const looks = new Set(["bold", "boldCs", "italic", "italicCs", "size", "sizeCs", "color", "font", "fontCs", "fontEa", "highlight", "shading", "caps", "smallCaps", "strike", "doubleStrike",
  "underline", "underlineColor", "spacing", "position", "scale", "vertAlign", "lang", "style"]);
export const looksOf = (props: Props): Props => Object.fromEntries(Object.entries(props).filter(([name]) => looks.has(name)));
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
const empty = (props: Props) => !Object.keys(props).length;

/** The first paragraph of a cell. */
const inCell = ({ table }: Table, row: number, column: number) => [...table, row, column, 0];
async function read(control: Control, at: Table, cells: [row: number, column: number][]): Promise<Read[]> {
  const quiet: Control = { execute: (command, parameters) => control.execute(command, parameters).catch(() => null) };
  return (await together(quiet, cells.map(([row, column]): Call => ["document.paragraph", { story: at.story, path: inCell(at, row, column) }]))) as Read[];
}

/** How a cell's words look: its first ones', but a link's, which has a look of its own; those to be written, where it has none. */
function wordsIn(cell: Read): Props {
  const { runs, mark } = cell?.paragraph ?? {}, first = runs?.[0]?.props;
  return looksOf((first && !first.link ? first : mark) ?? {});
}

/** Those beside one another that are to look alike, as one: the next cell of a row, or of a column. */
function joined(blocks: Block[], along: 0 | 1): Block[] {
  const all: Block[] = [];
  for (const one of blocks) {
    const last = all[all.length - 1], across = along ? 0 : 1;
    if (last && last.to[along] + 1 === one.from[along] && last.from[across] === one.from[across] && same([last.paragraph, last.words, last.fill], [one.paragraph, one.words, one.fill])) last.to = one.to;
    else all.push({ ...one });
  }
  return all.filter(({ paragraph, words, fill }) => !empty(paragraph) || !empty(words) || fill);
}

/** Whether what is done is suggested. */
export const suggesting = async (control: Control): Promise<boolean> => Boolean(((await control.execute("file.info").catch(() => null)) as { trackChanges?: boolean } | null)?.trackChanges);
const pos = (at: Table, [row, column]: [number, number]): Spot => ({ story: at.story, path: inCell(at, row, column), off: 0 });
/** What gives something the look it is to have, which is no change of the person's where what they do is suggested. */
export const untracked = (suggested: boolean, calls: Call[]): Call[] =>
  (suggested ? [["review.trackChanges", { value: false }], ...calls, ["review.trackChanges", { value: true }]] : calls);
const dressed = (at: Table, suggested: boolean) => ({ from, to, paragraph, words, fill }: Block): Call[] => untracked(suggested, [
  ["caret.set", { pos: pos(at, from) }],
  ...(same(from, to) ? [] : [["caret.set", { pos: pos(at, to), extend: true }] as Call]),
  ...(empty(paragraph) ? [] : [["para.set", { props: paragraph }] as Call]),
  ...(empty(words) ? [] : [["format.set", { props: words }] as Call]),
  ...(fill ? [["table.shading", { color: fill }] as Call] : []),
]);

/** The colors cells are filled with, which the engine tells of the one the caret is in. */
async function fillsOf(control: Control, at: Table, cells: [row: number, column: number][]): Promise<(string | undefined)[]> {
  const told = await aside(control, cells.map((cell): Call[] => [["caret.set", { pos: pos(at, cell) }], ["table.properties", {}]]));
  return told.map(([, said]) => {
    const { shading } = (said as { cell?: { shading?: number[] | null } } | null)?.cell ?? {};
    return shading ? `#${shading.map((part) => part.toString(16).padStart(2, "0")).join("")}` : undefined;
  });
}

/** How many of a row's cells are read at once: most tables have fewer. */
const cellsRead = 16;
/** All the cells of some rows. */
async function rowsWhole(control: Control, at: Table, rows: number[]): Promise<NonNullable<Read>[][]> {
  const all: NonNullable<Read>[][] = rows.map(() => []);
  for (let left = rows.map((_, n) => n), from = 0; left.length; from += cellsRead) {
    const cells = await read(control, at, left.flatMap((n) => Array.from({ length: cellsRead }, (_, column): [number, number] => [rows[n], from + column])));
    left = left.filter((n, place) => {
      const its = cells.slice(place * cellsRead, (place + 1) * cellsRead), end = its.indexOf(null);
      all[n].push(...(its.slice(0, end < 0 ? undefined : end) as NonNullable<Read>[]));
      return end < 0;
    });
  }
  return all;
}

/** How many rows are read at once, three cells of each. */
const rowsRead = 16;
/** How many cells each row of a table has, by what the engine tells of a document whole: of a table right in its text, and near enough to its start. */
async function cellsCounted(control: Control, at: Table): Promise<number[] | undefined> {
  if (at.story !== "body" || at.table.length > 1) return undefined;
  const { blocks } = ((await control.execute("document.inspect").catch(() => null)) ?? {}) as { blocks?: { index: number; cells?: unknown[][] }[] };
  return blocks?.find(({ index }) => index === at.table[0])?.cells?.map((cells) => cells.length);
}
/** The rows of a table with as many cells as the one of `row`, and those with other ones, cells of theirs being merged. */
async function rowsAlike(control: Control, at: Table, row: number): Promise<{ alike: number[]; odd: number[] }> {
  const wide = (await rowsWhole(control, at, [row]))[0].length, alike: number[] = [], odd: number[] = [];
  for (let from = 0; ; from += rowsRead) {
    const rows = Array.from({ length: rowsRead }, (_, n) => from + n);
    const cells = await read(control, at, rows.flatMap((one): [number, number][] => [[one, 0], [one, wide - 1], [one, wide]]));
    const end = rows.findIndex((_, n) => !cells[3 * n]);
    for (const n of rows.slice(0, end < 0 ? undefined : end).keys()) (cells[3 * n + 1] && !cells[3 * n + 2] ? alike : odd).push(rows[n]);
    if (end >= 0) return { alike, odd };
    // A long one is told at once, where it is told at all.
    const counts = from ? undefined : await cellsCounted(control, at);
    if (counts) return { alike: [...counts.keys()].filter((one) => counts[one] === wide), odd: [...counts.keys()].filter((one) => counts[one] !== wide) };
  }
}
/** A table's cells of a column, with what they are filled with; and the rows of it that have other cells than the one of `row`, whole. */
async function columnOf(control: Control, at: Table, row: number, column: number) {
  const { alike, odd } = await rowsAlike(control, at, row), its = alike.map((one): [number, number] => [one, column]);
  const [cells, fills, whole] = await Promise.all([read(control, at, its), fillsOf(control, at, its), rowsWhole(control, at, odd)]);
  return { alike: alike.map((one, n) => ({ row: one, cell: cells[n], fill: fills[n] })), odd, whole };
}

/** Puts in as many rows or columns as are chosen, before the first of them or after the last, and has them look as that does. */
async function put(control: Control, command: string, parameters: object): Promise<unknown> {
  const [, kind, side] = inserts.exec(command)!;
  const [chosen, suggested] = await Promise.all([control.execute("document.selection") as Promise<Chosen | null>, suggesting(control)]);
  const cells = chosen && cellsBetween(chosen);
  if (!cells) return control.execute(command, parameters);
  const rows = kind === "Row", after = side === "Below" || side === "Right", at: Table = { story: chosen.focus.story, table: cells.table };
  const [first, last] = rows ? cells.rows : cells.columns, count = last - first + 1, beside = after ? last : first, made = after ? last + 1 : first;
  // The one of the two ends chosen that is there, and what it is beside once they are in.
  const [row, column] = [chosen.focus, chosen.anchor].map(({ path }) => path.slice(cells.table.length, cells.table.length + 2)).find((spot) => spot[rows ? 0 : 1] === beside)!;
  const now: [number, number] = rows ? [made, column] : [row, made];
  // Read before anything is put in, so that all of it is done in a drawing: nothing is seen, typed or undone in between.
  const its = rows ? null : await columnOf(control, at, row, column);
  const blocks = its
    ? joined(its.alike.map(({ row: one, cell, fill }) => ({ from: [one, made], to: [one, made + count - 1], paragraph: cell?.paragraph?.props ?? {}, words: wordsIn(cell), fill })), 0)
    : joined((await rowsWhole(control, at, [row]))[0].map(({ paragraph }, one) => ({ from: [made, one], to: [made + count - 1, one], paragraph: paragraph?.props ?? {}, words: {} })), 1);
  const calls: Call[] = [
    ...(count > 1 ? [["caret.set", { pos: pos(at, [row, column]) }] as Call] : []),
    ...Array.from({ length: count }, (): Call => [command, parameters]),
  ];
  const dress: Call[] = blocks.length ? [...blocks.flatMap(dressed(at, suggested)), ["caret.set", { pos: pos(at, now) }]] : [];
  const answers = await together(control, [...calls, ...dress]);
  if (its?.odd.length) await dressOdd(control, at, its.odd, its.whole, count, after, suggested).catch(() => undefined);
  return answers[calls.length - 1];
}

/** The same for the rows with merged cells: where the new ones are in them is told by what there was. One a merged cell goes on over has none. */
async function dressOdd(control: Control, at: Table, rows: number[], before: NonNullable<Read>[][], count: number, after: boolean, suggested: boolean): Promise<void> {
  const blocks = (await rowsWhole(control, at, rows)).flatMap((now, n): Block[] => {
    const was = before[n], from = now.findIndex((cell, column) => !same(cell.paragraph, was[column]?.paragraph));
    const its = was[after ? from - 1 : from] ?? was[after ? from : from - 1];
    if (now.length !== was.length + count || from < 0 || !its) return [];
    return [{ from: [rows[n], from], to: [rows[n], from + count - 1], paragraph: its.paragraph?.props ?? {}, words: wordsIn(its) }];
  });
  const fills = await fillsOf(control, at, blocks.map(({ from: [row, column] }) => [row, Math.max(0, after ? column - 1 : column + count)]));
  await aside(control, joined(blocks.map((block, n) => ({ ...block, fill: fills[n] })), 0).map(dressed(at, suggested)));
}

/** The word processor with what is put in a table looking as what is beside it, and what is typed at once in there after it. */
export const newCells = (control: Control): Control => ({
  execute: (command, parameters) => (inserts.test(command) ? keysWait(put(control, command, parameters ?? {})) : control.execute(command, parameters)),
});

/** Has a row the engine added be as the one over it. */
async function dressRow(control: Control, at: Table, row: number): Promise<void> {
  const [[its, made], suggested] = await Promise.all([rowsWhole(control, at, [row - 1, row]), suggesting(control)]);
  if (its.length !== made.length) return;
  const blocks = its.map(({ paragraph }, column): Block => ({ from: [row, column], to: [row, column], words: {},
    paragraph: same(paragraph?.props, made[column].paragraph?.props) ? {} : paragraph?.props ?? {} }));
  await aside(control, joined(blocks, 1).map(dressed(at, suggested)));
}

/** The engine's step a row added by Tab is, which its looks finish. */
const added = "Tab";
/** How many rows under the one the caret was last known in are asked for: it may have gone on since. */
const near = 4;

/**
 * Has the row that Tab adds in a table's last cell so too: `one` is the engine for what finishes a step of its own, and
 * `known` the caret's place in a table, as last read. Answers how to stop.
 */
export function rowsByTab(control: Control, one: (step: string) => Control, known: () => Spot | undefined): () => void {
  let last: Spot | undefined;
  let turn: Promise<unknown> = Promise.resolve();
  const cellOf = (at: Table, row: number) => JSON.stringify([at.story, inCell(at, row, 0)]);
  const tableOf = (spot: Spot | undefined) => {
    const cells = spot && cellsBetween({ anchor: spot, focus: spot });
    return cells ? { at: { story: spot.story, table: cells.table }, row: cells.rows[0] } : null;
  };
  const follow = async (before: Promise<Chosen | null>, under: Map<string, Promise<boolean>>, goOn: () => void) => {
    // Till it is read where the key put the caret, it is known to be no further than a row on.
    last = (await before)?.focus;
    const from = tableOf(last);
    if (!from) return;
    const row = from.row + 1, wasThere = await under.get(cellOf(from.at, row));
    const went = async () => {
      const [now, [there]] = await Promise.all([control.execute("document.selection") as Promise<Chosen | null>, read(control, from.at, [[row, 0]])]);
      last = now?.focus;
      return Boolean(there);
    };
    if (wasThere !== false) goOn();
    if ((await went()) && wasThere === false) await dressRow(one(added), from.at, row);
  };
  const key = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    if (!(event.target instanceof Element) || !event.target.closest(".office-stage")) return;
    const places = [known(), last].map(tableOf).filter((place) => place !== null);
    if (!places.length) return;
    // Asked with the key: an engine answers what it is asked before it takes a key that came with it.
    moves += 1;
    const before = control.execute("document.selection").catch(() => null) as Promise<Chosen | null>;
    const under = new Map<string, Promise<boolean>>();
    for (const { at, row } of places) {
      for (let next = row + 1; next <= row + near; next += 1) {
        if (!under.has(cellOf(at, next))) under.set(cellOf(at, next), read(control, at, [[next, 0]]).then(([cell]) => cell !== null));
      }
    }
    // One after another: a row looks as the one over it, which may be as new. What is typed next comes after the looks of
    // the row added, which are of the step it was added in; and at once, where the key went to a row that was there.
    void keysWait(new Promise<void>((goOn) => (turn = turn.then(() => follow(before, under, goOn)).catch(() => undefined).then(goOn))));
  };
  // Where a press or a key that moves put the caret, sooner than all that is shown of the place is read: asked twice, as
  // what is asked with one of them is answered before it is taken.
  let moves = 0;
  const moved = async (event: Event) => {
    if (event instanceof KeyboardEvent && !/^(?:Arrow|Home|End|Page)/u.test(event.key)) return;
    if (!(event.target instanceof Element) || !event.target.closest(".office-stage")) return;
    const mine = ++moves;
    await control.execute("document.selection").catch(() => null);
    const now = (await control.execute("document.selection").catch(() => null)) as Chosen | null;
    if (mine === moves) last = now?.focus;
  };
  const heard: [string, (event: never) => unknown][] = [["keydown", key], ["pointerup", moved], ["keyup", moved]];
  for (const [kind, hear] of heard) window.addEventListener(kind, hear as EventListener, true);
  return () => {
    for (const [kind, hear] of heard) window.removeEventListener(kind, hear as EventListener, true);
  };
}
