// The menu of the right button in each editor: its lines for where it was pressed (place.ts), by the engines'
// commands. Left out are the lines for what Leafen hasn't: an assistant, a dictionary, a notes app, smart
// chips and prebuilt tables, and a link to a cell or a heading.
import { copyText } from "@leafen/shared-web/copyText";
import { t, type MessageKey } from "../../i18n";
import { followOut, leadsOut } from "../../mayDraw";
import { editLines } from "../common";
import { contentsLines } from "../contents/lines";
import type { SheetObject } from "../sheetObjects";
import { dropdown, newName, validationLine } from "../engineWindows";
import { putIn } from "../insertLines";
import { goToPlace } from "../links/word";
import { filterLine } from "../sheetPlaces";
import * as sheets from "../sheets";
import * as slides from "../slides";
import { runs, under, type Do, type Line } from "../types";
import { comment as wordComment } from "../word";
import { outlineChanged } from "../useEditorOutline";
import { slideMoves } from "../slidesMore";
import { altTextLine, borderLines, captionLine, imageLines, pinLine as pin, propertiesLine as properties, sortDown, sortUp, splitLine as split } from "../wordObjects";
import { lettersOf, type Linked, type Place } from "./place";

const [, , , paste, pastePlain] = editLines("").slice(2, 7);
/** Cut and Copy, and what each kind deletes with, off where nothing is chosen. */
const takes = (chosen: boolean): [Line, Line] => [
  { label: "menu.cut", do: ({ copied }) => copied(true), keys: "Mod+X", off: () => !chosen },
  { label: "menu.copy", do: ({ copied }) => copied(false), keys: "Mod+C", off: () => !chosen },
];
const deletes = (command: string, chosen = true): Line => runs("menu.delete", command, undefined, { off: () => !chosen });
/** A line that says how many, or which, it acts on. */
const said = (label: MessageKey, values: Record<string, string | number>, act: Do, more: object = {}): Line => ({ label, textAt: () => t(label, values), do: act, ...more });
/** "Insert 1 row above" or "Insert 5 rows above". */
const counted = (one: MessageKey, many: MessageKey, n: number, act: Do): Line => (n > 1 ? said(many, { n, count: n }, act) : { label: one, do: act });
/** Lines with a rule between their groups, and none where a group is empty. */
const grouped = (...groups: (Line | false | null)[][]): Line[] =>
  groups.map((group) => group.filter((line): line is Line => Boolean(line))).filter((group) => group.length)
    .flatMap((group, n) => (n ? ["line" as const, ...group] : group));

/** The height or width of the rows or columns chosen, or as their contents need, asked in a window. */
const resize = (label: MessageKey, values: Record<string, string | number>, of: "rows" | "columns", range: string): Line => {
  const [command, fit, param, size] = of === "rows" ? ["home.rowHeight", "home.autofitRowHeight", "height", "20"] : ["home.columnWidth", "home.autofitColumnWidth", "width", "64"];
  return said(label, values, (doing) => doing.ask({
    title: of === "rows" ? "context.resizeRow" : "context.resizeColumn",
    fields: [
      { name: "size", label: of === "rows" ? "context.rowPixels" : "context.columnPixels", kind: "number", value: size, least: 1, most: 2000 },
      { name: "fit", label: "context.fitData", kind: "check", value: "false" },
    ],
    press: "ask.ok",
    then: (asked) => (asked.fit === "true" ? doing.run(fit) : doing.run(command, { [of === "rows" ? "rows" : "cols"]: range, [param]: Number(asked.size) })),
  }));
};
const defineName: Line = { label: "context.defineName", do: newName };
const makeFilter = filterLine;
const dropdownLine: Line = { label: "insert.dropdown", do: dropdown };

