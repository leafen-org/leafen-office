// Where the person pressed in what a file is read in while its editor comes
// (the light view), taken to the editor once it has the file: the cell, the
// place in a paragraph, the place on a slide. What is typed next goes there,
// as it would have had the editor been there when it was pressed. Written
// where nobody pressed — in a workbook's first cell, over its heading — it
// changed what the person never chose, so a place that can't be found in the
// editor is told so (`false`), and the one who asked keeps the keys from the
// editor until it is pressed again. With nothing pressed the editor is where
// it opens, at its first cell or its document's start, which is right.

import { pressEnter } from "./cell-editing.js";
import { pickedEnds, pickNow, squeezed as words } from "./pickedEnds.js";
import { pressWork } from "./presses.js";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
// U+FFFC stands in the editor's text for a picture, a note's mark, a comment's end, U+000E for a column's break. The
// hyphens a word is kept whole or parted at are no letters of it: one shows only where a line breaks.
const squeezed = (text) => String(text ?? "").replace(/[\s\u000E\uFFFC\u00AD\u2011]+/gu, "");
const bytes = (text) => new TextEncoder().encode(text).length;
export const paragraphsOf = "section.docx article p";
const drawnAlone = ".footnote-mark, .endnote-mark, .ruby-over";
/** What a part of the light view reads in the editor: without the numbers it draws for its notes' marks, and a word's reading over it. */
const reads = (part) => {
  if (!part.querySelector(drawnAlone)) return part.textContent;
  const read = part.cloneNode(true);
  for (const mark of read.querySelectorAll(drawnAlone)) mark.remove();
  return read.textContent;
};

/**
 * Tells `press` each place pressed in the light view of a file of the kind
 * `ext`, whose sheets `tabs` lists, for showPressed: null where what was
 * pressed has none (a page's header, the ground beside a page, a sheet's
 * headings). `down` says whether a press is under way.
 */
export function watchPresses(ext, light, tabs, press) {
  const stop = new AbortController();
  let down = false;
  const on = (target, type, handler) => target.addEventListener(type, (event) => { if (event.isTrusted) handler(event); },
    { capture: true, passive: true, signal: stop.signal });
  // The bars it is scrolled by are none of what it shows.
  const onBar = ({ target, clientX, clientY }) => {
    const box = target.getBoundingClientRect();
    return clientX > box.left + target.clientLeft + target.clientWidth || clientY > box.top + target.clientTop + target.clientHeight;
  };
  // Where the press began: its place, where the editor takes the view's while it lasts and it ends on that.
  let began = null, before = null;
  on(light, "pointerdown", (event) => {
    before = pickNow();
    down = event.button === 0 && !(event.target.matches?.(".light, .grid") && onBar(event));
    began = down ? placeAt[ext](light, tabs, event, true) : null;
  });
  on(window, "pointerup", (event) => {
    if (!down) return;
    down = false;
    press(light.hidden || !light.isConnected ? began : placeAt[ext](light, tabs, event, false, !before.still()));
  });
  on(window, "pointercancel", () => { down = false; });
  on(tabs, "click", (event) => { if (event.target.closest?.('[role="tab"]')) press({ sheet: event.target.closest('[role="tab"]').textContent }); });
  return { down: () => down, stop: () => stop.abort() };
}

/** The place of a press in what is read, as it ends, or as it `begins`, and whether it picked words (`picks`): it may have, where what is picked `changed` by it. */
const placeAt = {
  docx(light, _, { clientX, clientY, target }, begins = false, changed = false) {
    const page = target.closest?.("section.docx");
    if (!page || target.closest("header, footer")) return null;
    // Where the browser put its own as it was pressed, or from where to where words were picked: the page may have moved since.
    const { anchorNode, anchorOffset, focusNode, focusOffset, isCollapsed } = getSelection() ?? {};
    const picked = !begins && (changed || isCollapsed) && light.contains(anchorNode ?? null) && light.contains(focusNode ?? null);
    const ends = !picked ? [caretAt(clientX, clientY)] : [[anchorNode, anchorOffset], ...(isCollapsed ? [] : [[focusNode, focusOffset]])];
    let found = ends.map((end) => end && inParagraph(light, ...end));
    // Beside or under what is written on the page, at the nearest of it, as the editor has it.
    if (found.length === 1 && !found[0]) found = [nearestIn(light, page, clientX, clientY)];
    return found.every(Boolean) ? { light, ends: found, picks: found.length > 1, ...(found.length > 1 ? { words: String(getSelection()) } : {}) } : null;
  },
  xlsx(light, tabs, { target }, begins = false) {
    const sheet = tabs.querySelector('[role="tab"][aria-selected="true"]')?.textContent;
    // The cells the mouse was dragged over are chosen in the view as they are in the editor, wherever it was let go of.
    const range = begins ? null : light.sheetRead?.range?.();
    if (range) return { cell: range.from, range: { r: range.r, c: range.c, to: range.to }, sheet, picks: true };
    const td = target.closest?.(".grid td");
    if (!td) return null;
    const { r, c } = td.dataset;
    if (begins) return { cell: r && c ? { r: Number(r), c: Number(c) } : null, sheet };
    // The view chooses the cell at the click that the press ends in, before any key after it is heard.
    const place = { cell: null, sheet: undefined, picks: true };
    addEventListener("click", ({ target: on }) => {
      if (!on.closest?.(".grid td")) return;
      place.cell = light.sheetRead?.chosen?.() ?? null;
      place.sheet = sheet;
    }, { once: true });
    return place;
  },
  pptx(light, _, { clientX, clientY, target }, begins = false, changed = false) {
    const picked = changed ? pickedEnds(light) : null;
    const slideOf = (on) => (on instanceof Element ? on : on?.parentElement)?.closest("[data-slide-index]") ?? null;
    const slide = slideOf(picked?.first ?? target);
    const box = slide?.getBoundingClientRect();
    if (!box || (picked && slideOf(picked.last) !== slide)) return null;
    const { x, y } = picked?.from ?? { x: clientX, y: clientY };
    return { slide: Number(slide.dataset.slideIndex), x: (x - box.left) / box.width, y: (y - box.top) / box.height, words: picked?.words, picks: Boolean(picked) };
  },
};

