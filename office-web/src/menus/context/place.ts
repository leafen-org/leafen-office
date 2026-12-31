// Where in an engine's document the right button was pressed, and what is chosen there for the menu to act
// on: pressed in what is chosen, that stays; elsewhere the caret, the cell, the row or column, the shape
// or the slide under the pointer is chosen first. Each engine draws a menu of its own on a right press;
// none shows here (ContextMenu.tsx keeps the press from the word processor and the presentations, and the
// spreadsheet's closes before it has come up).
import type { Kind, Pastes } from "../../engine";
import { cellsBetween, type Chosen } from "../../chosenCells";
import { contentsHere } from "../contents/contents";
import { chooseObjectAt, listed, objectChosenIn, type Listed, type SheetObject } from "../sheetObjects";
import { spelledWord, type SpelledWord } from "../spelledWord";
import type { Issue } from "../spelling";
import { linkAt, objectChosen, type Paragraph, type WordObject } from "../wordObjectChosen";
import { pressHeld, sooner } from "./pressHeld";

export type Control = {
  execute: (command: string, params?: object) => Promise<unknown>;
  uiInspect: () => Promise<unknown>;
  request: (method: string, params?: object) => Promise<unknown>;
  /** What is given to the engine in its order (engine.ts Pastes). */
  pastes?: Pick<Pastes, "settled" | "tell" | "wait">;
};
/** A press on an engine's canvas, in the page's points. */
export type Press = { canvas: HTMLCanvasElement; x: number; y: number; pointer: number };

/** A link in a document: where it leads, and the words it is on. */
export type Linked = { address: string; words?: { anchor: object; focus: object } };
export type Place =
  /** The cells chosen, by number from 1; `whole` where rows or columns are chosen from end to end. */
  | { in: "cells"; rows: [number, number]; columns: [number, number]; whole: "rows" | "columns" | "sheet" | null; linked: Linked | null }
  | { in: "tab"; sheet: number; name: string; shown: number[]; at: Press }
  /** `spelled` is the word the suggestions are of. */
  | { in: "words"; chosen: boolean; link: Linked | null; suggestions: string[]; spelled: SpelledWord | null; table: { rows: number; columns: number } | null; unlisted: boolean;
    /** The caret is in the document's table of contents. */
    contents: boolean }
  /** A picture, a chart or a shape in a document, and the link it is in. */
  | { in: "object"; kind: WordObject["kind"]; link: Linked | null }
  /** A chart, a picture or a shape on a sheet. */
  | { in: "onSheet"; object: SheetObject }
  | { in: "slide"; slide: number; hidden: boolean }
  /** Pressed on a slide, and not known yet what is there. */
  | { in: "onSlide" }
  | { in: "strip"; slide: number; hidden: boolean }
  /** `what` the one object chosen is, where it is no shape, and the address a text's caret is in. */
  | { in: "shape"; writing: boolean; chosen: boolean; several: boolean; group: boolean; what: What; link: string | null };

const frames = async (n: number) => {
  for (let left = n; left > 0; left--) await new Promise((next) => requestAnimationFrame(next));
};

/** Presses a key for the person on what an engine reads keys from: its own hidden field, else its canvas; before what waits for it. */
function keyFor({ pastes }: Control, canvas: HTMLCanvasElement, key: KeyboardEventInit) {
  const reads = canvas.parentElement?.querySelector<HTMLInputElement>(":scope > input") ?? canvas;
  for (const type of ["keydown", "keyup"]) {
    const event = new KeyboardEvent(type, { ...key, bubbles: true, cancelable: true });
    if (pastes) pastes.tell(reads, event);
    else reads.dispatchEvent(event);
  }
}

/** The longest the end of a press is waited for, to come to the engine (ms). */
const givenIn = 10_000;
/**
 * The left button pressed and let go for the person. Not a click unless asked for: moved a little and back
 * first, so it opens no link and ticks no box, and what is under it is only chosen.
 */