function ofCells(place: Extract<Place, { in: "cells" }>): Line[] {
  const { rows, columns, whole, linked } = place;
  const [rowCount, columnCount] = [rows[1] - rows[0] + 1, columns[1] - columns[0] + 1];
  const [rowSpan, columnSpan] = [{ from: String(rows[0]), to: String(rows[1]) }, { from: lettersOf(columns[0]), to: lettersOf(columns[1]) }];
  const [theRows, theColumns] = [`${rows[0]}:${rows[1]}`, `${columnSpan.from}:${columnSpan.to}`];
  /** Acts on the rows, or on the columns, chosen: named where there are more than one. */
  const on = (n: number, one: MessageKey, many: MessageKey, span: { from: string | number; to: string | number }, act: Do) => (n > 1 ? said(many, span, act) : { label: one, do: act });
  const run = (command: string, params?: object): Do => (doing) => doing.run(command, params);
  const clipboard: Line[] = [...takes(true), paste, sheets.pasteSpecial];
  if (whole === "rows" || whole === "sheet") {
    return grouped(clipboard, [
      counted("context.rowAbove", "context.rowsAbove", rowCount, putIn("rows", false, rows)),
      counted("context.rowBelow", "context.rowsBelow", rowCount, putIn("rows", true, rows)),
      on(rowCount, "table.deleteRow", "context.deleteRows", rowSpan, run("home.deleteRows", { rows: theRows })),
      on(rowCount, "context.clearRow", "context.clearRows", rowSpan, run("edit.clearContents")),
      on(rowCount, "context.hideRow", "context.hideRows", rowSpan, run("home.hideRows", { rows: theRows })),
      rowCount > 1 && runs("context.unhideRows", "home.unhideRows", { rows: theRows }),
      resize(rowCount > 1 ? "context.resizeRows" : "context.resizeRow", rowSpan, "rows", theRows),
    ], [makeFilter], [sheets.conditional, validationLine], [under("context.moreRows", grouped(
      [said("context.freezeRows", { n: String(rows[1]) }, run("view.freezePanes", { cell: `A${rows[1] + 1}` }))], [runs("context.groupRows", "data.group", { by: "rows" }), runs("group.undo", "data.ungroup")], [defineName]))]);
  }
  if (whole === "columns") {
    return grouped(clipboard, [
      counted("context.columnLeft", "context.columnsLeft", columnCount, putIn("columns", false, columns)),
      counted("context.columnRight", "context.columnsRight", columnCount, putIn("columns", true, columns)),
      on(columnCount, "table.deleteColumn", "context.deleteColumns", columnSpan, run("home.deleteColumns", { cols: theColumns })),
      on(columnCount, "context.clearColumn", "context.clearColumns", columnSpan, run("edit.clearContents")),
      on(columnCount, "context.hideColumn", "context.hideColumns", columnSpan, run("home.hideColumns", { cols: theColumns })),
      columnCount > 1 && runs("context.unhideColumns", "home.unhideColumns", { cols: theColumns }),
      resize(columnCount > 1 ? "context.resizeColumns" : "context.resizeColumn", columnSpan, "columns", theColumns),
    ], [makeFilter], [runs("context.sortUp", "data.sortAscending"), runs("context.sortDown", "data.sortDescending")],
    [sheets.conditional, validationLine, dropdownLine], [under("context.moreColumns", grouped(
      [said("context.freezeColumns", { n: columnSpan.to }, run("view.freezePanes", { cell: `${lettersOf(columns[1] + 1)}1` }))], [runs("context.groupColumns", "data.group", { by: "cols" }), runs("group.undo", "data.ungroup")], [defineName]))]);
  }
  return grouped(clipboard, [
    counted("context.rowAbove", "context.rowsAbove", rowCount, putIn("rows", false, rows)),
    counted("context.columnLeft", "context.columnsLeft", columnCount, putIn("columns", false, columns)),
    under("context.insertCells", [runs("insert.shiftRight", "home.insertCells", { shift: "right" }), runs("insert.shiftDown", "home.insertCells", { shift: "down" })]),
  ], [
    on(rowCount, "table.deleteRow", "context.deleteRows", rowSpan, run("home.deleteRows")),
    on(columnCount, "table.deleteColumn", "context.deleteColumns", columnSpan, run("home.deleteColumns")),
    under("context.deleteCells", [runs("delete.shiftLeft", "home.deleteCells", { shift: "left" }), runs("delete.shiftUp", "home.deleteCells", { shift: "up" })]),
  ], [runs("context.makeTable", "insert.table"), makeFilter], [
    ...(linked ? linkLines(linked, "edit.clearHyperlinks", (doing) => (leadsOut(linked.address) ? void followOut(linked.address) : doing.run("link.open"))) : [{ label: "tool.insertLink" as const, do: sheets.link, keys: "Mod+K" }]),
    { label: "insert.comment", do: sheets.comment, keys: "Mod+Alt+M" }, { label: "context.note", do: sheets.note, keys: "Shift+F2" }, dropdownLine,
  ], [under("context.moreCells", [sheets.conditional, validationLine, "line", defineName])]);
}

