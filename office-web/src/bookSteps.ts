// What was done in a workbook that is neither a cell entered nor a look given to cells — rows put in, cells cleared,
// borders, a merge, a sort, a paste —, kept on this device till the drive has it as the engine's own commands
// (enteredCells.ts). A large workbook is written out in a second or more, in which its page hears nothing: Safari's engine
// closes a tab whose page took longer than a moment to say whether it may, and Firefox one that took a second, asking no
// one, and what was done was in the engine alone. So each is put down as it is done: the commands, and the sheet shown and
// the cells chosen as they were sent. Done again in their order, on what they were done on, they come to the same; what
// was entered between two of them stands between them (`Round`). Only commands that go by that alone are put down so: what
// names a chart by the number it has in this opening, or brings a password, is in a save. A chart made longer with the
// list it is of is known by the cells it was drawn from instead.
import { savesIn } from "@leafen/shared-web/keptAside";
import type { Look } from "./cellLooks";
import type { Cell } from "./enteredCell";
import type { EngineControl } from "./engine";
import { together, type Call } from "./engineCalls";
import type { ChartTold } from "./menus/sheetCharts";
import { regionShown } from "./menus/wordsRead";

/** Commands sent at one moment, in their order, and the sheet shown and the cells chosen as they were. */
export type Step = { sheet: string; range: string; active?: string; calls: Call[] };
/** `save`: the first of its page's saves that may have it in it (saveNames.ts). `over`: the version of the file it was done on. */
export type Stamped = Step & { save: string; over: string };
/** What was done to a workbook in its order: cells entered and looks given, and then, but in the last, a step done to all that. */
export type Round = { cells: Cell[]; looks?: Look[]; step?: Stamped };

const named = (group: string, names: string) => names.split(" ").map((name) => `${group}.${name}`);
/** Commands that do the same again to the same workbook with the same cells chosen. */
const again = new Set([
  ...named("cell", "set toggleCheckbox"), ...named("range", "setValues fill move"),
  ...named("edit", "clearAll clearFormats clearContents clearComments clearHyperlinks fillDown fillRight fillUp fillLeft autoFill fillSeries flashFill replace"),
  ...named("home", "bold italic underline doubleUnderline strikethrough superscript subscript fontName fontSize increaseFontSize decreaseFontSize fontColor fillColor borders formatCells"),
  ...named("home", "alignLeft alignCenter alignRight justify alignTop alignMiddle alignBottom wrapText shrinkToFit increaseIndent decreaseIndent orientation"),
  ...named("home", "mergeCenter mergeAcross mergeCells unmergeCells numberFormat accounting percent comma increaseDecimal decreaseDecimal cellStyle lockCell"),
  ...named("home", "rowHeight columnWidth autofitRowHeight autofitColumnWidth defaultWidth hideRows hideColumns unhideRows unhideColumns"),
  ...named("home", "insertRows insertColumns deleteRows deleteColumns insertCells deleteCells insertSheet deleteSheet conditionalFormat clearRules manageRules formatAsTable"),
  ...named("sheet", "moveColumns rename move tabColor hide unhide"), ...named("insert", "table link symbol checkbox"),
  ...named("table", "totalRow bandedRows bandedColumns headerRow firstColumn lastColumn style rename convertToRange totalFunction resize"),
  ...named("review", "newNote newComment replyComment resolveComment deleteComment"),
  ...named("data", "sortAscending sortDescending sort filter filterBy clearFilter reapply removeDuplicates textToColumns validation"),
  ...named("data", "group ungroup hideDetail showDetail showLevels outlineSettings subtotal flashFill"),
  ...named("formulas", "autoSum defineName deleteName createFromSelection convertToNumber showFormulas"),
  ...named("view", "freezePanes freezeTopRow freezeFirstColumn unfreezePanes gridlines headings showZeros rightToLeft"),
]);
/** Commands that take what was copied. */
const takes = new Set(["edit.paste", "edit.pasteSpecial", "home.insertCopiedCells"]);
/** Commands that change nothing in the workbook: asked, looked at, chosen, shown, saved. */
const reads = new RegExp(`^(?:${[
  "(?:document|selection|history|engine|app|ui|window|macro|options|file)\\..*", "cell\\.get", "sheet\\.(?:read|spills|activate|next|previous)",
  "edit\\.(?:copy|cut|find|goTo|goToSpecial|selectAll|clearClipboard|beginEdit)", "insert\\.chartRecommendations", "(?:control|pivot)\\.list", "pivot\\.(?:fields|fieldList)",
  "formulas\\.(?:functions|insertFunction|nameManager|evaluate|evaluateFormula|errorChecking|removeArrows|(?:trace|select)\\w+)", "data\\.(?:validate|validationList|circleInvalid)",
  "review\\.(?:workbookStatistics|checkAccessibility|previousComment|nextComment|showComments|showAllNotes|showNote)", "view\\.(?:zoom\\w*|formulaBar|statusBar|interfaceScale)",
].join("|")})$`, "u");

