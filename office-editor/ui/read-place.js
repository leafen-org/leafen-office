// What a person was reading in the light view as the editor comes, shown in the editor as it stood on the screen: the
// document's lines, the sheet and its cells. Only the view goes there. The caret and the cell chosen stay where the file
// opens, or where the person pressed (pressed-place.js), as scrolling leaves them in an editor that was there from the
// first. A view that wasn't scrolled has no place, and the editor is as it opens.
import { mouseBack } from "./presses-as-made.js";
import { inParagraph, paragraphsOf, positionOf, writtenIn } from "./pressed-place.js";

/** How many of a document's paragraphs are looked for in the editor's: the nearest to the view's top, some of which it may have otherwise. */
const paragraphs = 8;
/** How many of a sheet's rows are told: those past what the editor keeps in view are among them. */
const rowsTold = 80;
/** How often the editor is scrolled nearer: how far what is out of its view is, it tells to a few points. */
const turns = 10;
/** How often it is asked whether it has come to rest, which it has once it says the same `rests` times: it scrolls far over several drawings, from the one after on. */
const looks = 60, rests = 3;

/** Where the first line of a paragraph is: of one with no words, the paragraph. */
function firstLine(paragraph) {
  const words = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    if (!words.currentNode.data.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(words.currentNode);
    const [line] = range.getClientRects();
    if (line) return line;
  }
  return paragraph.getBoundingClientRect();
}

const middle = ({ top, bottom }) => (top + bottom) / 2;

/**
 * What of a file of the kind `ext`, whose sheets `tabs` lists, is at the top of the light view: null where it is as it
 * opened, but for `always`, for one the editor was shown another place of before.
 */
export function lookedAt(ext, light, tabs, always = false) {
  return lookedIn[ext]?.(light, tabs, always) ?? null;
}

const lookedIn = {
  docx(light, _, always) {
    if (!always && light.scrollTop < 1) return null;
    const { top } = light.getBoundingClientRect();
    const firstOf = (all) => all.findIndex((one) => one.getBoundingClientRect().bottom > top + 1);
    const all = [...light.querySelectorAll(paragraphsOf)], first = firstOf(all), pages = [...light.querySelectorAll("section.docx")], page = firstOf(pages);
    if (page < 0) return null;
    const near = (first < 0 ? [] : all.slice(first, first + paragraphs)).map((one) => ({ one, at: middle(firstLine(one)) }));
    near.sort((one, other) => Math.abs(one.at - top) - Math.abs(other.at - top));
    // Where none of them is found, as on pages of pictures alone, by how far down its page the view begins.
    const on = pages[page].getBoundingClientRect();
    return { light, lines: near.map(({ one, at }) => ({ end: inParagraph(light, one, 0), at })), page, into: (top - on.top) / on.height, top };
  },
  xlsx(light, tabs, always) {
    const grid = light.querySelector(".grid"), corner = grid?.querySelector("thead th")?.getBoundingClientRect();
    if (!corner || (!always && grid.scrollTop < 1 && Math.abs(grid.scrollLeft) < 1)) return null;
    const fromRight = grid.dir === "rtl";
    // A hidden one has no name.
    const named = (heads) => [...heads].filter((head) => head.textContent.trim()).map((head) => ({ head, box: head.getBoundingClientRect() }));
    const rows = named(grid.querySelectorAll("tbody tr > th")), columns = named(grid.querySelectorAll("thead th"));
    const down = rows.findIndex(({ box }) => box.bottom > corner.bottom + 1);
    const across = columns.findIndex(({ box }) => (fromRight ? box.left < corner.left - 1 : box.right > corner.right + 1));
    if (down < 0 || across < 0) return null;
    return {
      sheet: tabs.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? null,
      // From where the cells begin, after the rows' numbers and under the columns' letters.
      rows: rows.slice(down, down + rowsTold).map(({ head, box }) => ({ row: Number(head.textContent), at: middle(box) - corner.bottom })),
      columns: columns.slice(across, across + rowsTold).map(({ head, box }) => ({ column: head.textContent.trim(),
        at: fromRight ? corner.left - (box.left + box.right) / 2 : (box.left + box.right) / 2 - corner.right })),
    };
  },
};

/**
 * Has the editor, the file open in it on `canvas`, show the place, as far as the file goes on past it: till `signal` says
 * no more, as from when the person may scroll it themselves. Answers whether it was found there.
 */
export async function lookAt(ext, control, canvas, place, signal) {
  return lookIn[ext](asked(control, signal), canvas, place, signal).catch(() => false);
}

/**
 * An editor asked nothing more once `signal` says no more: in a tab no one looks at it answers only as the tab is looked at
 * again, long after it was given up on, and what was still to be asked turned the person, who wrote in it by then, to
 * another sheet.
 */
const asked = (control, signal) => Object.fromEntries(["execute", "request", "uiInspect", "docInspect"].map((name) => [name, (...given) => {
  signal?.throwIfAborted();
  return control[name](...given);
}]));

/**
 * Scrolls the editor by what `left` says is left, of what the editor shows then, till nothing is or it goes no further:
 * `stands` tells one place of its view from another. It is scrolled as a person's wheel does, turned over a place in it by
 * the engine's points: the workbook's engine has no command for that, and by the document's it was back at its caret with
 * the next thing the page asked of it, which leaves be what a person scrolled alone (view-kept.js).
 */
