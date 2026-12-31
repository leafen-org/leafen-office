// A chart, a picture or a shape chosen in a sheet, taken by itself: found under the right button, copied, cut and pasted.
// The engine copies cells alone, whatever is chosen: Copy with a chart chosen took the cell behind it, and Cut and Paste
// moved that cell's number into another. So what is chosen is asked first, and an object is kept here by a mark that
// stands on the clipboard for it. Pasted, a chart is made again whole by way of a sheet of its own (`chartAgain`), a
// picture and a plain shape by what the file says of them (sheetObjectMade.ts); one cut stays where it is till it is
// pasted, as cells cut do, and is moved. With an object chosen nothing is pasted into the cell behind it.
import type { EngineControl } from "../engine";
import type { Call, Control } from "../engineCalls";
import { asOne } from "../pageEngine";
import { ProtectedSheet, whyNot, type Guarded } from "../protectedSheet";
import { t, type MessageKey } from "../i18n";
import type { CopiedCells } from "./carriedCells";
import { wordless } from "./clipboardKeys";
import { madeOf, type Made } from "./sheetObjectMade";
import { letters, spanOf } from "./sheetPlaces";
import { give, onSheet } from "./sheetTurns";
import type { Do, Here, OwnKeys } from "./types";

export type SheetObject = { kind: string; id: number };
/** One as the engine lists a sheet's, from the lowest to the topmost, with the cell its corner is in. */
export type Listed = SheetObject & { at: string; anchorMode?: string };
type Asks = Control & { uiInspect: () => Promise<unknown>; request: (method: string, parameters?: object) => Promise<unknown> };
type Book = { activeSheet: number; activeCell: string; selection: string; sheets: { name: string; charts?: { id: number }[] }[] };
type Seen = { selectedObject?: SheetObject | null; editor?: unknown; mode?: string } | null;

/** What is chosen, by what the engine's window says: an object, null where it is cells; and whether words are being written, in a cell or in the object. */
export function objectSeen(seen: Seen): { object: SheetObject | null; writing: boolean } {
  const object = seen?.selectedObject ?? null;
  return { object, writing: Boolean(seen?.editor) || Boolean(object && seen?.mode && seen.mode !== "Ready") };
}
/** The object chosen, `taken` once the engine has the keys and presses before this (here.ts Watched). */
export async function objectChosenIn(control: Asks, taken?: Promise<void>): Promise<SheetObject | null> {
  if (taken) await taken;
  const { object, writing } = objectSeen((await control.uiInspect().catch(() => null)) as Seen);
  return writing ? null : object;
}

/** What the keys go to in a workbook now: the object chosen, words being written in one or in a cell, or the cells. */
export async function keysTo(control: Asks, taken?: Promise<void>): Promise<"object" | "writing" | "cells"> {
  if (taken) await taken;
  const { object, writing } = objectSeen((await control.uiInspect().catch(() => null)) as Seen);
  return writing ? "writing" : object ? "object" : "cells";
}
/**
 * The keys that fill cells from those beside them, which the engine answers by itself: with an object chosen it filled
 * the cell behind, over the number there. Where a key or a press came since what is chosen was read, it is asked. In a
 * cell being written in the engine does nothing by them.
 */
export const fillKeys: OwnKeys[] = ([["Mod+D", "edit.fillDown"], ["Ctrl+D", "edit.fillDown"], ["Mod+R", "edit.fillRight"], ["Ctrl+R", "edit.fillRight"], ["Ctrl+E", "edit.flashFill"]] as const).map(([keys, command]) => ({
  keys,
  when: (_, now) => !now || Boolean(now.object && !now.boxed),
  do: async (doing) => {
    const to = await doing.keysTo?.();
    if (to === "object") doing.tell?.(t("menu.notHere"));
    else if (to === "cells") await doing.run(command);
  },
  waits: true,
}));

/**
 * Delete and Backspace on a protected sheet, which the engine answers by itself: over a locked cell with nothing in it
 * Delete did nothing with no word of why, and a chart chosen went from a sheet whose protection keeps its objects. So
 * the sheet is asked first, and the engine has the key where it takes what the key does. Backspace opens a cell to be
 * written in, which the engine refuses on a locked one, and is asked about over an object alone.
 */
export const emptyingKeys: OwnKeys[] = ([["Delete", 46], ["Backspace", 8]] as const).map(([key, code]) => ({
  keys: key,
  when: (here, now) => here.view.protected === true && onSheet(here, now) && (key === "Delete" || (now ? now.object === true : Boolean(here.view.object))),
  do: async (doing) => {
    const to = await doing.keysTo?.();
    const does = to === "object" ? "object.delete" : to === "cells" && key === "Delete" ? "edit.clearContents" : null;
    if (!does || (await doing.takes?.(does))) await give(key, code);
  },
  waits: true,
}));

/** Does something to the cells chosen: with an object chosen nothing to the cell behind it, which is said. */
export const toCells = (command: string): Do => async (doing) => ((await doing.keysTo?.()) === "object" ? doing.tell?.(t("menu.notHere")) : doing.run(command));

