// The windows of the spreadsheet engine's own that the page has one of its own for: the engine says what is in them in
// English, whatever language it is told, and stands them over the cells they ask for. This is the one place that says
// which: a line of the menus and a key open the page's own at once, and a window the engine opens by itself — by a key of
// its own, or a command found by its name — is shut as it is seen, and the page's opened (useEngineWindows).
import { useEffect } from "react";
import type { Inspected } from "../engine";
import { whenShown } from "../engineShows";
import { t, type MessageKey } from "../i18n";
import { whyNot } from "../protectedSheet";
import { insertCells } from "./insertLines";
import { protect, unprotect } from "./sheetProtect";
import { spanOf } from "./sheetPlaces";
import { quietly, type Choice, type Do, type Line, type OwnKeys } from "./types";

const choices = (words: Record<string, MessageKey>): Choice[] => Object.entries(words).map(([value, label]) => ({ value, label: t(label) }));

/** Data › Data validation, and Insert › Dropdown with a list begun. */
export const validation: Do = (doing) => doing.chips?.panel("checks");
export const dropdown: Do = (doing) => doing.chips?.panel("checks", { begin: "list" });
export const names: Do = (doing) => doing.chips?.panel("names");
export const newName: Do = (doing) => doing.chips?.panel("names", { begin: "new" });
export const functions: Do = (doing) => doing.chips?.panel("functions");
export const optimize: Do = (doing) => doing.chips?.panel("solver");
/** Data › Named ranges, Named functions, Optimization and Data validation. */
export const namesLine: Line = { label: "data.names", do: names };
export const functionsLine: Line = { label: "data.namedFunctions", do: functions };
export const optimization: Line = { label: "data.optimize", do: optimize };
export const validationLine: Line = { label: "data.validation", do: validation };

/** Whole rows or columns chosen are taken away at once; of cells it is asked which way the others come. */
const deleteCells: Do = async (doing) => {
  const { rows, columns } = spanOf(((await quietly(doing)("document.inspect", {})) as { selection?: string } | null)?.selection);
  if (columns[1] - columns[0] === 16383) return doing.run("home.deleteRows");
  if (rows[1] - rows[0] === 1048575) return doing.run("home.deleteColumns");
  return doing.ask({
    title: "context.deleteCells", press: "ask.ok",
    fields: [{ name: "shift", label: "cells.which", kind: "choice", value: "left", choices: choices({ left: "delete.shiftLeft", up: "delete.shiftUp", row: "table.deleteRow", column: "table.deleteColumn" }) }],
    then: ({ shift }) => (shift === "row" ? doing.run("home.deleteRows") : shift === "column" ? doing.run("home.deleteColumns") : doing.run("home.deleteCells", { shift })),
  });
};

/** What Go to finds of a kind, in the sheet or the cells chosen. */
const kinds: Record<string, MessageKey> = {
  "": "goTo.none", blanks: "goTo.blanks", constants: "goTo.constants", formulas: "goTo.formulas", numbers: "goTo.numbers", text: "goTo.text", errors: "goTo.errors", comments: "goTo.comments",
  conditionalFormats: "goTo.conditional", dataValidation: "goTo.validation", visible: "goTo.visible", currentRegion: "goTo.region", lastCell: "goTo.last",
};
const goTo: Do = (doing) => doing.ask({
  title: "goTo.title", press: "goTo.go",
  fields: [
    { name: "reference", label: "goTo.reference", optional: true, placeholder: "B5" },
    { name: "kind", label: "goTo.kind", kind: "choice", value: "", optional: true, choices: choices(kinds) },
  ],
  then: async ({ reference, kind }) => {
    const run = quietly(doing);
    try {
      if (reference?.trim()) await run("edit.goTo", { reference: reference.trim() });
      if (kind) await run("edit.goToSpecial", { kind });
    } catch (error) {
      doing.tell?.(t(/no cells/iu.test(String((error as Error).message)) ? "goTo.noCells" : "goTo.notThere"));
    }
  },
});

const pasteSpecial: Do = (doing) => doing.ask({
  title: "menu.pasteSpecial", press: "menu.paste", runs: "edit.pasteSpecial",
  fields: [
    { name: "what", label: "paste.what", kind: "choice", value: "all", choices: choices({
      all: "paste.all", formulas: "paste.formulas", values: "paste.values", formats: "paste.formats", comments: "paste.comments", validation: "paste.validation",
      allExceptBorders: "paste.noBorders", columnWidths: "paste.widths", formulasAndNumberFormats: "paste.formulasNumbers", valuesAndNumberFormats: "paste.valuesNumbers",
    }) },
    { name: "operation", label: "paste.operation", kind: "choice", value: "none", choices: choices({
      none: "paste.none", add: "paste.add", subtract: "paste.subtract", multiply: "paste.multiply", divide: "paste.divide",
    }) },
    { name: "skipBlanks", label: "paste.skipBlanks", kind: "check", value: "false" },
    { name: "transpose", label: "paste.transposed", kind: "check", value: "false" },
  ],
  then: ({ what, operation, skipBlanks, transpose }) => doing.pasteSpecial?.({
    what, ...(operation === "none" ? {} : { operation }), ...(skipBlanks === "true" ? { skipBlanks: true } : {}), ...(transpose === "true" ? { transpose: true } : {}),
  }),
});

