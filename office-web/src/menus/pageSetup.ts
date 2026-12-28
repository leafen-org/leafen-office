// A document's pages — their paper, which way it stands and its margins — as File › Page setup and Format › Page
// orientation (PageSetupWindow.tsx) read them and set them. The engine keeps them for each section, sets them for the
// sections of what is chosen, and turns the margins with the paper.
import type { Still } from "../engineCalls";
import type { Do } from "./types";

type Run = (command: string, params?: object) => Promise<unknown>;
/** What a setup is given to: the whole document, the section the caret is in, or all from the caret on, which begins a section there. */
export type Part = "all" | "section" | "after";
export type Margins = { top: number; bottom: number; left: number; right: number };
/** A page's paper by its shorter side and its longer one, in points. */
export type Paper = [short: number, long: number];
export type Pages = { landscape: boolean; paper: Paper; margins: Margins };

type Section = { pageW: number; pageH: number; landscape: boolean; marginTop: number; marginBottom: number; marginLeft: number; marginRight: number }; /* physical: the file's own sides of its paper */
type Pos = { path: number[]; off: number; story: unknown };
type Chosen = { anchor: Pos; focus: Pos };
type Call = [command: string, params: object];
type Told = { sections: { endBlock: number; props: Section }[] };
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

/** The pages where the caret is, and which parts of the document they can be set for. */
export async function pagesNow(run: Run): Promise<{ now: Pages; parts: Part[] }> {
  const [section, { sections }, chosen] = await read(run);
  // A section begins in the document's own words alone: not in a table's cell, a header or a note.
  const begins = [chosen.anchor, chosen.focus].every(({ path, story }) => story === "body" && path.length === 1);
  return { now: pagesOf(section), parts: ["all", ...(sections.length > 1 ? ["section" as const] : []), ...(begins ? ["after" as const] : [])] };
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

/** Sets a part of the document's pages; what is chosen stays, and so does what is looked at, but where a section begins. */
export async function setPages(run: Run, still: Still | undefined, part: Part, wanted: Partial<Pages>): Promise<void> {
  const [section, told, chosen] = await read(run), calls = callsFor([pagesOf(section)], wanted);
  const send = (sent: Call[]) => Promise.all(sent.map(([command, params]) => run(command, params)));
  if (part !== "after") {
    const sent = part === "all" ? throughout(told, chosen, wanted) : calls;
    await (still ? still(() => send(sent)) : send(sent));
    return;
  }
  if (!calls.length) return;
  await run("layout.break", { kind: "nextPage" });
  const [, { sections }, { focus }] = await read(run);
  await send([["select.range", { anchor: focus, focus: at(sections.at(-1)!.endBlock) }], ...calls, ["caret.set", { pos: focus }]]);
}

/** File › Page setup and Format › Page orientation, each its window. */
export const pageSetup: Do = ({ chips }) => chips?.window?.("pageSetup");
export const orientation: Do = ({ chips }) => chips?.window?.("orientation");