async function pressLeft({ canvas, x, y, pointer }: Press, click = false) {
  const send = (type: string, at: number, button: number, buttons: number) =>
    canvas.dispatchEvent(new PointerEvent(type, { pointerId: pointer, pointerType: "mouse", isPrimary: true, clientX: at, clientY: y, button, buttons, bubbles: true, cancelable: true }));
  // The person's own pointer, elsewhere by now or moving, would make a drag of it.
  const theirs = (event: PointerEvent) => event.isTrusted && event.stopImmediatePropagation();
  window.addEventListener("pointermove", theirs, true);
  try {
    send("pointermove", x, -1, 0);
    send("pointerdown", x, 0, 1);
    await frames(1);
    if (!click) {
      for (const at of [x + 9, x]) {
        send("pointermove", at, -1, 1);
        await frames(1);
      }
    }
    // Its end the engine's package may keep from the engine till that has answered what is asked of a press: what is chosen is of the place before till then.
    const given = new Promise((done) => (canvas.addEventListener("pointerup", done, { once: true }), window.setTimeout(done, givenIn)));
    send("pointerup", x, 0, 0);
    await given;
    await frames(1);
  } finally {
    window.removeEventListener("pointermove", theirs, true);
  }
}

type Rect = [left: number, top: number, width: number, height: number];
const holds = ([left, top, width, height]: Rect, x: number, y: number) => x >= left && x <= left + width && y >= top && y <= top + height;
/** The press in the engine's own points. */
function inEngine({ canvas, x, y }: Press, window: [number, number]) {
  const { left, top, width } = canvas.getBoundingClientRect();
  const scale = width / window[0];
  return { x: (x - left) / scale, y: (y - top) / scale };
}

