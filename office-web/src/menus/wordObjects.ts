// Format's lines for what is picked in a Word file — a table, a picture, a shape (word.ts).
import { aside, type Call } from "../engineCalls";
import { columnTypeLine } from "./smartChips";
import { quietly, runs, type Ask, type Do, type Doing, type Line } from "./types";
import { altAsk, isFileName } from "./altWords";
import { objectNow, type WordObject } from "./wordObjectChosen";
import { t, type MessageKey } from "../i18n";

/** A list's choices, each a value and its words. */
export const choices = (pairs: [string, MessageKey][]) => pairs.map(([value, label]) => ({ value, label: t(label) }));
/** Format › Borders and lines of a shape: its outline's colour, weight and dashes. The engine gives none to a picture or a chart. */
export const borderLines: Line[] = [
  { label: "tool.stroke", sub: [{ label: "tool.stroke", colour: { none: "colour.transparent", noneLast: true, pick: (colour) => (doing) => doing.run("shape.outline", { color: colour ?? null }) } }] },
  { label: "tool.weight", sub: [1, 2, 3, 4, 8, 12, 16, 24].map((width): Line => ({ label: "tool.weight", text: `${width}pt`, do: (doing) => doing.run("shape.outline", { width }) })) },
  { label: "tool.dash", sub: (["solid", "dash", "sysDot", "dashDot"] as const).map((dash): Line => ({ label: `dash.${dash}` as MessageKey, do: (doing) => doing.run("shape.outline", { dash }) })) },
];
/** A line whose window opens with what is so of the object chosen now: what isn't changed in it stays as it is. */
const asIs = (ask: (now: WordObject | null, run: Doing["run"]) => Ask): Do => async (doing) => doing.ask(ask(await objectNow(engineOf(doing)), doing.run));
/** The alt text of a picture, a chart or a shape. */
export const altTextLine: Line = {
  label: "image.altText", own: true, opens: true, alsoKeys: "Mod+Alt+Y", ownWhen: (here) => Boolean(here.object && !here.boxed),
  do: (doing) => {
    const now = objectNow(engineOf(doing));
    doing.ask(altAsk(now.then((object) => object?.alt ?? ""), async (text) => {
      const kind = (await now)?.kind ?? "picture";
      return doing.run(kind === "picture" ? "picture.altText" : "object.altText", { text });
    }));
  },
};
const sides = ["left", "top", "right", "bottom"] as const;
/** The size of a picture with that much of its sides cropped, as large as it is drawn now: with none told, the engine stretches what is left over the whole. */
const sizeCut = ({ width, height, crop }: WordObject, next: WordObject["crop"]) => {
  const left = (n: 0 | 1) => Math.max(0.05, 1 - next[n] - next[n + 2]) / (1 - crop[n] - crop[n + 2]);
  return { width: width * left(0), height: height * left(1) };
};
const wraps = () => choices([["inline", "wrap.inline"], ["square", "wrap.square"], ["topAndBottom", "wrap.topAndBottom"], ["behindText", "wrap.behind"], ["inFrontOfText", "wrap.front"]]);
/** Format › Image, on a picture picked: its options, its alt text, another picture in its place, the picture as it came, cropping. */
export const imageLines: Line[] = [
  {
    label: "image.options",
    do: asIs((now, run) => {
      const size = (points = 0) => (points >= 1 && points <= 2000 ? String(Math.round(points)) : undefined);
      // Text that keeps to a picture's own outline goes round it as beside a square one, for the choices here.
      const shown: Record<string, string | undefined> = { width: size(now?.width), height: size(now?.height), wrap: !now ? "inline" : wraps().some(({ value }) => value === now.wrap) ? now.wrap : "square" };
      return {
        title: "image.options",
        fields: [
          { name: "width", label: "ask.width", kind: "number", value: shown.width, optional: true, least: 1, most: 2000 },
          { name: "height", label: "ask.height", kind: "number", value: shown.height, optional: true, least: 1, most: 2000 },
          { name: "wrap", label: "ask.wrap", kind: "choice", value: shown.wrap, choices: wraps() },
        ],
        press: "ask.apply",
        then: async (asked) => {
          const changed = (["width", "height"] as const).filter((side) => asked[side] && asked[side] !== shown[side]);
          // One side alone keeps the picture's proportions.
          if (changed.length) await run("picture.size", { ...Object.fromEntries(changed.map((side) => [side, Number(asked[side])])), lockAspect: changed.length < 2 });
          if (!now || asked.wrap !== shown.wrap) await run("arrange.wrap", { wrap: asked.wrap });
        },
      };
    }),
  },
  altTextLine,
  { label: "image.replace", do: (doing) => doing.picture(async ({ base64, name }) => {
    const now = await objectNow(engineOf(doing));
    await doing.run("picture.change", { data: base64 });
    if (isFileName(now?.alt)) await doing.run("picture.altText", { text: name ?? "" });
  }) },
  { label: "image.reset", do: async (doing) => {
    const now = await objectNow(engineOf(doing));
    await doing.run("picture.reset");
    // The engine shows all of it again in the room of what was left: it is as wide as that was, and as high as the whole
    // picture is at that width, as on a slide (slidePictures.ts).
    if (!now?.crop.some(Boolean)) return;
    const { width, height } = sizeCut(now, [0, 0, 0, 0]);
    await doing.run("picture.size", { width: now.width, height: (now.width * height) / width, lockAspect: false });
  } },
  {
    label: "image.crop",
    do: asIs((now, run) => {
      const cut = now?.crop ?? [0, 0, 0, 0];
      // A file may have a picture's room larger than it, a side less than none cropped: kept so where it isn't changed.
      const shown = cut.map((part) => String(Math.max(0, Math.round(part * 100))));
      return {
        title: "image.crop",
        fields: sides.map((side, n) => ({ name: side, label: `ask.crop${side[0].toUpperCase()}${side.slice(1)}` as MessageKey, kind: "number" as const, value: shown[n], least: 0, most: 95 })),
        press: "ask.apply",
        then: (asked) => {
          const next = sides.map((side, n) => (asked[side] === shown[n] ? cut[n] : Number(asked[side]) / 100)) as WordObject["crop"];
          return run("picture.crop", { ...Object.fromEntries(sides.map((side, n) => [side, next[n]])), ...(now && sizeCut(now, next)) });
        },
      };
    }),
  },
];
/** Insert › Page elements › Inline caption, and a picked object's: a numbered line of words under it. */
export const captionLine: Line = {
  label: "insert.inlineCaption",
  do: (doing) => doing.ask({
    title: "insert.caption",
    fields: [
      { name: "label", label: "ask.captionOf", kind: "choice", value: t("caption.figure"), choices: [t("caption.figure"), t("caption.table"), t("caption.equation")].map((label) => ({ value: label, label })) },
      { name: "text", label: "ask.text", optional: true },
    ],
    press: "ask.insert",
    then: ({ label, text }) => doing.run("references.caption", { label, ...(text ? { text } : {}) }),
  }),
};
type Spot = { story: string; path: number[]; off: number };
type Cell = { cell?: { span?: number; vmerge?: string }; row?: { header?: boolean } };
/** The table the caret is in, by its path, and the caret's row and column in it. */
async function caretTable(doing: Doing): Promise<{ focus: Spot; table: number[]; row: number; column: number } | null> {
  const { focus } = ((await doing.run("document.selection")) ?? {}) as { focus?: Spot };
  if (!focus || focus.path.length < 4) return null;
  return { focus, table: focus.path.slice(0, -3), row: focus.path[focus.path.length - 3], column: focus.path[focus.path.length - 2] };
}
/** What puts the caret in a cell. */
const inCell = ({ story }: Spot, path: number[]): Call => ["caret.set", { pos: { story, path: [...path, 0], off: 0 } }];
const engineOf = (doing: Doing) => ({ execute: quietly(doing) });
/** How many rows are read in a frame, two commands each. */
const atOnce = 12;
/** How many rows there are from one on, one after another, whose cell in a column is `wanted`, read with the caret left where it is. */
async function cellsDown(doing: Doing, at: { focus: Spot; table: number[] }, from: number, column: number, wanted: (cell: Cell) => boolean): Promise<number> {
  for (let row = from; ; row += atOnce) {
    const read = await aside(engineOf(doing), Array.from({ length: atOnce }, (_, n): Call[] => [inCell(at.focus, [...at.table, row + n, column]), ["table.properties", {}]]));
    // A row the table hasn't leaves the caret where it was: what is said then is of another cell.
    const end = read.findIndex(([there, said]) => there === null || !said || !wanted(said as Cell));
    if (end >= 0 || !read.length) return row - from + Math.max(0, end);
  }
}
/** Insert header row: a row put in above the first, kept as the table's heading on each page. */
const headerRow: Do = async (doing) => {
  const at = await caretTable(doing);
  if (!at) return;
  for (const [command, parameters] of [inCell(at.focus, [...at.table, 0, 0]), ["table.insertRowAbove"], ["table.properties", { headerRow: true }]] as Call[]) await doing.run(command, parameters);
};
/** Unpin header rows: the rows kept as the table's heading, from its first, no longer. */
const unpin: Do = async (doing) => {
  const at = await caretTable(doing);
  if (!at) return;
  const rows = await cellsDown(doing, at, 0, 0, ({ row }) => Boolean(row?.header));
  await aside(engineOf(doing), Array.from({ length: rows }, (_, row): Call[] => [inCell(at.focus, [...at.table, row, 0]), ["table.properties", { headerRow: false }]]));
  await doing.run("document.selection");
};
/** Unmerge cells: the cell the caret is in split back into the cells it was merged from, across and down. */
const unmerge: Do = async (doing) => {
  const at = await caretTable(doing);
  if (!at) return;
  const { cell } = ((await doing.run("table.properties", {})) ?? {}) as Cell;
  const below = cell?.vmerge === "restart" ? await cellsDown(doing, at, at.row + 1, at.column, (one) => one.cell?.vmerge === "continue") : 0;
  await doing.run("table.split", { columns: Math.max(1, cell?.span ?? 1), rows: below + 1 });
};
/** Format › Table's lines the right-click menu has too (context/lines.ts). */
export const splitLine: Line = {
  label: "table.split",
  do: (doing) => doing.ask({
    title: "table.split",
    fields: [{ name: "columns", label: "ask.columns", kind: "number", value: "2", least: 1, most: 63 }, { name: "rows", label: "ask.rows", kind: "number", value: "1", least: 1, most: 100 }],
    press: "ask.apply",
    then: ({ columns, rows }) => doing.run("table.split", { columns: Number(columns), rows: Number(rows) }),
  }),
};
export const pinLine: Line = runs("table.pinHeader", "table.repeatHeader");
export const sortUp: Line = runs("table.sortAscending", "table.sort", { descending: false });
export const sortDown: Line = runs("table.sortDescending", "table.sort", { descending: true });
export const propertiesLine: Line = {
  label: "table.properties",
  do: (doing) => doing.ask({
    title: "table.properties",
    fields: [
      { name: "align", label: "ask.tableAlign", kind: "choice", value: "left", choices: choices([["left", "format.left"], ["center", "format.center"], ["right", "format.right"]]) },
      { name: "widthPct", label: "ask.widthPercent", kind: "number", optional: true, least: 10, most: 100 },
    ],
    press: "ask.apply",
    then: ({ align, widthPct }) => doing.run("table.properties", { align, ...(widthPct ? { widthPct: Number(widthPct) } : {}) }),
  }),
};
/** Format › Table, in its order. */
export const tableLines: Line[] = [
  { label: "table.headerRow", do: headerRow },
  "line",
  runs("table.rowAbove", "table.insertRowAbove"), runs("table.rowBelow", "table.insertRowBelow"),
  runs("table.columnLeft", "table.insertColumnLeft"), runs("table.columnRight", "table.insertColumnRight"),
  "line",
  runs("table.deleteRow", "table.deleteRow"), runs("table.deleteColumn", "table.deleteColumn"), runs("table.delete", "table.deleteTable"),
  "line",
  pinLine,
  { label: "table.unpinHeader", do: unpin, finishing: ["caret.set"] },
  "line",
  runs("table.evenRows", "table.distributeRows"), runs("table.evenColumns", "table.distributeColumns"),
  "line",
  runs("table.merge", "table.merge", undefined, { off: (here) => !here.cells }),
  { label: "table.unmerge", do: unmerge, off: (here) => !here.merged, finishing: ["caret.set"] },
  "line",
  splitLine,
  "line",
  sortUp,
  sortDown,
  columnTypeLine,
  "line",
  propertiesLine,
];
