// A document's table of contents (Insert › Page elements › Table of contents) as its engine keeps it: a field, whose
// words say what is listed and how, in the paragraph over the entries or around them all as another program wrote it. The
// engine refreshes, changes and takes away the first a document has, and no other: only that one is told here.
import type { Chosen } from "../../chosenCells";
import { together, type Call, type Control } from "../../engineCalls";
import type { Box, OnPage } from "../pagesShown";
import type { Paragraph } from "../wordObjectChosen";

type Told = { type: string; instr?: string };
type Block = {
  index: number; type: string; style?: string; text?: string; len?: number; objects?: Told[];
  props?: { outlineLevel?: number | null; tabs?: { align: string; leader?: string }[] };
};
type Section = {
  endBlock: number;
  props: {
    pageW: number; gutter?: number; columns?: { count?: number; space?: number; widths?: unknown[] };
    marginLeft: number; marginRight: number; /* physical: the page's own, as the file has it */
  };
};
export type Leader = "dot" | "hyphen" | "underscore" | "none";
/** What a table of contents lists and how its entries look. */
export type Look = {
  /** The headings' levels listed, and the other styles listed by their names, each at a level. */
  levels: number[]; styles: Record<string, number>;
  /** Paragraphs given a level of their own are listed too. */
  outlines: boolean;
  numbers: boolean; right: boolean; leader: Leader; links: boolean;
};
export type Contents = {
  /** Kept as the engine keeps one it made, and not as another program wrote it. */
  own: boolean;
  /** The paragraphs of the body it is held in, by their numbers, and those of them that show words: its title and its entries. */
  held: [from: number, to: number]; rows: [from: number, to: number]; end: number;
  look: Look;
  /** A paragraph listed at each level, by the level. */
  listed: Map<number, number>;
  /** The levels the document's own headings are of. */
  there: Set<number>;
  section: Section["props"] | null;
};

/** A field that lists the document's headings: one of a table of figures is asked by a caption's name. */
const lists = (instr = "") => /^\s*TOC\b/iu.test(instr) && !/\\[ac]\b/iu.test(instr);
/** The styles of its entries and of headings, by their names: by the ids of those a file uses and has none of. */
const entry = /^toc ?([1-9])$/iu;
const heading = /^heading ?([1-9])$/iu;

/** What a field's words ask for (`\o "1-3"`, `\t "Quote,2"`), and the line its entries' numbers stand at the end of. */
function lookOf(instr: string, leader: Leader): Look {
  const said = (letter: string) => new RegExp(`\\\\${letter}(?:\\s+"([^"]*)")?`, "iu").exec(instr);
  const levels = new Set<number>(), styles: Record<string, number> = {};
  const headings = said("o");
  if (headings) {
    const [from, to = from] = (headings[1] || "1-9").split("-").map(Number);
    for (let level = from; level <= to; level++) levels.add(level);
  }
  const parts = said("t")?.[1]?.split(/\s*[,;]\s*/u) ?? [];
  for (let at = 0; at + 1 < parts.length; at += 2) {
    const own = heading.exec(parts[at])?.[1];
    if (own === parts[at + 1]) levels.add(Number(own));
    else styles[parts[at]] = Number(parts[at + 1]);
  }
  const numbers = !said("n");
  return { levels: [...levels].sort((one, other) => one - other), styles, outlines: Boolean(said("u")), numbers, right: !said("p"), leader: numbers ? leader : "none", links: Boolean(said("h")) };
}

/** The document's table of contents: the first, null for none. */
export async function contentsOf(control: Control): Promise<Contents | null> {
  const [{ blocks = [], sections = [] }, listed] = (await together(control, [["document.inspect"], ["styles.list"]])) as [{ blocks?: Block[]; sections?: Section[] }, NamedStyles];
  const names = new Map((Array.isArray(listed) ? listed : listed?.styles ?? []).map(({ id, name }) => [id, name]));
  const levelIn = (block: Block | undefined, of: RegExp) => Number(of.exec(names.get(block?.style ?? "") ?? block?.style ?? "")?.[1] ?? 0);
  const first = blocks.findIndex(({ objects }) => objects?.some(({ instr }) => lists(instr)));
  if (first < 0) return null;
  const field = blocks[first].objects!.find(({ instr }) => lists(instr))!;
  let last = first;
  if (field.type === "field") while (levelIn(blocks[last + 1], entry)) last++;
  else {
    let open = 0;
    const closes = ({ objects = [] }: Block, n: number) => objects.slice(n === 0 ? objects.indexOf(field) : 0)
      .some(({ type }) => (open += type === "fieldStart" ? 1 : type === "fieldEnd" ? -1 : 0) === 0 && type === "fieldEnd");
    last = first + Math.max(0, blocks.slice(first).findIndex(closes));
  }
  const shows = blocks.slice(first, last + 1).filter(({ text }) => text?.trim());
  const rows = shows.length ? shows : [blocks[first]];
  const entries = rows.filter((block) => block !== blocks[first] || field.type !== "field");
  const leader = entries.flatMap(({ props }) => props?.tabs?.filter(({ align }) => align !== "left") ?? []).at(0)?.leader;
  const own = new Set(blocks.map((block) => levelIn(block, heading) || (block.props?.outlineLevel ?? -1) + 1));
  return {
    own: field.type === "field", held: [blocks[first].index, blocks[last].index], rows: [rows[0].index, rows.at(-1)!.index], end: rows.at(-1)!.len ?? 0,
    look: lookOf(field.instr!, (["dot", "hyphen", "underscore"] as const).find((one) => one === leader) ?? "none"),
    listed: new Map(entries.map((block): [number, number] => [levelIn(block, entry), block.index]).filter(([level]) => level).reverse()),
    there: own,
    section: sections.find(({ endBlock }) => endBlock >= blocks[first].index)?.props ?? null,
  };
}
type NamedStyles = { id: string; name: string }[] | { styles?: { id: string; name: string }[] } | null;