const numberOf = (letters: string) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
export function lettersOf(column: number): string {
  let letters = "";
  for (let n = column; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

/** A workbook's "B3:C7", "2:6" or "B:C", its first range. */
function cellsOf(selection: string): Pick<Extract<Place, { in: "cells" }>, "rows" | "columns" | "whole"> {
  const [from, to = from] = (selection.split(",")[0] ?? "").replace(/\$|^.*!/gu, "").split(":");
  const part = (ref: string) => /^([A-Z]*)(\d*)$/u.exec(ref) ?? ["", "", ""];
  const [, c0, r0] = part(from);
  const [, c1, r1] = part(to);
  const rows: [number, number] = [Number(r0) || 1, Number(r1) || 1048576];
  const columns: [number, number] = [c0 ? numberOf(c0) : 1, c1 ? numberOf(c1) : 16384];
  const everyRow = !r0 || (rows[0] === 1 && rows[1] === 1048576);
  const everyColumn = !c0 || (columns[0] === 1 && columns[1] === 16384);
  return { rows, columns, whole: everyRow && everyColumn ? "sheet" : everyRow ? "columns" : everyColumn ? "rows" : null };
}

type SheetSeen = { window: [number, number]; grid: Rect | null; editor: unknown; dialog: unknown; selectedObject: SheetObject | null };
type Sheets = { selection: string; activeSheet: number; sheets: { name: string; visibility?: string }[] };
/** Where the tabs start, how wide each is at least, and how high their row is: the spreadsheet's own measures. */
const tabs = { from: 88, least: 72, around: 32, high: 32 };

/** Whether the press is on one of the sheets' tabs, rather than on what is beside them. */
function onTabs(x: number, sheets: Sheets["sheets"]): boolean {
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen) return false;
  pen.font = "bold 13px system-ui, sans-serif";
  const wide = sheets.filter((sheet) => sheet.visibility !== "Hidden").reduce((sum, { name }) => sum + Math.max(tabs.least, pen.measureText(name).width + tabs.around), 0);
  return x >= tabs.from && x <= tabs.from + wide;
}

/** In a workbook the engine took the press itself: it chose what is under it, and its own menu is put away. */
async function inSheets(control: Control, press: Press): Promise<Place | null> {
  // One made with Control held is handed on, and waits there where something is being written (the package's pressed-while-writing.js).
  await control.pastes?.settled();
  const putAway = async () => {
    const seen = (await control.uiInspect()) as SheetSeen;
    // A cell typed in by now keeps what is typed: Escape would take it back.
    if (seen.editor || seen.dialog || !seen.grid) return null;
    keyFor(control, press.canvas, { key: "Escape", code: "Escape", keyCode: 27 });
    await frames(1);
    return { ...seen, grid: seen.grid };
  };
  // So does one typed in till that is done, the menu shut again at once: it waits.
  const putting = putAway(), seen = await (control.pastes?.wait(putting) ?? putting);
  if (!seen) return null;
  const { x, y } = inEngine(press, seen.window);
  const [{ selection, activeSheet, sheets }, { hyperlink }, objects] = (await Promise.all([control.execute("document.inspect"), control.execute("cell.get"), listed(control)])) as
    [Sheets, { hyperlink?: { target?: string } | string | null }, Listed[]];
  const foot = seen.grid[1] + seen.grid[3];
  if (y > foot) {
    if (y > foot + tabs.high || !onTabs(x, sheets)) return null;
    return { in: "tab", sheet: activeSheet, name: sheets[activeSheet]?.name ?? "", at: press, shown: sheets.flatMap((sheet, n) => (sheet.visibility === "Hidden" ? [] : [n])) };
  }
  // The engine chooses a cell under a right press, and of an object only one chosen already: any other is chosen here.
  const object = await chooseObjectAt(control, x, y, seen.selectedObject, objects);
  if (object) return { in: "onSheet", object };
  const address = typeof hyperlink === "string" ? hyperlink : hyperlink?.target;
  return { in: "cells", ...cellsOf(selection), linked: address ? { address } : null };
}

/** What is most likely there in a workbook, by what its engine told last: a cell, or the sheet's tab. What was being written then is entered by now, or the press didn't come here. */
export function likelyInSheets(press: Press, { window, document }: { window?: unknown; document?: unknown }): Place | null {
  const { window: whole, grid, dialog } = window as SheetSeen, { sheets, activeSheet } = (document ?? {}) as Partial<Sheets>;
  if (dialog || !grid) return null;
  const { x, y } = inEngine(press, whole), foot = grid[1] + grid[3];
  if (y > foot) return sheets && y <= foot + tabs.high && onTabs(x, sheets) ? { in: "tab", sheet: activeSheet ?? 0, name: "", at: press, shown: [] } : null;
  const [row, column] = [x < grid[0], y < grid[1]];
  return { in: "cells", rows: [1, column ? 1048576 : 1], columns: [1, row ? 16384 : 1], whole: row && column ? "sheet" : row ? "rows" : column ? "columns" : null, linked: null };
}

type WordsSeen = { window: [number, number]; canvasRect: Rect | null; pages: Rect[]; pageIndexes: number[]; dialogRect?: unknown };
/** What is most likely there in a document: its words, nothing chosen in them, where a page was last told to be. */
export function likelyInWords(press: Press, { window }: { window?: unknown }): Place | null {
  const { window: whole, canvasRect, pages, dialogRect } = window as WordsSeen, { x, y } = inEngine(press, whole);
  if (dialogRect || (canvasRect && !holds(canvasRect, x, y)) || !pages?.some((page) => holds(page, x, y))) return null;
  return { in: "words", chosen: false, link: null, suggestions: [], spelled: null, table: null, unlisted: false, contents: false };
}

async function inWords(control: Control, press: Press): Promise<Place | "engine" | null> {
  const [seen, was] = (await Promise.all([control.uiInspect(), control.execute("document.selection")])) as [WordsSeen, Chosen];
  const { x, y } = inEngine(press, seen.window);
  const on = seen.pages.findIndex((page) => holds(page, x, y));
  if (seen.canvasRect && !holds(seen.canvasRect, x, y)) return "engine";
  if (on < 0) return null;
  let kept = false;
  if (sooner(was.anchor, was.focus)) {
    const { pages } = (await control.execute("document.layout")) as { pages: { w: number }[] };
    // The page's number, and the press on it in its points.
    const page = seen.pageIndexes[on];
    const [left, top, width] = seen.pages[on];
    const points = (pages[page]?.w ?? 0) / width;
    kept = await pressHeld(control, was, { page, x: (x - left) * points, y: (y - top) * points });
  }
  if (!kept) await pressLeft(press);
  return wordsNow(control);
}

type Styles = { id: string; name?: string; basedOn?: string | null }[];
/** Whether a paragraph is a heading, or the Title, by its style and is kept out of the outline by a level of its own. */
async function leftOut(control: Control, props: { style?: string; outlineLevel?: number } | undefined): Promise<boolean> {
  if (props?.outlineLevel !== 9 || !props.style) return false;
  const listed = (await control.execute("styles.list").catch(() => [])) as Styles | { styles?: Styles };
  const styles = new Map((Array.isArray(listed) ? listed : listed.styles ?? []).map((style) => [style.id, style]));
  const seen = new Set<string>();
  for (let id: string | null | undefined = props.style; id && !seen.has(id); id = styles.get(id)?.basedOn) {
    if (/^(?:heading [1-9]|title)$/iu.test(styles.get(id)?.name ?? "")) return true;
    seen.add(id);
  }
  return false;
}

/**
 * What a word spelled wrong may be. The engine takes a Korean, Japanese or Chinese ending for a part of the English word
 * before it, and offers the English alone in the place of both: the ending stays after it.
 */
export function offered({ suggestions = [], text = "" }: { suggestions?: string[]; text?: string }): string[] {
  const ending = /\p{Script=Latin}(\p{Script=Hangul}+|[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー]+)$/u.exec(text)?.[1] ?? "";
  return suggestions.slice(0, 5).map((word) => `${word}${ending}`);
}

/** What is chosen in a document now. */
export async function wordsNow(control: Control): Promise<Place> {
  // Asked together: each asked after another is one more picture waited for.
  const [now, found, inContents] = (await Promise.all([control.execute("document.selection"), control.execute("review.suggestions").catch(() => null), contentsHere(control).catch(() => null)])) as
    [Chosen, Issue | null, unknown];
  const object = await objectChosen(control, now);
  if (object) return { in: "object", kind: object.kind, link: object.link };
  const { path, story } = now.focus;
  const { paragraph } = ((await control.execute("document.paragraph", { path, story }).catch(() => null)) ?? {}) as { paragraph?: Paragraph };
  const cells = cellsBetween(now);
  return {
    in: "words", chosen: sooner(now.anchor, now.focus) !== 0, suggestions: offered(found ?? {}),
    spelled: found?.start ? await spelledWord((command, params) => control.execute(command, params), found, now) : null,
    link: linkAt(paragraph, now.focus, true),
    table: cells && { rows: cells.rows[1] - cells.rows[0] + 1, columns: cells.columns[1] - cells.columns[0] + 1 },
    unlisted: !cells && path.length === 1 && (await leftOut(control, paragraph?.props)),
    contents: !cells && inContents !== null,
  };
}

type Deck = { selection: { shapes: number[]; text: { notes?: boolean; anchor?: unknown; caret?: unknown } | null; slide: number; slides: number[] }; slides: { id: number; hidden: boolean }[] };

let turns = 0;
/**
 * Where a slide in the list is pressed for the right button's press on it: in the same slide, to one side and then
 * another of where that was. Pressed there, right after the person's own press or one before it, it is the engine's
 * double press, which starts the slideshow.
 */
function besideLast(x: number, end: number): number {
  const spots = [40, -40, 80, -80].map((by) => x + by).filter((at) => at >= 30 && at <= end - 20);
  return spots[turns++ % spots.length] ?? x;
}

type SlideSeen = { window: [number, number]; canvasRect: Rect | null; slideRect: Rect | null; canvasScale: number; showing?: unknown; dialog?: unknown };
/** What is there in a presentation: a slide of the list, or the one shown, of which it isn't known what was pressed. */
export function likelyInSlides(press: Press, { window }: { window?: unknown }): Place | null {
  const { window: whole, canvasRect, slideRect, showing, dialog } = window as SlideSeen, { x, y } = inEngine(press, whole);
  if (showing || dialog || !canvasRect || !slideRect) return null;
  return x < canvasRect[0] ? { in: "strip", slide: 0, hidden: false } : holds(canvasRect, x, y) ? { in: "onSlide" } : null;
}

async function inSlides(control: Control, press: Press): Promise<Place | "engine" | null> {
  const seen = (await control.uiInspect()) as SlideSeen;
  // A show that has only just begun is known to the engine alone.
  if (seen.showing) return null;
  const { x, y } = inEngine(press, seen.window);
  const { canvasRect, slideRect } = seen;
  if (!canvasRect || !slideRect) return null;
  if (x < canvasRect[0]) {
    // The slides down the side: the one pressed is chosen, and the others chosen with it stay.
    const { selection: was } = (await control.execute("document.inspect")) as Deck;
    const { left, width } = press.canvas.getBoundingClientRect();
    await pressLeft({ ...press, x: left + (besideLast(x, canvasRect[0]) * width) / seen.window[0] }, true);
    // It answers before it takes the press in a drawing: asked in the next, it tells the slide pressed, and not the one before.
    await frames(1);
    const { selection, slides } = (await control.execute("document.inspect")) as Deck;
    if (was.slides.length > 1 && was.slides.includes(slides[selection.slide]?.id ?? -1)) await control.execute("slide.selectSlides", { ids: was.slides }).catch(() => undefined);
    return { in: "strip", slide: selection.slide, hidden: Boolean(slides[selection.slide]?.hidden) };
  }
  if (!holds(canvasRect, x, y)) return "engine";
  const on = { x: (x - slideRect[0]) / seen.canvasScale, y: (y - slideRect[1]) / seen.canvasScale };
  const { result } = ((await control.request("ui.pointer", { events: [{ kind: "contextclick", ...on }] })) ?? {}) as { result?: { hit?: { kind?: string } } };
  // A shape's points being edited: the menu of a point is the engine's own.
  if (/vertex|segment/iu.test(result?.hit?.kind ?? "")) return "engine";
  return slideNow(control);
}

/** What is chosen on a slide now. */
export async function slideNow(control: Control): Promise<Place> {
  const { selection, slides } = (await control.execute("document.inspect")) as Deck;
  if (!selection.shapes.length && !selection.text) return { in: "slide", slide: selection.slide, hidden: Boolean(slides[selection.slide]?.hidden) };
  const { text, shapes } = selection;
  const chosen = Boolean(text && JSON.stringify(text.anchor) !== JSON.stringify(text.caret));
  // Whether one is a group is the object's to say: the engine has Ungroup for whatever is chosen.
  const all = await Promise.all(shapes.map((id) => shapeNow(control, id, text)));
  const { what, link } = all.length === 1 ? all[0] : { what: null, link: null };
  return { in: "shape", writing: Boolean(text), chosen, several: shapes.length > 1, group: !text && all.some((one) => one.what === "group"), what, link };
}

const whats = ["picture", "table", "chart", "group"] as const;
type What = (typeof whats)[number] | null;
type Shape = { kind?: { type?: string }; text?: { paragraphs?: { runs?: { text?: string; props?: { link?: { action?: { url?: string } } | null } }[] }[] } | null };
/** What an object on a slide is, and the address its text leads to where the caret is. */
async function shapeNow(control: Control, id: number, text: Deck["selection"]["text"]): Promise<{ what: What; link: string | null }> {
  const { shape = {} } = ((await control.execute("shape.inspect", { id }).catch(() => null)) ?? {}) as { shape?: Shape };
  const type = shape.kind?.type;
  const what = whats.find((one) => one === type) ?? null;
  if (!text || what || text.notes || !Array.isArray(text.caret)) return { what, link: null };
  const [paragraph, caret] = text.caret as [number, number];
  let end = 0;
  const run = shape.text?.paragraphs?.[paragraph]?.runs?.find((one) => (end += [...(one.text ?? "")].length) > caret || (end === caret && one.props?.link));
  return { what, link: run?.props?.link?.action?.url ?? null };
}

/**
 * Chooses what is under the press, and tells what is chosen then; null where there is no menu, or the engine is
 * asking something; "engine" where the menu is the engine's own: beside the document, in its panes.
 */
export const placeAt: Record<Kind, (control: Control, press: Press) => Promise<Place | "engine" | null>> = { docx: inWords, xlsx: inSheets, pptx: inSlides };

/** What is chosen now, for the menu opened by its keys. */
export async function placeNow(kind: Kind, control: Control): Promise<Place | null> {
  if (kind === "docx") return wordsNow(control);
  if (kind === "pptx") return slideNow(control);
  const object = await objectChosenIn(control);
  if (object) return { in: "onSheet", object };
  const { selection } = (await control.execute("document.inspect")) as Sheets;
  return { in: "cells", ...cellsOf(selection), linked: null };
}