async function bring(control, canvas, signal, stands, left) {
  let seen = await control.uiInspect(), turned = false;
  for (let times = 0; times < turns; times += 1) {
    const by = await left(seen), from = stands(seen);
    if (signal?.aborted || !by) break;
    // What the page asked a document's engine just before it was scrolled brings its caret into view some drawings after.
    seen = await control.uiInspect();
    if (stands(seen) !== from) continue;
    // It scrolls in whole points.
    if (!Math.round(by.dx) && !Math.round(by.dy)) break;
    // It turns what is under the mouse, which may have been told to be gone, or elsewhere.
    await control.request("ui.move", { x: by.x, y: by.y });
    signal?.throwIfAborted();
    const on = canvas.getBoundingClientRect(), scale = on.width / seen.window[0];
    canvas.dispatchEvent(new WheelEvent("wheel", {
      clientX: on.left + by.x * scale, clientY: on.top + by.y * scale, deltaX: -Math.round(by.dx), deltaY: -Math.round(by.dy), bubbles: true, cancelable: true, view: window,
    }));
    turned = true;
    let [was, still] = [from, 0];
    for (let look = 0; look < looks && still < rests; look += 1) {
      seen = await control.uiInspect();
      const now = stands(seen);
      still = now === was ? still + 1 : 0;
      was = now;
    }
    if (was === from) break;
  }
  if (turned) await mouseBack(canvas, (...asked) => control.request(...asked), seen);
}

/** What is between two pages of a document as the editor draws them. */
const between = 18;

const lookIn = {
  async docx(control, canvas, { light, lines, page: read, into, top: begins }, signal) {
    const written = await writtenIn(control);
    let at = null, line;
    for (line of lines) if (line.end && (at = await positionOf(control, written, light, line.end))) break;
    await bring(control, canvas, signal, ({ pages, pageIndexes }) => JSON.stringify([pageIndexes, pages?.[0]]), async ({ canvasRect, pages, pageIndexes, window: [wide] }) => {
      const [place, { pages: sizes }] = await Promise.all([at && control.execute("document.layout", { at: [at] }).then(({ places }) => places[0]), control.execute("document.layout")]);
      if ((at && !place) || !canvasRect || !pages?.length) return null;
      const [left, top, width, height] = canvasRect, on = canvas.getBoundingClientRect(), points = pages[0][3] / sizes[pageIndexes[0]].h;
      const down = (many) => sizes.slice(0, many).reduce((sum, { h }) => sum + h * points + between, 0);
      const number = place ? place.page : Math.min(read, sizes.length - 1), shown = pageIndexes.indexOf(number);
      const page = shown < 0 ? pages[0][1] - down(pageIndexes[0]) + down(number) : pages[shown][1];
      const [stood, stands] = place ? [line.at, (place.y + place.h / 2) * points] : [begins, into * sizes[number].h * points];
      return { x: left + width / 2, y: top + height / 2, dx: 0, dy: ((stood - on.top) * wide) / on.width - (page + stands) };
    });
    return true;
  },
  async xlsx(control, canvas, { sheet, rows, columns }, signal) {
    const { sheets, activeSheet } = await control.execute("document.inspect");
    const shown = sheet ? sheets.find(({ name }) => name === sheet) : sheets[activeSheet];
    if (!shown) return false;
    if (shown !== sheets[activeSheet]) await control.execute("sheet.activate", { sheet });
    const [frozenRows, frozenColumns] = shown.freeze ?? [0, 0];
    // The first in view of those that scroll.
    const row = rows.find((one) => one.row > frozenRows), column = columns.find((one) => numberOf(one.column) > frozenColumns);
    if (!row || !column) return false;
    const { scroll: from, grid: [x, y, width, height], window: [wide] } = await control.uiInspect();
    const on = canvas.getBoundingClientRect(), scale = on.width / wide;
    // Asked of a cell in view, the engine presses it: in a row or a column far from there it only says where it is.
    const farRow = from[1] > 1e6 ? 1000 : 1_048_576, farColumn = from[0] > 1e5 ? "ALL" : "XFD";
    const cells = [...firsts(frozenRows).map((n) => `${farColumn}${n}`), `${farColumn}${row.row}`,
      ...firsts(frozenColumns).map((n) => `${letters(n)}${farRow}`), `${column.column}${farRow}`];
    const middles = await Promise.all(cells.map((cell) => control.request("ui.cell.click", { cell })));
    // It takes the mouse to be there, for as many drawings, and turns nothing by the wheel meanwhile.
    for (const _ of cells) await control.uiInspect();
    const fromRight = middles.at(-1).x > middles[0].x, way = fromRight ? -1 : 1;
    // Where those kept in view end, each beginning where the one before it does.
    const under = middles.slice(0, frozenRows).reduce((edge, one) => 2 * one.y - edge, y);
    const beside = middles.slice(frozenRows + 1, -1).reduce((edge, one) => 2 * one.x - edge, fromRight ? x + width : x);
    // How far the two are from where they are to be, in the engine's points; it tells how far it is scrolled in the page's.
    const down = under + row.at / scale - middles[frozenRows].y, across = beside + (way * column.at) / scale - middles.at(-1).x;
    await bring(control, canvas, signal, ({ scroll }) => JSON.stringify(scroll), ({ scroll }) => ({
      x: x + width / 2, y: y + height / 2, dx: across + (way * (scroll[0] - from[0])) / scale, dy: down + (scroll[1] - from[1]) / scale,
    }));
    return true;
  },
};

const firsts = (many) => Array.from({ length: many }, (_, n) => n + 1);
const letters = (column) => (column > 26 ? letters(Math.floor((column - 1) / 26)) : "") + String.fromCharCode(65 + ((column - 1) % 26));
const numberOf = (name) => [...name].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
