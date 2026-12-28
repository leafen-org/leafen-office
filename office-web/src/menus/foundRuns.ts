// The engines' commands as the menus' search runs them, by their names alone (searchIndex.ts): which have nothing to work
// on where the person is, and aren't found there, and whether one that said nothing did anything.
import type { Kind } from "../engine";
import type { Control } from "../engineCalls";
import { rangeOf } from "./sheetCells";

type Engine = Control & { request: (method: string, parameters: object) => Promise<unknown>; uiInspect: () => Promise<unknown> };
type Listed = { id?: string; enabled?: boolean };
type Book = { activeSheet: number; activeCell?: string; sheets: { tables?: { range: string }[] }[] };

/** A workbook's engine says of its tables' and its pivot tables' commands that they may run wherever the person is, and refuses them out of one. */
async function outOfTables(control: Control): Promise<(id: string) => boolean> {
  const [book, pivot] = await Promise.all([control.execute("document.inspect") as Promise<Book>, control.execute("pivot.fields").then(() => true, () => false)]);
  const { from: [column, row] } = rangeOf(book.activeCell);
  const inTable = book.sheets[book.activeSheet]?.tables?.some(({ range }) => {
    const { from, to } = rangeOf(range);
    return column >= from[0] && column <= to[0] && row >= from[1] && row <= to[1];
  });
  return (id) => (/^table\./u.test(id) && !inTable) || (/^pivot\.|^insert\.pivotChart$/u.test(id) && !pivot);
}

/** A document's engine says of its undo and redo that they may run with no step to take back or do again. */
async function outOfSteps(control: Control): Promise<(id: string) => boolean> {
  const { canUndo, canRedo } = (await control.execute("document.inspect")) as { canUndo?: boolean; canRedo?: boolean };
  return (id) => (/^edit\.undo/u.test(id) && canUndo === false) || (id === "edit.redo" && canRedo === false);
}

/** The engine's commands that may not run where the person is, asked as the search opens: with its box open nothing else is pressed. */
export async function idleHere(control: Engine, kind: Kind): Promise<Set<string>> {
  const [listed, out] = await Promise.all([control.request("engine.commands", {}), (kind === "xlsx" ? outOfTables(control) : kind === "docx" ? outOfSteps(control) : Promise.resolve(null)).catch(() => null)]);
  const commands = Object.values((listed as { commands?: Listed[] }).commands ?? (listed as Listed[]));
  return new Set(commands.flatMap(({ id, enabled }) => (id && (enabled === false || out?.(id)) ? [id] : [])));
}

/** What these do is seen in nothing told of the file or the window: a tool taken up, a look or words held, words read aloud, a slide's setting. */
const unseen = /^(draw\.(?!inkToShape|convertInk|lassoDelete)|readAloud\.|edit\.(copy|formatPainter|clearClipboard)|smartArt\.textPane$|equation\.normalText$|design\.hideBackgroundGraphics$|file\.(print|export|encrypt))/u;
/** What changes with no command, or of a command that changed nothing: how the window is drawn, and the step for an undo it leaves. */
const drawnOnly = ["perf", "status", "documents", "dirty", "caret", "focused", "proofing", "animPreview", "windows", "message", "agentLink"];
const stepsOnly = ["dirty", "path", "redo", "modified"];

const without = (told: unknown, names: string[]) => Object.fromEntries(Object.entries((told ?? {}) as object).filter(([name]) => !names.includes(name)));
async function toldNow(control: Engine, kind: Kind): Promise<string> {
  const [window, file, slide] = await Promise.all([control.uiInspect(), control.execute("document.inspect"), kind === "pptx" ? control.execute("slide.inspect") : null]);
  // A presentation's says a step was taken whatever it changed; the others', only where something was.
  return JSON.stringify([without(window, drawnOnly), without(file, kind === "pptx" ? [...stepsOnly, "undo"] : stepsOnly), slide]);
}

/** Runs a command found, and answers whether anything came of it: a sheet's arrows and circles are drawn, and only their answer says so. */
export async function didSomething(control: Engine, kind: Kind, command: string): Promise<boolean> {
  if (unseen.test(command)) return control.execute(command, {}).then(() => true);
  const before = await toldNow(control, kind).catch(() => null);
  const answer = (await control.execute(command, {})) as { invalid?: unknown[]; arrows?: unknown[] } | unknown[] | null;
  const drawn = Array.isArray(answer) ? answer : (answer?.invalid ?? answer?.arrows);
  if (drawn?.length || before === null) return true;
  return (await toldNow(control, kind).catch(() => null)) !== before;
}