/** A link's own lines, in place of Insert link: changed and taken away on all of its words. */
function linkLines({ address, words }: Linked, remove: string, open: Do): Line[] {
  const on = (act: Do): Do => async (doing) => {
    if (words) await doing.run("select.range", words);
    return act(doing);
  };
  return [
    { label: "context.linkEdit", do: on((doing) => doing.link(leadsOut(address) ? address : "")), keys: "Mod+K" },
    { label: "context.linkOpen", do: open },
    // A place in the document has no address.
    ...(words && address.startsWith("#") ? [] : [{ label: "context.linkCopy" as const, do: () => copyText(address) }]),
    { label: "context.linkRemove", do: on((doing) => doing.run(remove)) },
  ];
}

const wordLinkLines = (link: Linked) => linkLines(link, "insert.removeLink", (doing) =>
  (link.address.startsWith("#") ? goToPlace(doing.run, link.address.slice(1)) : void followOut(link.address)));

function ofTab({ sheet, shown, at }: Extract<Place, { in: "tab" }>): Line[] {
  const alone = () => shown.length < 2;
  const place = shown.indexOf(sheet);
  return [
    runs("menu.delete", "home.deleteSheet", { sheet }, { off: alone }),
    runs("context.tabCopy", "sheet.move", { sheet, to: sheet + 1, copy: true }),
    { label: "menu.rename", do: (doing) => doing.sheetName?.(at) },
    { label: "context.tabColour", sub: [{ label: "context.tabColour", colour: { none: "colour.reset", pick: (colour) => (doing) => doing.run("sheet.tabColor", { sheet, color: colour ? `#${colour}` : "none" }) } }] },
    runs("context.tabHide", "sheet.hide", { sheet }, { off: alone }),
    "line",
    runs("context.tabRight", "sheet.move", { sheet, to: shown[place + 1] }, { off: () => place >= shown.length - 1 }),
    runs("context.tabLeft", "sheet.move", { sheet, to: shown[place - 1] }, { off: () => place < 1 }),
  ];
}

const sheetObject = (object: SheetObject) => grouped(
  [...takes(true), paste, runs("menu.delete", "object.delete", object)], [object.kind === "chart" && { label: "chart.edit", do: (doing) => doing.chips?.panel("chart") }],
  [runs("arrange.forward", "arrange.bringForward", object), runs("arrange.backward", "arrange.sendBackward", object)]);

const suggest = runs("context.suggest", "review.trackChanges", { value: true });
const similar = runs("context.similar", "select.similar");
const clear = runs("format.clear", "format.clear", undefined, { keys: "Mod+\\" });
const wordComments: Line = { label: "insert.comment", do: wordComment, keys: "Mod+Alt+M" };
const insertLink: Line = { label: "tool.insertLink", do: (doing) => doing.link(), keys: "Mod+K" };

