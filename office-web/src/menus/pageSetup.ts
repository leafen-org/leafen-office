// A document's pages — their paper, which way it stands and its margins — as File › Page setup and Format › Page
// orientation (PageSetupWindow.tsx) read them and set them. The engine keeps them for each section, sets them for the
// sections of what is chosen, and turns the margins with the paper. The pages' colour is the whole document's, and the
// engine tells it nowhere but in the file it writes. What a new document's pages are is kept with the person's default
// styles (wordStyles.ts), which the drive makes one with (leafen-drive/drive/engine_template_pages.go).
import type { Still } from "../engineCalls";
import { entriesOf, partOf } from "../zip";
import { sooner } from "./context/pressHeld";
import type { Do } from "./types";

type Run = (command: string, params?: object) => Promise<unknown>;
/**
 * What a setup is given to: the whole document, the section the caret is in, all from the caret on, which begins a section
 * there, or the paragraphs chosen, which are given a section of their own.
 */
export type Part = "all" | "section" | "after" | "chosen";
export type Margins = { top: number; bottom: number; left: number; right: number };
/** A page's paper by its shorter side and its longer one, in points. */
export type Paper = [short: number, long: number];
/** `colour` is RRGGBB, null for none, and left out where it isn't known or isn't to change. */
export type Pages = { landscape: boolean; paper: Paper; margins: Margins; colour?: string | null };

type Section = { pageW: number; pageH: number; landscape: boolean; marginTop: number; marginBottom: number; marginLeft: number; marginRight: number }; /* physical: the file's own sides of its paper */
type Pos = { path: number[]; off: number; story: unknown };
type Chosen = { anchor: Pos; focus: Pos };
type Call = [command: string, params: object];
type Told = { sections: { endBlock: number; props: Section }[]; blocks: { type: string }[]; trackChanges?: boolean };
const read = (run: Run) => Promise.all([run("layout.section", {}), run("document.inspect", { text: false }), run("document.selection", {})]) as Promise<[Section, Told, Chosen]>;

/** The least room for words the engine lets margins leave, each way. */
export const leastRoom = 36;
/** A paper's least side and its most, as the engine takes them: a tenth of an inch, and 22. */
export const leastSide = 7.2, mostSide = 1584;

const pagesOf = ({ pageW, pageH, landscape, marginTop, marginBottom, marginLeft, marginRight }: Section): Pages => ({
  // As it lies: a file may say one and have the other.
  landscape: pageW === pageH ? landscape : pageW > pageH,
  paper: [Math.min(pageW, pageH), Math.max(pageW, pageH)],
  // Written below none, Word's exact margins: as far from the edge.
  margins: { top: Math.abs(marginTop), bottom: Math.abs(marginBottom), left: Math.abs(marginLeft), right: Math.abs(marginRight) },
});
const near = (one: number, other: number) => Math.abs(one - other) < 0.06;
export const samePaper = (one: Paper, other: Paper) => near(one[0], other[0]) && near(one[1], other[1]);
const sides = ["top", "bottom", "left", "right"] as const;

/** The margins once the paper is turned: each goes with its edge, as the engine takes them. */
export const turned = ({ top, bottom, left, right }: Margins, landscape: boolean): Margins => (landscape
  ? { top: left, bottom: right, left: bottom, right: top }
  : { top: right, bottom: left, left: top, right: bottom });

/** Whether the margins leave room for words on a paper. */
export function roomy({ landscape, paper: [short, long], margins: { top, bottom, left, right } }: Pages): boolean {
  const [width, height] = landscape ? [long, short] : [short, long];
  return width - left - right >= leastRoom && height - top - bottom >= leastRoom;
}

/** The pages where the caret is, which parts of the document they can be set for, and the one they are offered for first. */
export async function pagesNow(run: Run): Promise<{ now: Pages; parts: Part[]; part: Part }> {
  const [section, { sections }, chosen] = await read(run);
  // A section begins in the document's own words alone: not in a table's cell, a header or a note.
  const begins = [chosen.anchor, chosen.focus].every(({ path, story }) => story === "body" && path.length === 1);
  const some = begins && Boolean(sooner(chosen.anchor, chosen.focus));
  const parts: Part[] = ["all"];
  if (sections.length > 1) parts.push("section");
  if (begins) parts.push("after");
  if (some) parts.push("chosen");
  // Of a document in sections, what is told is of the one the caret is in, and so is what is set but for another chosen.
  return { now: pagesOf(section), parts, part: some ? "chosen" : parts[1] === "section" ? "section" : "all" };
}