/** The table of contents the caret is in; null where it is in none that can be refreshed. */
export async function contentsHere(control: Control): Promise<Contents | null> {
  const { focus, format } = (await control.execute("document.selection")) as Chosen & { format?: { styleName?: string } };
  if (focus.story !== "body" || focus.path.length !== 1) return null;
  const { paragraph } = ((await control.execute("document.paragraph", { path: focus.path }).catch(() => null)) ?? {}) as { paragraph?: Omit<Paragraph, "objects"> & { objects?: Told[] } };
  // The whole document is read only where the paragraph may be one of a table of contents.
  const may = /^toc/iu.test(format?.styleName ?? "") || paragraph?.runs?.some(({ props }) => props?.link?.startsWith("#"))
    || paragraph?.objects?.some(({ type, instr }) => type === "fieldEnd" || /^\s*(?:TOC|PAGEREF)\b/iu.test(instr ?? ""));
  if (!may) return null;
  const found = await contentsOf(control);
  return found && focus.path[0] >= found.held[0] && focus.path[0] <= found.held[1] ? found : null;
}

/** A part of it: what stands on a page, in a column. */
export type Part = { page: number; pageWidth: number; box: Box };
/** Where it stands on its pages, as wide as the words there may be. */
export async function contentsParts(control: Control, { rows: [from, to], end, section }: Contents): Promise<Part[]> {
  const at = [...Array.from({ length: to - from + 1 }, (_, n) => ({ story: "body", path: [from + n], off: 0 })), { story: "body", path: [to], off: end }];
  const { places = [] } = (await control.execute("document.layout", { at })) as { places?: (OnPage | null)[] };
  // The last entry's end says how far down it goes, not in which column: a page number set too far out stands over the next.
  const [begun, ended] = places.slice(-2);
  if (begun && ended && begun.page === ended.page && Math.abs(begun.y - ended.y) < 1) places.pop();
  const parts: (Part & { column: number })[] = [];
  for (const place of places) {
    if (!place) continue;
    const { page, pageWidth, x, y, h } = place;
    // Where pages are shown without their edges, the words go as far from the one side as from the other.
    const paged = section && Math.abs(section.pageW - pageWidth) < 1;
    const left = paged ? section.marginLeft + (section.gutter ?? 0) : Math.min(...places.map((one) => one?.x ?? Infinity));
    const across = paged ? pageWidth - left - section.marginRight : pageWidth - 2 * left;
    const { count = 1, space = 0, widths = [] } = section?.columns ?? {};
    const step = widths.length ? across + space : (across + space) / count;
    const column = Math.max(0, Math.floor((x - left) / step));
    const part = parts.at(-1);
    if (part?.page === page && part.column === column) part.box[3] = Math.max(part.box[3], y + h - part.box[1]);
    else parts.push({ page, pageWidth, column, box: [left + column * step, y, step - space, h] });
  }
  return parts;
}

/** Does what makes it anew, the caret kept by the words it was at: those after it move as it has more entries or fewer. */
export async function caretKept(control: Control, was: Contents, work: () => Promise<unknown>): Promise<void> {
  const { focus } = (await control.execute("document.selection")) as Chosen;
  await work();
  const now = focus.story === "body" && focus.path[0] >= was.held[0] ? await contentsOf(control) : null;
  const inIt = focus.path[0] <= was.held[1];
  const pos = !now ? focus : inIt ? { story: "body", path: [now.rows[0]], off: 0 } : { ...focus, path: [focus.path[0] + now.held[1] - was.held[1], ...focus.path.slice(1)] };
  await control.execute("caret.set", { pos }).catch(() => undefined);
}

export const levelStyle = (level: number) => `TOC${level}`;
/** Its entries black with their numbers, or as links are. */
export const entriesLook = (numbers: boolean, levels: number[]): Call[] =>
  levels.map((level) => ["styles.modify", { style: levelStyle(level), chr: numbers ? { color: "auto", underline: "none" }
    : { color: "1155CC", underline: "single" } }]); // check-colors: data (the document's own colours)

/** Has it list and look otherwise, its title kept (contentsKept.ts). */
export function remade({ levels, styles, outlines, numbers, right, leader, links }: Look): Call {
  const inOrder = levels.length > 0 && levels.every((level, n) => level === n + 1);
  const named = { ...(inOrder ? {} : Object.fromEntries(levels.map((level) => [`heading ${level}`, level]))), ...styles };
  return ["references.toc", {
    ...(inOrder ? { levels: levels.length } : { headingStyles: false }), outlineLevels: outlines && inOrder,
    ...(Object.keys(named).length ? { styleLevels: named } : {}),
    pageNumbers: numbers, rightAlign: right, tabLeader: leader, hyperlinks: links,
  }];
}