/** Puts a heading taken out of the document's outline back in it: its style's level is its own again. */
const addToOutline: Line = { label: "outline.add", do: async (doing) => (await doing.run("para.outlineLevel", { level: null }), outlineChanged()) };

function ofWords({ chosen, link, suggestions, spelled, table, unlisted, contents }: Extract<Place, { in: "words" }>): Line[] {
  const clipboard = [...takes(chosen), paste, pastePlain, deletes("text.delete", chosen)];
  // A word spelled wrong offers what it may be, first.
  const spelling: Line[] = suggestions.length && spelled ? [
    ...suggestions.map((text): Line => ({ label: "menu.item", text, do: ({ run }) => spelled.to(run, "review.applySuggestion", { text }) })),
    { label: "context.dictionary", do: ({ run }) => spelled.to(run, "review.addToDictionary") },
    { label: "context.ignore", do: ({ run }) => spelled.to(run, "review.ignoreAll") },
  ] : [];
  if (table) {
    const { rows, columns } = table;
    const cells = rows > 1 || columns > 1;
    return grouped(spelling, clipboard, [
      counted("context.rowAbove", "context.rowsAbove", rows, (doing) => doing.run("table.insertRowAbove")),
      counted("context.rowBelow", "context.rowsBelow", rows, (doing) => doing.run("table.insertRowBelow")),
      counted("context.columnLeft", "context.columnsLeft", columns, (doing) => doing.run("table.insertColumnLeft")),
      counted("context.columnRight", "context.columnsRight", columns, (doing) => doing.run("table.insertColumnRight")),
    ], [
      counted("table.deleteRow", "context.removeRows", rows, (doing) => doing.run("table.deleteRow")),
      counted("table.deleteColumn", "context.removeColumns", columns, (doing) => doing.run("table.deleteColumn")),
      runs("table.delete", "table.deleteTable"),
    ], [pin, cells ? runs("table.merge", "table.merge") : split, under("context.sortTable", [sortUp, sortDown]),
      runs("table.evenRows", "table.distributeRows"), runs("table.evenColumns", "table.distributeColumns"), properties],
    [!chosen && (link ? null : insertLink)], link ? wordLinkLines(link) : [],
    [under("context.more", [wordComments, suggest, similar, clear])]);
  }
  return grouped(spelling, clipboard, contents ? contentsLines : [], [wordComments, suggest],
    link ? wordLinkLines(link) : [insertLink],
    [unlisted && addToOutline], [under("format.options", [similar]), clear]);
}

/** A picture's, a chart's or a shape's in a document: the lines the engine does for its kind. */
const wordObject = ({ kind, link }: Extract<Place, { in: "object" }>) => grouped([...takes(true), paste, pastePlain, deletes("text.delete")], [wordComments],
  kind === "picture" ? imageLines : [altTextLine, kind === "shape" && under("format.borders", borderLines)],
  link ? wordLinkLines(link) : [insertLink], [captionLine]);