/** Whether something is chosen over the cells whose look isn't theirs to have: a picture or a shape, whose words the engine gives none. */
export const looksNowhere = ({ view }: Here): boolean => Boolean(view.object) && (view.object as SheetObject).kind !== "chart";
/**
 * Before the cells chosen are given a look, by a line, a button or a colour: whether they are to have it. With a chart
 * chosen they are, and it is let go of, for them to be seen chosen; behind a picture or a shape, its words being written
 * or not, they would change unseen, and don't.
 */
export async function looksForCells(control: Asks, taken?: Promise<void>): Promise<boolean> {
  if (taken) await taken;
  const { object } = objectSeen((await control.uiInspect().catch(() => null)) as Seen);
  if (object?.kind === "chart") await choose(control, null);
  return !object || object.kind === "chart";
}

/** All of the sheet's, from the lowest to the topmost. */
export const listed = async (control: Control) => ((await control.execute("arrange.selectionPane").catch(() => null)) ?? []) as Listed[];
const choose = (control: Asks, object: SheetObject | null) => control.request("ui.object.select", object ? { kind: object.kind, id: object.id } : {}).catch(() => null);
/** How many are asked after in a frame. */
const atOnce = 40;

/**
 * Chooses the object at a place of the engine's window, the topmost there, and answers it: null where none is, and
 * then none is chosen. The engine tells where one stands as it is chosen, and by nothing else: they are asked after
 * within a frame that ends with the one chosen `before`, so that none of the others is seen chosen. `all` are the
 * sheet's (`listed`), asked for with whatever else the press asks, so that one on a sheet with none waits for nothing.
 */
export async function chooseObjectAt(control: Asks, x: number, y: number, before: SheetObject | null, all: Listed[]): Promise<SheetObject | null> {
  let found: SheetObject | null = null;
  for (let from = 0; from < all.length; from += atOnce) {
    const some = all.slice(from, from + atOnce);
    const told = (await Promise.all([...some, before].map((one) => choose(control, one)))) as ({ rect?: [number, number, number, number] } | null)[];
    some.forEach((one, n) => {
      const [left, top, width, height] = told[n]?.rect ?? [0, 0, -1, -1];
      if (x >= left && x <= left + width && y >= top && y <= top + height) found = one;
    });
  }
  if (found || before) await choose(control, found);
  return found;
}

const markName = "data-leafen-object";
/** The mark of an object on the clipboard, in its HTML; "" where that has none. */
const objectMark = (html: string): string => new RegExp(`${markName}="([^"]*)"`, "u").exec(html)?.[1] ?? "";
/** Whether what is pasted stands for an object, of this workbook or of another file, and has no words for a cell. */
export const isObject = (html: string, text: string) => Boolean(objectMark(html)) || text === wordless;
/** The cell a row below and a column after one: where a copy goes beside what it is of. */
const beside = (cell: string) => {
  const { rows, columns } = spanOf(cell);
  return `${letters(columns[0] + 1)}${rows[0] + 1}`;
};

/** Sends calls in one frame as one thing to undo; where any is refused, none of it stays. */
async function wholly(control: EngineControl, calls: Call[]): Promise<void> {
  const one = asOne(control) as Guarded;
  // Asked first, what a protected sheet takes is known to all of them at once, and they go together.
  void one.takes("chart.move");
  const list: Call = ["history.list", {}];
  const sent = ([command, parameters]: Call) =>
    one.execute(command, parameters).then((value) => ({ value, error: null }), (error: unknown) => ({ value: null, error: error ?? true }));
  const answers = await Promise.all([list, ...calls, list].map(sent));
  const wrong = answers.find(({ error }) => error);
  if (!wrong) return;
  const [before, after] = [answers[0], answers[answers.length - 1]].map(({ value }) => JSON.stringify((value as { undo?: string[] } | null)?.undo));
  if (before !== after) await control.step("undo");
  throw wrong.error;
}

/**
 * A chart made once more on a sheet at a cell, as it is to the last of its colours. The engine copies no chart, but a
 * sheet with all that is on it: the chart goes to a sheet of its own, which is copied, and both come back from the two.
 * What it draws stays the cells it drew, as those are on neither. All of it is one frame: no tab of theirs shows.
 */