/** The colour of a document's pages, by the file as the engine writes it now: null for none. */
export async function colourIn(file: Uint8Array): Promise<string | null> {
  const entry = entriesOf(file)?.find(({ name }) => name === "word/document.xml");
  if (!entry) throw new Error("no document in the file");
  const written = new TextDecoder().decode(await partOf(file, entry));
  return /<w:background\b[^>]*\bw:color="([0-9A-F]{6})"/iu.exec(written.slice(0, written.indexOf("<w:body")))?.[1].toUpperCase() ?? null;
}

/** Keeps these pages for the person's new documents. */
export async function keepAsDefault(pages: Pages): Promise<void> {
  const { documentStyles, keepDocumentStyles } = await import("../driveSettings");
  await keepDocumentStyles({ ...((await documentStyles()) as object | null), pages });
}

/** The commands that make pages of `was` what is wanted of them, in an order the engine takes: it refuses a paper too small for the margins it has. */
export function callsFor(was: Pages[], wanted: Partial<Pages>): Call[] {
  const turns = wanted.landscape !== undefined && was.some(({ landscape }) => landscape !== wanted.landscape);
  const then = was.map((one) => (turns && one.landscape !== wanted.landscape ? { ...one, landscape: wanted.landscape!, margins: turned(one.margins, wanted.landscape!) } : one));
  const paper = wanted.paper && (turns || then.some((one) => !samePaper(one.paper, wanted.paper!))) ? wanted.paper : null;
  const moved = wanted.margins ? sides.filter((side) => then.some(({ margins }) => !near(margins[side], wanted.margins![side]))) : [];
  const size: Call[] = paper ? [["layout.size", { width: paper[0], height: paper[1] }]] : [];
  const margins: Call[] = moved.length ? [["layout.margins", Object.fromEntries(moved.map((side) => [side, wanted.margins![side]]))]] : [];
  const fits = !paper || then.every((one) => roomy({ ...one, paper }));
  return [...(turns ? [["layout.orientation", { value: wanted.landscape ? "landscape" : "portrait" }] as Call] : []), ...(fits ? [...size, ...margins] : [...margins, ...size])];
}

const inBody = ({ story }: Pos) => story === "body";
const at = (block: number): Pos => ({ story: "body", path: [block], off: 0 });

/**
 * What sets every section's pages. Undone, a document has what was chosen as the first of it was set: that is done where
 * the person is, or in the first section it changes, and never with all of the document chosen, which the next letter
 * typed would be written over.
 */
function throughout({ sections }: Told, { anchor, focus }: Chosen, wanted: Partial<Pages>): Call[] {
  const all = sections.map(({ props }) => pagesOf(props)), changes = (one?: Pages) => Boolean(one && callsFor([one], wanted).length);
  const own = inBody(focus) ? sections.findIndex(({ endBlock }) => endBlock >= focus.path[0]) : -1;
  const first = changes(all[own]) ? own : all.findIndex(changes);
  if (first < 0) return [];
  const rest = callsFor(all.filter((_, n) => n !== first), wanted);
  return [
    // A section's last block is always words; its first may be a table, where no caret stands.
    ...(first === own ? [] : [["caret.set", { pos: at(sections[first].endBlock) }] as Call]),
    ...callsFor([all[first]], wanted),
    ...(rest.length ? [["caret.set", { pos: at(sections.at(-1)!.endBlock) }], ["select.all", {}], ...rest] as Call[] : []),
    ...(first === own && !rest.length ? [] : [["select.range", { anchor, focus }] as Call]),
  ];
}

/**
 * Sets the pages of the paragraphs chosen, whole, which are a section of their own then: it begins on a page and what
 * comes after them on another. The engine leaves an empty paragraph where it begins a section, which goes again, but
 * for the one a table needs after it to end a section by. Nothing is begun where a section begins or ends already.
 */
