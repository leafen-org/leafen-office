// The looks a workbook's cells were given and the drive hasn't yet, kept on this device with the cells entered
// (enteredCells.ts). A large workbook is written out in a second or more, in which its page hears nothing: Safari's engine
// closes a tab whose page took longer than a moment to say whether it may, and Firefox one that took a second, asking no one.
// What was entered was here by itself then, and what was done to the looks was in the engine alone. So each is put down as
// it is done, before the engine is asked for a save: what it made of the cells chosen, and none of what it left as it was.
// Done again to cells that have it, it changes nothing. What goes by what each cell was — a size larger, a decimal less —
// is told so of one cell alone. All else done to a workbook, its borders and its rows, is in a save.
import type { EngineControl } from "./engine";

type Fields = Record<string, unknown>;
type Style = { font: Fields; fill: Fields; align: Fields; protection: Fields; num_fmt: string };
/** Cells of a sheet, as they are chosen (`A2:B3,D5`), and what of their looks was done. */
export type Look = { sheet: string; range: string; style: Partial<Style> };
type Made = { part: keyof Style; fields?: string[]; alone?: boolean };

const font = (...fields: string[]): Made => ({ part: "font", fields }), align = (...fields: string[]): Made => ({ part: "align", fields }), number: Made = { part: "num_fmt" };
const face = font("name", "family", "charset", "minor"), size = font("size"), under = font("underline"), raised = font("vert"), across = align("h", "indent"), down = align("v");
const alone = (made: Made): Made => ({ ...made, alone: true });
/** What of a cell's looks each command makes, the same in every cell chosen, or in one `alone`. */
const makes: Record<string, Made> = {
  "home.bold": font("bold"), "home.italic": font("italic"), "home.underline": under, "home.doubleUnderline": under, "home.strikethrough": font("strike"),
  "home.superscript": raised, "home.subscript": raised, "home.fontName": face, "home.fontSize": size, "home.increaseFontSize": alone(size), "home.decreaseFontSize": alone(size),
  "home.fontColor": font("color"), "home.fillColor": { part: "fill", fields: ["pattern", "fg", "bg"] },
  "home.alignLeft": across, "home.alignCenter": across, "home.alignRight": across, "home.justify": across, "home.increaseIndent": alone(across), "home.decreaseIndent": alone(across),
  "home.alignTop": down, "home.alignMiddle": down, "home.alignBottom": down, "home.wrapText": align("wrap"), "home.shrinkToFit": align("shrink"),
  "home.numberFormat": number, "home.accounting": number, "home.percent": number, "home.comma": number, "home.increaseDecimal": alone(number), "home.decreaseDecimal": alone(number),
  "home.lockCell": { part: "protection", fields: ["locked"] },
};

/** The commands that change how cells look otherwise: what is around them, what they are merged with, all of it at once. */
const others = new Set(["home.borders", "home.orientation", "home.mergeCells", "home.mergeAcross", "home.mergeCenter", "home.unmergeCells", "home.cellStyle", "home.formatCells", "home.formatAsTable", "home.currency",
  "edit.clearFormats"]);
/** Whether a command changes how the cells chosen look. */
export const isLook = (command: string): boolean => command in makes || others.has(command);

/** What each does, by what the engine's undo list calls it; none it calls something else by too. */
export type Labels = Map<string, Made>;
export function looksBy(commands: { id?: string; label?: string }[]): Labels {
  const labels: Labels = new Map(), others = new Set<string>();
  for (const { id = "", label = "" } of commands) makes[id] && !labels.has(label) ? labels.set(label, makes[id]) : others.add(label);
  for (const label of others) labels.delete(label);
  return labels;
}

/** What the engine says of the workbook, and of the cell the keys are at, one of those chosen. */
export type Shown = { activeSheet?: number; sheets?: { name?: string }[]; selection?: string } | null;
export type Styled = { cell?: string; style?: Style } | null;

/**
 * What was `done`, by the undo list, to the cells still chosen: null where any of it was something else, or the cell the
 * keys are at looks as it did `before`: it was done to others then.
 */
export function lookMade(done: string[], labels: Labels, book: Shown, cell: Styled, before: Styled): Look | null {
  const sheet = book?.sheets?.[book.activeSheet ?? 0]?.name, range = book?.selection, now = cell?.style;
  if (!sheet || !range || !now || !done.length) return null;
  const style: Partial<Style> = {};
  for (const label of done) {
    const made = labels.get(label);
    if (!made || (made.alone && !/^[A-Z]+\d+$/u.test(range))) return null;
    const { part, fields } = made;
    Object.assign(style, { [part]: fields ? { ...(style[part] as Fields), ...Object.fromEntries(fields.map((field) => [field, (now[part] as Fields)[field] ?? null])) } : now[part] });
  }
  const was = before?.cell === cell.cell ? before?.style : null;
  return was && Object.keys(style).some((part) => JSON.stringify(was[part as keyof Style]) !== JSON.stringify(now[part as keyof Style])) ? { sheet, range, style } : null;
}

/** `looks` with one more: what is done to the same cells again is one with it. */
export function further<One extends Look>(looks: One[], look: One): One[] {
  const last = looks.at(-1);
  if (last?.sheet !== look.sheet || last.range !== look.range) return [...looks, look];
  const style = { ...last.style, ...look.style };
  for (const part of ["font", "align"] as const) if (last.style[part] && look.style[part]) style[part] = { ...last.style[part], ...look.style[part] };
  return [...looks.slice(0, -1), { ...look, style }];
}

/** Whether the cells have it, by the first of them and the last; null where there are none such any more. */
export async function hasLook(control: EngineControl, { sheet, range, style }: Look): Promise<boolean | null> {
  // Whole columns and rows are chosen as `F:F` and `5:5`.
  const ends = [/^([A-Z]*)(\d*)/u, /([A-Z]*)(\d*)$/u].map((end) => ((at) => `${at?.[1] || "A"}${at?.[2] || 1}`)(end.exec(range)));
  const cells = (await Promise.all(ends.map((cell) => control.request("cell.get", { sheet, cell }).catch(() => null)))) as Styled[];
  if (cells.some((cell) => !cell?.style)) return null;
  const same = (one: unknown, other: unknown) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null);
  return cells.every((cell) => Object.entries(style).every(([part, made]) => ((now) => (typeof made === "string" ? now === made
    : Object.entries(made).every(([field, one]) => same(one, (now as Fields)[field]))))(cell!.style![part as keyof Style])));
}

/** Gives the cells it again, as one thing done; whether they took it. */
export async function lookAgain(control: EngineControl, { sheet, range, style: { num_fmt, ...style } }: Look): Promise<boolean> {
  const engine = control.one(), name = style.font?.name;
  const calls = [engine.execute("home.formatCells", { sheet, range, style: { ...style, ...(num_fmt !== undefined && { numFmt: num_fmt }) } })];
  // Named by its own command, its letters come with it (pageEngine.ts).
  if (typeof name === "string") calls.unshift(engine.execute("home.fontName", { sheet, range, name }));
  return (await Promise.allSettled(calls)).every(({ status }) => status === "fulfilled");
}