async function chartAgain(control: EngineControl, book: Book, chart: number, from: string, at: string): Promise<SheetObject | null> {
  const to = book.sheets[book.activeSheet].name;
  const count = book.sheets.length;
  const alone = `leafen ${Date.now().toString(36)}`;
  const again = `${alone} (2)`;
  const charts = book.sheets.find(({ name }) => name === from)?.charts ?? [];
  const under = charts.length - 1 - charts.findIndex(({ id }) => id === chart);
  await wholly(control, [
    ["home.insertSheet", { name: alone, before: count }],
    ["sheet.activate", { sheet: from }], ["chart.move", { chart, sheet: alone }],
    ["sheet.move", { sheet: count, to: count + 1, copy: true }],
    ["sheet.activate", { sheet: alone }], ["chart.move", { chart, sheet: from }],
    // Back under the ones it was under.
    ["sheet.activate", { sheet: from }], ...Array.from({ length: under }, (): Call => ["arrange.sendBackward", { kind: "chart", id: chart }]),
    ["sheet.activate", { sheet: again }], ["chart.move", { sheet: to, at }],
    ["home.deleteSheet", { sheet: again }], ["home.deleteSheet", { sheet: alone }],
    ["sheet.activate", { sheet: to }], ["selection.set", { range: book.selection, active: book.activeCell }],
  ]);
  const was = new Set(book.sheets[book.activeSheet].charts?.map(({ id }) => id));
  const now = (await control.execute("document.inspect", {})) as Book;
  const made = now.sheets[now.activeSheet].charts?.find(({ id }) => !was.has(id) && (id !== chart || from !== to));
  return made ? { kind: "chart", id: made.id } : null;
}

/** An object copied or cut: its mark, the sheet it was on, and what makes another of it (a chart's is the chart itself). */
type Held = { mark: string; object: SheetObject; sheet: string; cut: boolean; made: Made | null };

export type ObjectPasting = {
  /** Keeps an object for a paste, and answers what stands for it on the clipboard; nothing where no other can be made of it. */
  copied: (object: SheetObject, cut: boolean) => Promise<CopiedCells>;
  /** Pastes the object that what is pasted stands for, or, with an object chosen, nothing: false where the paste is of cells or words, for the cells. `last` where that may be what was copied last here. */
  paste: (html: string, text: string, last: boolean) => Promise<boolean>;
  /** Whether what was copied last here is an object. */
  isLast: () => boolean;
  /** Cells were copied after it. */
  over: () => void;
};

export function objectPasting(control: EngineControl, tell: (said: MessageKey) => void): ObjectPasting {
  let held: Held | null = null;
  let last = false;
  const inspect = () => control.execute("document.inspect", {}) as Promise<Book>;

  const put = async (what: Held, chosen: SheetObject | null): Promise<void> => {
    const book = await inspect();
    const here = book.sheets[book.activeSheet].name;
    const { object, sheet, cut, made } = what;
    const { kind, id } = object;
    const takes = control.takes;
    if (!(await takes("object.move", { sheet: here })) || (cut && !(await takes("object.move", { sheet })))) throw new ProtectedSheet();
    let now: SheetObject | null = object;
    if (cut && sheet === here) await control.execute("object.move", { kind, id, at: book.activeCell });
    else if (cut && kind === "chart") {
      await wholly(control, [["sheet.activate", { sheet }], ["chart.move", { chart: id, sheet: here, at: book.activeCell }], ["sheet.activate", { sheet: here }]]);
    } else {
      const place = chosen && (await listed(control)).find((one) => one.id === chosen.id && one.kind === chosen.kind)?.at;
      const at = place && !cut ? beside(place) : book.activeCell;
      if (kind === "chart") now = await chartAgain(control, book, id, sheet, at);
      else {
        if (!made) throw new Error("no other can be made of it");
        const one = asOne(control);
        const told = (await one.execute(made.command, { ...made.parameters, at })) as Record<string, number>;
        now = { kind, id: told[kind] ?? Object.values(told)[0] };
        if (made.anchorMode) await one.execute("object.setAnchorMode", { ...now, mode: made.anchorMode });
        if (cut) for (const [command, parameters] of [["sheet.activate", { sheet }], ["object.delete", { kind, id }], ["sheet.activate", { sheet: here }]] as Call[]) await one.execute(command, parameters);
      }
    }
    if (cut && now) held = { ...what, object: now, sheet: here, cut: false };
    if (now) await choose(control, now);
  };

  return {
    copied: async (object, cut) => {
      const book = await inspect();
      const { kind } = object;
      const made = kind === "chart" ? null : await madeOf(control, object, book.activeSheet).catch(() => null);
      if (!cut && kind !== "chart" && !made) return (tell("menu.notHere"), {});
      const mark = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}`;
      held = { mark, object, sheet: book.sheets[book.activeSheet].name, cut, made };
      last = true;
      // The cells copied or cut before are let go: a paste is of this now.
      await control.execute("edit.clearClipboard", {}).catch(() => undefined);
      return { text: wordless, html: `<span ${markName}="${mark}">${wordless}</span>` };
    },
    paste: async (html, text, isLast) => {
      // Pasted as words alone, one comes without its mark.
      const mark = objectMark(html) || (text === wordless && !html && isLast && last ? held?.mark : "");
      const chosen = await objectChosenIn(control);
      if (!chosen && !isObject(html, text)) return false;
      if (!mark || held?.mark !== mark) return (tell("menu.notHere"), true);
      await put(held, chosen).catch((error: unknown) => tell(whyNot(error)));
      return true;
    },
    isLast: () => last,
    over: () => void (last = false),
  };
}