function caretAt(x, y) {
  const at = document.caretPositionFromPoint?.(x, y);
  if (at) return [at.offsetNode, at.offset];
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? [range.startContainer, range.startOffset] : null;
}

/** The end of the paragraph of a page nearest to a place on it, or its start where that is over it. */
function nearestIn(light, page, x, y) {
  let nearest = null, least = Infinity;
  for (const paragraph of page.querySelectorAll(":scope article p")) {
    const box = paragraph.getBoundingClientRect();
    const away = Math.hypot(Math.max(box.left - x, 0, x - box.right), 10 * Math.max(box.top - y, 0, y - box.bottom));
    if (away < least) [nearest, least] = [paragraph, away];
  }
  return nearest && inParagraph(light, nearest, y < nearest.getBoundingClientRect().top ? 0 : nearest.childNodes.length);
}

/**
 * A place in the page: its paragraph, how many letters of it are before it, and how many spaces after the last of them. The
 * pages are cut anew as the document's faces come, and what of a paragraph goes on on the next page is another part of it
 * then: it is told by the paragraph's first, which stays.
 */
export function inParagraph(light, node, offset) {
  const paragraph = (node instanceof Element ? node : node.parentElement)?.closest(paragraphsOf);
  if (!paragraph) return null;
  const range = document.createRange();
  range.setStart(paragraph, 0);
  range.setEnd(node, offset);
  let before = reads(range.cloneContents()), first = paragraph;
  if (goesOn(paragraph)) {
    const { parts } = paragraphsIn(light).find((one) => one.parts.some(({ p }) => p === paragraph));
    before = parts.slice(0, parts.findIndex(({ p }) => p === paragraph)).map(({ p }) => reads(p)).join("") + before;
    first = parts[0].p;
  }
  return { paragraph: first, letters: squeezed(before).length, spaces: before.length - before.trimEnd().length };
}

/** Whether a paragraph drawn is one with what came before it: but after a page's break, where pagesOf parts the editor's too. */
const goesOn = ({ dataset: { continued } }) => Boolean(continued) && continued !== "page";

/** What a part of a paragraph goes on from: the last one drawn before it (`last`), in a table's cell cut in two the last in the cell's part on the page before. */
function partBefore(light, part, last) {
  const cell = part.closest("td, th"), row = cell?.parentElement;
  if (!row?.dataset.continued) return last;
  // Between the two stand only the table's heading rows, again.
  const rows = [...light.querySelectorAll("tr")], before = rows.slice(0, rows.indexOf(row)).findLast((one) => !row.parentElement.contains(one) && one.cells.length === row.cells.length);
  return [...before?.cells[cell.cellIndex].querySelectorAll("p") ?? []].at(-1) ?? last;
}

/** The paragraphs of a document drawn to read, each with its parts on the pages it is on, and how many letters are before each. */
function paragraphsIn(light) {
  const all = [], whose = new Map();
  let last = null;
  for (const p of light.querySelectorAll(paragraphsOf)) {
    const text = squeezed(reads(p));
    let one = goesOn(p) ? whose.get(partBefore(light, p, last)) : null;
    if (!one) all.push(one = { text: "", parts: [] });
    one.parts.push({ p, before: one.text.length });
    one.text += text;
    whose.set(p, one);
    last = p;
  }
  return all;
}