export const isRead = (command: string): boolean => reads.test(command);
/** Whether it may have other cells chosen, or another sheet shown. */
export const chooses = (command: string): boolean => /^(?:selection\.(?!stats$)|sheet\.(?:activate|next|previous)$|edit\.(?:goTo|goToSpecial|selectAll|find)$|formulas\.select)/u.test(command);
/** What goes with those after it: another sheet shown, other cells chosen. */
export const isPlace = (command: string): boolean => /^(?:sheet\.activate|selection\.set)$/u.test(command);
export const isCopy = (command: string): boolean => command === "edit.copy" || command === "edit.cut";
export const takesCopied = (command: string): boolean => takes.has(command);

/** A chart is drawn from other cells, `was` those it was drawn from before, a series each (menus/listReach.ts). */
type Drawn = { chart: number; range: string; was: string[] };
const drawnAgain = ([command, given]: Call): boolean => command === "chart.setValuesRange" && Array.isArray((given as Partial<Drawn> | undefined)?.was);
/**
 * Commands with each chart they know by its cells by the number it has now: every opening numbers them anew. One that
 * isn't there keeps a number that none has, which the engine refuses.
 */
export function chartsNow(calls: Call[], sheet: string, sheets: { name: string; charts?: ChartTold[] }[]): Call[] {
  // The engine writes a sheet's name with its quotes or without, as the file or a command had it.
  const cells = (values: string[]) => values.join().replaceAll("'", "");
  const found = new Set<ChartTold>();
  let shown = sheet;
  return calls.map((call): Call => {
    const [command, given] = call;
    if (command === "sheet.activate") {
      const { sheet: to } = given as { sheet: number | string };
      shown = typeof to === "number" ? sheets[to]?.name ?? "" : to;
    }
    if (!drawnAgain(call)) return call;
    const { was, range } = given as Drawn;
    const chart = sheets.find(({ name }) => name === shown)?.charts?.find((one) => !found.has(one) && cells(one.parts?.series.map(({ values }) => values) ?? []) === cells(was));
    if (chart) found.add(chart);
    return [command, { chart: chart?.id ?? 0, range }];
  });
}

/** The most of it (letters, as it is kept): past that it is in a save alone. */
const most = 200_000;
/** Whether commands do the same again. */
export const doesAgain = (calls: Call[]): boolean => calls.length > 0
  && calls.every((call) => again.has(call[0]) || isPlace(call[0]) || takes.has(call[0]) || isCopy(call[0]) || call[0] === "edit.clearClipboard" || drawnAgain(call))
  && JSON.stringify(calls).length <= most;

/** What a key has the engine do by itself to the cells chosen, by what its undo list calls it; none it calls something else by too. */
const byKeys = new Set([...named("edit", "clearContents fillDown fillRight"), ...named("home", "increaseFontSize decreaseFontSize increaseDecimal decreaseDecimal increaseIndent decreaseIndent")]);
export function keysBy(commands: { id?: string; label?: string }[]): Map<string, string> {
  const labels = new Map<string, string>(), others = new Set<string>();
  for (const { id = "", label = "" } of commands) byKeys.has(id) && !labels.has(label) ? labels.set(label, id) : others.add(label);
  for (const label of others) labels.delete(label);
  return labels;
}

/** Does a step again, as one thing done; whether the workbook took all of it. Nothing of it is done where its sheet isn't there. */
export async function stepAgain(control: EngineControl, { sheet, range, active, calls }: Step): Promise<boolean> {
  const engine = control.one(), shown = calls.some(([command]) => command === "edit.paste") ? await regionShown(control) : {};
  const took = (command: string, parameters?: object) => engine.execute(command, parameters).then(() => true, () => false);
  if (!(await took("sheet.activate", { sheet })) || !(await took("selection.set", { range, ...(active && { active }) }))) return false;
  const { sheets = [] } = calls.some(drawnAgain) ? (await control.request("document.inspect", {})) as { sheets?: { name: string; charts?: ChartTold[] }[] } : {};
  const went = await together({ execute: took }, chartsNow(calls, sheet, sheets).map(([command, given]): Call => [command, command === "edit.paste" ? { ...shown, ...given } : given]));
  return went.every(Boolean);
}

/**
 * The rounds that a file opened on `version` hasn't, whose content has in it what the saves of pages before this one had
 * (`unheard`); and the version the drive has the others in, "" where there are none. A save may have got there with its page
 * gone before it heard: done again, a row would be put in twice. It throws where the drive can't be asked.
 */
export async function notYetIn(rounds: Round[], { version, unheard = [] }: { version: string; unheard?: string[] },
  savedIn: (save: string) => Promise<string | null>): Promise<{ left: Round[]; there: string }> {
  let from = 0, there = "";
  for (const [at, { step }] of rounds.entries()) {
    if (!step) break;
    const { save, over } = step, here = unheard.some((name) => savesIn({ save: name }, save));
    const landed = here || over === version ? null : await savedIn(save);
    // They are in their order: what comes after one that isn't there isn't either.
    if (!here && landed === null) break;
    [from, there] = [at + 1, landed ?? there];
  }
  return { left: rounds.slice(from), there };
}
/** The rounds that a save hasn't in it: they are in their order, the last with no step after it. */
export const notInSave = (rounds: Round[], went: { save: string; unheard?: readonly string[] }): Round[] =>
  rounds.slice(rounds.findIndex(({ step }) => !step || !savesIn(went, step.save)));