async function setChosen(run: Run, { sections, blocks, trackChanges }: Told, { anchor, focus }: Chosen, wanted: Partial<Pages>): Promise<void> {
  /** Where a block ends, null for one that isn't words. */
  const endOf = async (block: number): Promise<Pos | null> => {
    if (blocks[block]?.type !== "paragraph") return null;
    const { paragraph } = (await run("document.paragraph", { path: [block], story: "body" })) as { paragraph: { text: string } };
    return { ...at(block), off: new TextEncoder().encode(paragraph.text).length };
  };
  const [from, to] = sooner(anchor, focus) <= 0 ? [anchor, focus] : [focus, anchor], over = to.path[0] > from.path[0];
  // Chosen from where a paragraph ends or up to where one starts, that one isn't.
  const first = from.path[0] + (over && from.off > 0 && from.off === (await endOf(from.path[0]))?.off ? 1 : 0);
  const last = to.path[0] - (to.off === 0 && to.path[0] > first ? 1 : 0);
  const its = sections.filter(({ endBlock }, n) => endBlock >= first && (sections[n - 1]?.endBlock ?? -1) < last);
  const set = callsFor(its.map(({ props }) => pagesOf(props)), wanted);
  if (!set.length) return;
  const apart = (block: number) => block < 0 || sections.some(({ endBlock }) => endBlock === block);
  const next: Call = ["layout.break", { kind: "nextPage" }];
  /** Has a section begin after a block, by the words before it or, after a table, by those that follow. */
  const beginAfter = async (block: number): Promise<Call[]> => {
    if (apart(block)) return [];
    const end = await endOf(block);
    return end ? [["caret.set", { pos: end }], next, ["text.delete", {}]] : [["caret.set", { pos: at(block + 1) }], next];
  };
  const [after, before] = [await beginAfter(last), await beginAfter(first - 1)];
  // The empty paragraph kept for a table before them has them all one further.
  const by = ({ path: [block], ...pos }: Pos): Pos => ({ ...pos, path: [block + (before.length === 2 ? 1 : 0)] });
  // A section's beginning is never a suggestion, and nor is what goes with it: only the pages it has are.
  const tracks = (value: boolean): Call[] => (trackChanges ? [["review.trackChanges", { value }]] : []);
  const theirs: Call = ["select.range", { anchor: by(anchor), focus: by(focus) }];
  // Where what is chosen touches a paragraph that isn't, whose section would be set too, its own blocks alone are chosen
  // for that: by words, as no caret stands in a table, which has the empty paragraph after it or a section's last.
  const words = (block: number) => blocks[block]?.type === "paragraph", end = words(last) ? last : last + 1;
  const start = words(first) ? first : its.length > 1 ? its[0].endBlock : end;
  const touches = first !== from.path[0] || last !== to.path[0];
  const setting: Call[] = touches ? [["select.range", { anchor: by(at(start)), focus: by(at(end)) }], ...set, theirs] : [theirs, ...set];
  // The last of them first, as what is put in before them moves them. At once, so that no step of it is seen.
  const calls: Call[] = [...tracks(false), ...after, ...before, ...tracks(true), ...setting];
  await Promise.all(calls.map(([command, params]) => run(command, params)));
}

/** Sets a part of the document's pages; what is chosen stays, and so does what is looked at, but where a section begins. */
export async function setPages(run: Run, still: Still | undefined, part: Part, wanted: Partial<Pages>): Promise<void> {
  const [section, told, chosen] = await read(run), calls = callsFor([pagesOf(section)], wanted);
  const send = (sent: Call[]) => Promise.all(sent.map(([command, params]) => run(command, params)));
  if (part === "all" || part === "section") {
    const sent = part === "all" ? throughout(told, chosen, wanted) : calls;
    // A document's colour is one, whatever its sections.
    if (part === "all" && wanted.colour !== undefined) sent.push(["design.pageColor", { color: wanted.colour }]);
    await (still ? still(() => send(sent)) : send(sent));
    return;
  }
  if (part === "chosen") return setChosen(run, told, chosen, wanted);
  if (!calls.length) return;
  await run("layout.break", { kind: "nextPage" });
  const [, { sections }, { focus }] = await read(run);
  await send([["select.range", { anchor: focus, focus: at(sections.at(-1)!.endBlock) }], ...calls, ["caret.set", { pos: focus }]]);
}

/** File › Page setup and Format › Page orientation, each its window. */
export const pageSetup: Do = ({ chips }) => chips?.window?.("pageSetup");
export const orientation: Do = ({ chips }) => chips?.window?.("orientation");