/**
 * Shows the place pressed in the editor, the file open in it, chosen as a
 * press there would have it: its cell, the caret in its paragraph. Answers
 * whether it is there.
 */
export async function showPressed(ext, control, canvas, place) {
  return showIn[ext](control, canvas, place).catch(() => false);
}

/** Presses the editor's canvas at a place in it, as a mouse does. */
export async function pressCanvas(canvas, x, y) {
  const on = canvas.getBoundingClientRect();
  const at = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: on.left + x, clientY: on.top + y };
  for (const [type, held] of [["pointermove", { button: -1 }], ["pointerdown", { button: 0, buttons: 1 }], ["pointerup", { button: 0 }]]) {
    canvas.dispatchEvent(new PointerEvent(type, { ...at, ...held }));
    // The engine takes each at its next frame.
    await frame();
  }
  // What the page does with a press itself, as putting the caret in a shape's words, is done after it.
  await pressWork();
}

const columnName = (column) => (column >= 26 ? columnName(Math.floor(column / 26) - 1) : "") + String.fromCharCode(65 + (column % 26));
/** A paragraph's text on each side of the page breaks in it: the light view draws a paragraph for each. */
const pagesOf = (text) => String(text ?? "").split("\f");
/** The paragraphs of the editor's document, each with its path and what it reads: those in its tables' cells too. */
export async function writtenIn(control) {
  const { blocks = [] } = await control.docInspect();
  return blocks.flatMap((block) => (block.type === "paragraph" ? pagesOf(block.text).map((text, page) => ({ path: [block.index], page, text }))
    : (block.cells ?? []).flatMap((row, r) => row.flatMap((cell, c) => String(cell).split("\n").map((text, p) => ({ path: [block.index, r, c, p], text }))))));
}
/** Where a place in the light view's paragraphs (`inParagraph`) is in the editor's document, of which `written` is what is written: null where it isn't to be found. */
export async function positionOf(control, written, light, end) {
  const found = alike(written, light, end);
  if (!found) return null;
  const { paragraph } = await control.execute("document.paragraph", { path: found.path });
  const text = paragraph?.text ?? "", read = lettersOf(paragraph);
  let from = 0;
  for (let page = found.page ?? 0; page > 0; page -= 1) from = text.indexOf("\f", from) + 1;
  const next = found.page === undefined ? -1 : text.indexOf("\f", from), to = next < 0 ? text.length : next;
  if (squeezed(read.slice(from, to).join("")) !== squeezed(found.text)) return null;
  return { story: "body", path: found.path, off: bytes(text.slice(0, placeIn(read, from, to, found))) };
}

const showIn = {
  async docx(control, _, { light, ends }) {
    const written = await writtenIn(control), places = [];
    for (const end of ends) {
      const place = await positionOf(control, written, light, end);
      if (!place) return false;
      places.push(place);
    }
    if (places.length > 1) await control.execute("select.range", { anchor: places[0], focus: places[1] });
    else await control.execute("caret.set", { pos: places[0] });
    return true;
  },
  async xlsx(control, canvas, { sheet, cell, range }) {
    if (cell === null) return false;
    // A cell being written in is entered as another is pressed.
    if ((await control.uiInspect()).editor) {
      pressEnter(canvas);
      for (let tries = 0; tries < 20 && (await control.uiInspect()).editor; tries += 1) await frame();
      if ((await control.uiInspect()).editor) return false;
    }
    if (sheet) await control.execute("sheet.activate", { sheet });
    const named = ({ r, c }) => `${columnName(c)}${r + 1}`;
    if (cell) await control.execute("selection.set", range ? { range: `${named(range)}:${named(range.to)}`, active: named(cell) } : { range: named(cell) });
    return true;
  },
  async pptx(control, canvas, { slide, x, y, words: picked }) {
    await control.execute("slide.go", { index: slide });
    await frame();
    const { slideRect } = await control.uiInspect();
    if (!slideRect) return false;
    const [left, top, width, height] = slideRect;
    await pressCanvas(canvas, left + x * width, top + y * height);
    // It says what was chosen once it has drawn it.
    await control.uiInspect();
    await frame();
    return !picked || pickOnSlide(control, picked);
  },
};

/** Has the words picked from the caret on, which was pressed by their first letter: whether they are there, by it. */
async function pickOnSlide(control, picked) {
  const { text } = (await control.execute("document.inspect")).selection;
  if (!text || text.notes) return false;
  const { shape } = await control.execute("shape.inspect", { id: text.shape });
  const from = text.cell ? shape?.kind?.rows?.[text.cell[0]]?.cells?.[text.cell[1]]?.text : shape?.text;
  const read = (from?.paragraphs ?? []).map(({ runs = [] }) => [...runs.map((run) => run.text ?? "").join("")]);
  const [paragraph, letter] = text.caret, wanted = words(picked);
  // The two are drawn a hair's breadth apart, and the caret may be on the other side of a narrow letter.
  for (const start of [letter, letter - 1, letter + 1]) {
    if (start < 0 || start > (read[paragraph]?.length ?? -1)) continue;
    const end = endOf(read, [paragraph, start], wanted);
    if (!end) continue;
    await control.execute("text.select", { anchor: [paragraph, start], caret: end });
    return true;
  }
  return false;
}

