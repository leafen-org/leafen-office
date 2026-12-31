// Increase indent in a document: the menu's line, its button and its keys. The engine moves a paragraph half an inch
// each time, past the right margin and off the paper, its words with it. It stays here at the last step that leaves its
// words a letter's room before what bounds them on the right — the page's margin, the end of the column or of the table's
// cell —, and so comes back by the same steps; an item of a list at the last of its list's levels that does. Of several
// paragraphs chosen each goes as far as it may.
import type { Chosen, Spot } from "../chosenCells";
import type { Call } from "../engineCalls";
import { keysWait } from "../held";
import { quietly, type Do } from "./types";

type Run = (command: string, params?: object) => Promise<unknown>;
type Read = { paragraph?: { props?: { numbering?: { num?: number } | null } }; resolved?: { indentLeft: number; indentRight: number; indentFirst: number } };
type Place = { x: number; pageWidth: number; cell: { x: number; w: number } | null };
type Columns = { count: number; space: number; widths: [width: number, space: number][] };
type Section = {
  endBlock: number;
  props: {
    pageW: number;
    gutter: number;
    columns: Columns;
    marginLeft: number; /* physical: the engine's own names of the page's sides */
    marginRight: number; /* physical: the engine's own names of the page's sides */
  };
};

/** How far the engine moves a paragraph; the room its words keep; and what a cell has of its width beside its words, in points. */
const step = 36, letter = 12, aroundCell = 10.8;
/** The most paragraphs looked at one by one. */
const most = 400;

/** The paragraphs from one end of what is chosen to the other; those ends alone where they don't stand side by side. */
function paragraphsIn({ anchor, focus }: Chosen): Spot[] {
  const [from, to] = [anchor, focus].map(({ path }) => path.at(-1)!), beside = JSON.stringify([anchor.story, anchor.path.slice(0, -1)]) === JSON.stringify([focus.story, focus.path.slice(0, -1)]);
  if (!beside || Math.abs(from - to) >= most) return JSON.stringify(anchor.path) === JSON.stringify(focus.path) ? [focus] : [anchor, focus];
  // One chosen no further than to where it begins isn't moved.
  const last = from === to || (from > to ? anchor : focus).off > 0 ? 1 : 0;
  return Array.from({ length: Math.abs(from - to) + last }, (_, n) => ({ story: focus.story, path: [...focus.path.slice(0, -1), Math.min(from, to) + n], off: 0 }));
}

/** Where the words of a paragraph may begin, and how wide they may be, where it stands; null in a text box, whose width the engine doesn't tell. */
function roomOf({ story, path }: Spot, place: Place | undefined, sections: Section[]): { left: number; width: number } | null {
  if (!place) return null;
  if (place.cell) return { left: place.cell.x + aroundCell / 2, width: place.cell.w - aroundCell };
  const inPart = typeof story === "object" && story !== null && "part" in story;
  const section = story === "body" ? sections.find(({ endBlock }) => path[0] <= endBlock) ?? sections.at(-1) : inPart ? sections[0] : undefined;
  if (!section) return null;
  const { pageW, marginLeft, marginRight, gutter, columns: { count, space, widths } } = section.props, across = pageW - marginLeft - marginRight - gutter;
  let left = marginLeft + gutter;
  if (story !== "body" || count < 2) return { left, width: across };
  const each = widths.length ? widths : Array.from({ length: count }, (): [number, number] => [(across - space * (count - 1)) / count, space]);
  const columns = each.map(([width, after]) => ({ left: (left += width + after) - width - after, width }));
  return columns.filter((column) => place.x >= column.left - 1).at(-1) ?? columns[0];
}

async function indent(run: Run): Promise<void> {
  const chosen = (await run("document.selection")) as Chosen | null;
  if (!chosen?.focus) return void (await run("para.indent"));
  const spots = paragraphsIn(chosen).filter(({ path }) => path.length > 0);
  const [{ places = [] }, { sections = [] }, ...read] = (await Promise.all([
    run("document.layout", { at: spots.map((spot) => ({ ...spot, off: 0 })) }), run("document.inspect"), ...spots.map(({ story, path }) => run("document.paragraph", { story, path })),
  ])) as [{ places?: Place[] }, { sections?: Section[] }, ...(Read | null)[]];
  /** Those a step would take too far, and how far in they are. */
  const over = spots.flatMap((spot, n) => {
    const room = roomOf(spot, places[n], sections), { paragraph, resolved } = read[n] ?? {};
    if (!room || !resolved) return [];
    // An item of a list is moved in by its level, which only where it stands tells; any other to the next half inch.
    const listed = Boolean(paragraph?.props?.numbering), { indentLeft, indentRight, indentFirst } = resolved;
    const next = listed ? places[n].x - room.left + step : (Math.floor(indentLeft / step + 0.01) + 1) * step + Math.max(0, indentFirst);
    return next > room.width - indentRight - letter ? [{ spot, listed, left: indentLeft }] : [];
  });
  if (over.length === spots.length) return;
  const each = over.flatMap(({ spot, listed, left }): Call[] => [["caret.set", { pos: { ...spot, off: 0 } }], listed ? ["para.outdent"] : ["para.indents", { left }]]);
  const calls: Call[] = [["para.indent"], ...each, ...(each.length ? [["select.range", { anchor: chosen.anchor, focus: chosen.focus }] as Call] : [])];
  await Promise.all(calls.map(([command, params]) => run(command, params ?? {})));
}

/**
 * One after another, however fast the keys come: each finds the paragraphs where the one before it left them. The keys
 * after them wait, as it is these paragraphs that are moved and not those the caret goes to next.
 */
let line: Promise<unknown> = Promise.resolve();
export const indentMore: Do = (doing) => {
  const reads = quietly(doing);
  line = line.catch(() => undefined).then(() => indent((command, params) => (command.startsWith("document.") ? reads(command, params) : doing.run(command, params))));
  return keysWait(line);
};