const slideComment: Line = { label: "insert.comment", do: slides.comment, keys: "Mod+Alt+M" };
const lineOf = (lines: Line[], label: MessageKey, more: object = {}): Line => ({ ...(lines.find((one) => one !== "line" && one.label === label) as object), ...more }) as Line;
const ofSlide: Line[] = [runs("slides.background", "view.pane", { pane: "background" }), under("slides.layout", slides.layouts), slides.themeLine];
const moves = (slideMoves as { sub: Line[] }).sub;
const altText = lineOf(slides.imageLines, "image.altText", { keys: "Mod+Alt+Y" });
const slideLink: Line = { label: "insert.link", do: (doing) => doing.link(), keys: "Mod+K" };
const aligned = (label: MessageKey, edges: [MessageKey, string][]): Line => under(label, edges.map(([name, edge]) => runs(name, "arrange.align", { edge, to: "selection" })));
const alignments = [
  aligned("context.alignAcross", [["format.left", "left"], ["format.center", "center"], ["format.right", "right"]]),
  aligned("context.alignDown", [["format.top", "top"], ["format.middle", "middle"], ["format.bottom", "bottom"]]),
];
/** A picture's own, after what every object has. */
const ofPicture: Line[] = [...["image.crop", "image.replace", "image.reset"].map((label) => lineOf(slides.imageLines, label as MessageKey)), runs("image.removeBackground", "picture.removeBackground")];
const inTable = (...labels: MessageKey[]) => labels.map((label) => lineOf(slides.tableLines, label));
/** The table the caret is in, taken off the slide. */
const deleteTable: Line = { label: "table.delete", do: async (doing) => {
  const { selection } = ((await doing.run("document.inspect")) ?? {}) as { selection?: { shapes?: number[] } };
  await doing.run("text.exit");
  return selection?.shapes?.length ? doing.run("edit.delete", { ids: selection.shapes }) : undefined;
} };

function ofStrip({ slide, hidden }: Extract<Place, { in: "strip" }>): Line[] {
  return grouped([...takes(true), paste, pastePlain, deletes("slide.delete")], [
    runs("slides.new", "slide.new", undefined, { keys: "Ctrl+M" }), runs("slides.duplicate", "slide.duplicate"),
    runs(hidden ? "context.unskip" : "slides.skip", "slide.hide", { index: slide, hidden: !hidden }),
  ], ofSlide, [slides.transitionLine], [lineOf(moves, "slides.moveStart", { keys: "Mod+Shift+Up" }), lineOf(moves, "slides.moveEnd", { keys: "Mod+Shift+Down" })], [slideComment]);
}

function ofShape({ writing, chosen, several, group, what, link }: Extract<Place, { in: "shape" }>): Line[] {
  const look: Line[] = [under("arrange.order", slides.orders), under("format.rotate", slides.turns), under("arrange.centre", slides.centres)];
  const held = !writing || chosen;
  const clipboard = [...takes(held), paste, pastePlain, deletes("edit.delete", held)];
  const options = [runs("format.options", "view.pane", { pane: "format" })];
  if (what === "table" && writing) {
    return grouped(clipboard, inTable("table.rowAbove", "table.rowBelow", "table.columnLeft", "table.columnRight"),
      [...inTable("table.deleteRow", "table.deleteColumn"), deleteTable], inTable("table.evenRows", "table.evenColumns"), options);
  }
  // A picture or a chart has no words of its own to write or to link.
  const worded = !several && what !== "picture" && what !== "chart";
  return grouped(clipboard, [worded && !writing && runs("context.textEdit", "text.edit"), !several && altText], chosen ? [] : look, several ? alignments : [],
    [several && runs("arrange.group", "arrange.group", undefined, { keys: "Mod+Alt+G" }), group && runs("arrange.ungroup", "arrange.ungroup")], [slideComment],
    worded ? [slideLink, link !== null && { label: "context.linkOpen", do: () => void followOut(link) }, link !== null && { label: "context.linkCopy", do: () => copyText(link) }] : [],
    chosen ? [] : [slides.animateLine], options, what === "picture" ? ofPicture : []);
}

/** The menu's lines for where the button was pressed. */
export function linesAt(place: Place): Line[] {
  switch (place.in) {
    case "cells": return ofCells(place);
    case "tab": return ofTab(place);
    case "words": return ofWords(place);
    case "object": return wordObject(place);
    case "onSheet": return sheetObject(place.object);
    case "strip": return ofStrip(place);
    case "shape": return ofShape(place);
    case "onSlide": return [...takes(false), paste, pastePlain, deletes("edit.delete", false)];
    case "slide": return grouped([...takes(false), paste, pastePlain, deletes("edit.delete", false)], ofSlide, [slides.transitionLine], [slideComment], [under("view.guidesMenu", slides.guides)]);
  }
}