/** Where words that begin at a place in paragraphs end in them, or null where others are there. */
function endOf(read, [paragraph, letter], wanted) {
  let left = wanted;
  for (let p = paragraph, at = letter; p < read.length; p += 1, at = 0) {
    for (; at < read[p].length; at += 1) {
      const one = words(read[p][at]);
      if (!left.startsWith(one)) return null;
      left = left.slice(one.length);
      if (!left) return [p, at + 1];
    }
  }
  return null;
}

/**
 * The paragraph of the editor's that reads as the one pressed, and how many
 * letters of it are before the place: of several that read alike the one as
 * far down, where the page and the editor have as many.
 */
function alike(written, light, { paragraph, letters, spaces }) {
  const read = paragraphsIn(light), at = read.findIndex(({ parts }) => parts.some(({ p }) => p === paragraph));
  // One drawn no more — a table's heading row, which each page has again, is made anew too — is known by its words alone.
  const text = at < 0 ? squeezed(reads(paragraph)) : read[at].text, same = written.filter((one) => squeezed(one.text) === text);
  if (at < 0) return text && same.length === 1 ? { ...same[0], letters, spaces } : null;
  const before = read[at].parts.find(({ p }) => p === paragraph).before + letters;
  const asMany = read.filter((one) => one.text === text).length === same.length;
  const found = same.length === 1 ? same[0] : asMany ? same[read.slice(0, at).filter((one) => one.text === text).length] : null;
  if (found) return { ...found, letters: before, spaces };
  return same.length ? null : standing(written, read, read[at], before, spaces);
}

/** How far a paragraph that reads alike in both is looked for on each side of one that doesn't. */
const besideAtMost = 40;

/**
 * Where nothing in the editor's reads as the paragraph pressed — it brings a date up to today, or has what the light view
 * doesn't draw —: the one that stands there, as far from the nearest before it that reads alike in both, and from the
 * nearest after it, or the document's ends. The place is after the letters it is after where those are the same, or as
 * far from the paragraph's end; most of it has to be the same.
 */
function standing(written, read, pressed, letters, spaces) {
  const theirs = written.map((one) => ({ one, text: squeezed(one.text) })).filter(({ text }) => text);
  const here = read.filter(({ text }) => text), at = here.indexOf(pressed);
  const alone = (text) => {
    const found = theirs.flatMap((one, n) => (one.text === text ? [n] : []));
    return found.length === 1 && here.filter((one) => one.text === text).length === 1 ? found[0] : null;
  };
  const beside = (step) => {
    for (let n = 1; n <= besideAtMost; n += 1) {
      const one = here[at + n * step], end = step < 0 ? -1 : theirs.length;
      const there = one ? alone(one.text) : end;
      if (there !== null) return there - n * step;
    }
    return null;
  };
  const place = at < 0 ? null : beside(-1);
  if (place === null || place !== beside(1) || !theirs[place]) return null;
  const { one, text } = theirs[place], mine = pressed.text, most = Math.min(text.length, mine.length);
  let first = 0, last = 0;
  while (first < most && text[first] === mine[first]) first += 1;
  while (last < most - first && text.at(-1 - last) === mine.at(-1 - last)) last += 1;
  if ((first + last) * 2 < mine.length) return null;
  if (letters <= first) return { ...one, letters, spaces };
  return mine.length - letters <= last ? { ...one, letters: text.length - (mine.length - letters), spaces } : null;
}

/**
 * What each letter of a paragraph's text in the editor reads: itself, and where it stands for something in the line (U+FFFC)
 * that thing's words, as they are drawn — a field's result, a word with its reading over it, an equation.
 */
function lettersOf(paragraph) {
  const { text = "", objects = [] } = paragraph ?? {};
  let object = 0;
  return Array.from({ length: text.length }, (_, at) => {
    if (text[at] !== "\uFFFC") return text[at];
    const { result, base, linear } = objects[object++] ?? {};
    return String(result ?? base ?? linear ?? "");
  });
}

/** Where a place is in a paragraph read so, between two of its letters: after what stands in the line where it is in it. */
function placeIn(read, from, to, { letters, spaces }) {
  let at = from;
  for (let left = letters; left > 0 && at < to; at += 1) left -= squeezed(read[at]).length;
  for (let left = spaces; left > 0 && at < to && /^\s$/u.test(read[at]); at += 1) left -= 1;
  return at;
}