const statistics: Do = async (doing) => {
  type Counts = Record<string, number>;
  const { sheet = {}, workbook = {} } = ((await quietly(doing)("review.workbookStatistics", {})) ?? {}) as { sheet?: Counts & { name?: string }; workbook?: Counts };
  const count = (n: number | undefined) => (n ?? 0).toLocaleString(document.documentElement.lang || "en");
  doing.ask({
    title: "statistics.title", fields: [], press: "ask.ok", then: () => undefined,
    told: [
      ["statistics.sheet", String(sheet.name ?? "")], ["statistics.cells", count(sheet.cellsWithData)], ["statistics.formulas", count(sheet.formulas)], ["statistics.tables", count(sheet.tables)],
      ["statistics.charts", count(sheet.charts)], ["statistics.sheets", count(workbook.sheets)], ["statistics.allCells", count(workbook.cellsWithData)],
    ],
  });
};

/** A name put where a formula is written, or a formula of it begun in the cell chosen. */
const pasteName: Do = async (doing) => {
  const { names: all = [] } = ((await quietly(doing)("formulas.pasteName", {}).catch(() => null)) ?? {}) as { names?: { name: string; refersTo: string }[] };
  if (!all.length) return newName(doing);
  return doing.ask({
    title: "names.paste", press: "ask.insert",
    fields: [{ name: "name", label: "ask.name", kind: "choice", value: all[0].name, choices: all.map(({ name }) => ({ value: name, label: name })) }],
    then: ({ name }) => doing.run("formulas.pasteName", { name }),
  });
};

const unhide: Do = (doing) => {
  const hidden = doing.here?.().hiddenSheets ?? [];
  if (!hidden.length) return doing.tell?.(t("menu.notHere"));
  return doing.ask({
    title: "view.hiddenSheets", press: "ask.ok", fields: [{ name: "sheet", label: "statistics.sheet", kind: "choice", value: String(hidden[0].index), choices: hidden.map(({ index, name }) => ({ value: String(index), label: name })) }],
    then: ({ sheet }) => doing.run("sheet.unhide", { sheet: Number(sheet) }),
  });
};
const says = (words: MessageKey): Do => (doing) => doing.tell?.(t(words));

/** What is opened, or said, in place of each of the engine's windows, by its name for it. */
const insteadOf: Record<string, Do> = {
  dataValidation: validation, nameManager: names, defineName: newName, pasteName, solver: optimize, solverResults: optimize, insertCells, deleteCells, goTo, goToSpecial: goTo,
  pasteSpecial, statistics, unhideSheet: unhide, protectSheet: protect, unprotectSheet: unprotect, find: (doing) => doing.findReplace(), insertLink: (doing) => doing.link(),
  // What a browser's page hasn't: the words of a system to check the spelling by, scripts, a file of the computer's by its path, and to close a file it keeps itself.
  spelling: says("spelling.notInSheets"), macros: says("macros.notHere"), insertPicture: says("menu.notHere"), saveChanges: () => undefined,
};
const named = (seen: Pick<Inspected, "dialog">): string | null => {
  const { dialog } = seen as { dialog?: { name?: unknown } | null };
  return typeof dialog?.name === "string" && Object.hasOwn(insteadOf, dialog.name) ? dialog.name : null;
};
/** Whether what the engine shows is a window the page opens its own in place of. */
export const isInstead = (seen: Pick<Inspected, "dialog">): boolean => named(seen) !== null;

/** The engine's keys for those windows, which open the page's own at once; in a cell being written in they do nothing. */
export const windowKeys: OwnKeys[] = ([
  ["F7", "spelling"], ["F3", "pasteName"], ["Mod+F3", "nameManager"], ["Ctrl+F3", "nameManager"], ["Mod+-", "deleteCells"], ["Ctrl+-", "deleteCells"], ["Mod+G", "goTo"], ["Ctrl+G", "goTo"],
  ["Mod+Alt+V", "pasteSpecial"], ["Ctrl+Alt+V", "pasteSpecial"], ["Mod+Shift+G", "statistics"], ["Ctrl+Shift+G", "statistics"], ["Alt+F8", "macros"],
] as const).map(([keys, name]) => ({
  keys, waits: true, when: (here) => !here.boxed || name === "pasteName",
  do: async (doing) => (name !== "pasteName" && (await doing.keysTo?.()) === "writing" ? undefined : insteadOf[name](doing)),
}));

type Control = { request: (name: string, params?: object) => Promise<unknown>; uiInspect?: () => Promise<unknown>; shows?: unknown };
/** Shuts each such window the engine of `control` opens by itself, and has `act` do what stands in for it. */
export function useEngineWindows(control: Control | null, act: (what: Do) => unknown, tell: (words: MessageKey) => void): void {
  useEffect(() => {
    if (!control) return;
    // The one being shut: it may be told of again before it has gone.
    let shutting = false;
    return whenShown(control, (seen: Inspected) => {
      const name = named(seen);
      if (!name || shutting) return;
      shutting = true;
      void control.request("ui.dialog", { name: null }).then(() => act(insteadOf[name])).catch((error: unknown) => tell(whyNot(error))).finally(() => (shutting = false));
    });
  }, [control, act, tell]);
}
