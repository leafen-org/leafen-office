// A table pasted on a slide is a table, and words pasted with a link keep it. The presentations' engine takes the words
// of a table copied on the web, in a document or a sheet with a tab between those of a row, and puts them in a text box;
// and of a link it keeps the words alone, its address gone with nothing said.
//
// So the table is put in as Insert › Table puts one in, and its cells are written: each cell's words, bold, italic and
// underlined as they were — all the engine takes of the look of what is pasted —, on the side they were, those over
// several cells together, and its links. The links of other words are found among those pasted, by how many letters come before them, and are given
// their address as Insert › Link gives one. All of it is one undo (one-step.js). What was copied in a presentation itself
// has neither in its HTML, and the engine puts it in whole.
//
// In a table's cell, and in a slide's notes, the words of a table go in as ever; so do those of one cell alone, and of a
// table among other words.
import { wordsIn } from "./slide-words.js";

/** The most cells that are written one by one, and how many commands go to the engine at once: it turns the 65th away. */
const mostCells = 1_000, atOnce = 48;
const web = /^(?:https?:|mailto:|tel:)/iu;
const letters = (text) => [...text.replaceAll(/[\s\u200b\ufeff]/gu, "")];
const bodyOf = (html) => new DOMParser().parseFromString(html, "text/html").body;
const addressOf = (link) => {
  const url = link.getAttribute("href")?.trim() ?? "";
  return web.test(url) ? url : null;
};

/** The table that is all there is in what was copied, null for one among other words, one in another, one of a single cell, and none. */
function tableOf(body) {
  const [table, ...more] = body.querySelectorAll("table");
  if (!table || more.length || table.querySelectorAll("td, th").length < 2) return null;
  const rest = body.cloneNode(true);
  for (const one of rest.querySelectorAll("table, style, script, title, meta")) one.remove();
  return letters(rest.textContent).length || rest.querySelector("img") ? null : table;
}

/**
 * Its cells as they stand: each with its place, and the last it is over. A row or a column no cell begins in shows nothing
 * of its own and isn't one: a cell said to be over a hundred columns is over as many as there are.
 */
function cellsOf(table) {
  const taken = [], cells = [], { rows } = table;
  [...rows].forEach((row, r) => {
    let c = 0;
    for (const cell of row.cells) {
      while (taken[r]?.[c]) c += 1;
      const down = Math.min(cell.rowSpan || rows.length, rows.length - r), over = cell.colSpan;
      for (let y = r; y < r + down; y += 1) for (let x = c; x < c + over; x += 1) (taken[y] ??= [])[x] = true;
      cells.push({ cell, at: [r, c], to: [r + down - 1, c + over - 1] });
      c += over;
    }
  });
  const begins = [0, 1].map((way) => [...new Set(cells.map(({ at }) => at[way]))].sort((one, other) => one - other));
  const placed = (place) => place.map((at, way) => begins[way].findLastIndex((from) => from <= at));
  return { cells: cells.map(({ cell, at, to }) => ({ cell, at: placed(at), to: placed(to) })), rows: begins[0].length, cols: begins[1].length };
}

const blocks = new Set(["ADDRESS", "BLOCKQUOTE", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "OL", "P", "PRE", "UL"]);
/** How the words in an element look, of how those around it do. */
function lookOf(element, { bold, italic, underline }) {
  const { tagName, style } = element, { fontWeight, fontStyle } = style, line = style.textDecorationLine || style.textDecoration;
  return {
    bold: fontWeight ? fontWeight === "bold" || Number(fontWeight) >= 600 : bold || ["B", "STRONG", "TH"].includes(tagName),
    italic: fontStyle ? fontStyle !== "normal" : italic || ["I", "EM"].includes(tagName),
    underline: line ? line.includes("underline") : underline || ["U", "INS"].includes(tagName),
  };
}
/** A cell's words as they read: its lines, each of words of one look, with the address of those that are a link. */
function linesOf(cell) {
  const lines = [[]];
  const breaks = () => void (lines.at(-1).length && lines.push([]));
  const read = (element, look, url) => {
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const kept = /pre/u.test(element.style.whiteSpace), line = lines.at(-1);
        const [first, ...more] = kept ? node.data.split("\n") : [node.data.replaceAll(/[\t\n\r ]+/gu, " ")];
        const text = !kept && (!line.length || line.at(-1).text.endsWith(" ")) ? first.replace(/^ /u, "") : first;
        if (text) line.push({ text, url, ...look });
        for (const each of more) lines.push(each ? [{ text: each, url, ...look }] : []);
      } else if (node.tagName === "BR") lines.push([]);
      else if (node.nodeType === Node.ELEMENT_NODE && !["STYLE", "SCRIPT"].includes(node.tagName)) {
        const block = blocks.has(node.tagName);
        if (block) breaks();
        read(node, lookOf(node, look), node.tagName === "A" ? addressOf(node) ?? url : url);
        if (block) breaks();
      }
    }
  };
  const row = cell.parentElement, around = { bold: false, italic: false, underline: false };
  read(cell, lookOf(cell, row ? lookOf(row, around) : around), null);
  // A break at the end of a cell is no line of it, nor is a space before one.
  while (lines.length > 1 && !letters(lines.at(-1).map(({ text }) => text).join("")).length) lines.pop();
  for (const line of lines) if (line.length) line.at(-1).text = line.at(-1).text.replace(/[ \u00a0]+$/u, "");
  return lines.map((line) => line.filter(({ text }) => text));
}
const wordsOf = (lines) => lines.map((line) => line.map(({ text }) => text).join("")).join("\n");
/** The same as HTML the engine takes the look from. */
function htmlOf(lines) {
  const page = document.implementation.createHTMLDocument("");
  for (const line of lines) {
    const paragraph = page.body.appendChild(page.createElement("p"));
    for (const { text, ...look } of line) {
      const at = [["bold", "b"], ["italic", "i"], ["underline", "u"]].reduce((into, [name, tag]) => (look[name] ? into.appendChild(page.createElement(tag)) : into), paragraph);
      at.append(text);
    }
  }
  return page.body.innerHTML;
}

/** The commands that make links of words being written in a shape, each `from` where `to` where. */
const linking = (links) => links.flatMap(({ url, from, to }) => [["text.select", { anchor: from, caret: to }], ["insert.hyperlink", { url }]]);
/** The links among a cell's words. */
const linksIn = (lines) => lines.flatMap((line, p) => {
  let at = 0;
  return line.flatMap(({ text, url }) => {
    const from = at;
    at += [...text].length;
    return url ? [{ url, from: [p, from], to: [p, at] }] : [];
  });
});

/** Where the links of what was copied are among the words there now, in `lines` from `start` to `end`; none where those aren't the words copied. */
function linksAmong(body, lines, start, end) {
  const places = [];
  for (let [p, c] = start; p < end[0] || (p === end[0] && c < end[1]);) {
    if (c >= lines[p].length) [p, c] = [p + 1, 0];
    else {
      if (letters(lines[p][c]).length) places.push({ at: [p, c], letter: lines[p][c] });
      c += 1;
    }
  }
  const copied = body.cloneNode(true);
  for (const one of copied.querySelectorAll("style, script, title, meta")) one.remove();
  if (letters(copied.textContent).join("") !== places.map(({ letter }) => letter).join("")) return [];
  return [...copied.querySelectorAll("a[href]")].flatMap((link) => {
    const url = addressOf(link), before = copied.ownerDocument.createRange(), count = letters(link.textContent).length;
    if (!url || !count) return [];
    before.setStart(copied, 0);
    before.setEndBefore(link);
    const n = letters(before.toString()).length, [p, c] = places[n + count - 1].at;
    return [{ url, from: places[n].at, to: [p, c + 1] }];
  });
}

/** Answers what has pastes in a presentation keep their tables and links, to be called once every other has its own way with a paste: it is asked for before any has, as what it does with one is no news to them. */
export function pastedParts(control, ext) {
  if (ext !== "pptx") return () => undefined;
  const engine = control.execute, ask = (command, params) => engine.call(control, command, params);
  /** Sends commands in their order, answers how many made a step of the engine's undo list: not one that chooses. */
  const send = async (calls) => {
    let steps = 0;
    for (let from = 0; from < calls.length; from += atOnce) {
      const some = calls.slice(from, from + atOnce), answers = await Promise.allSettled(some.map(([command, params]) => ask(command, params)));
      steps += answers.filter(({ status }, n) => status === "fulfilled" && !/^(?:text\.(?:edit|exit|select)|edit\.select)$/u.test(some[n][0])).length;
    }
    return steps;
  };

  const putTable = async (table) => {
    const { cells, rows, cols } = cellsOf(table), { id } = await ask("insert.table", { rows, cols }), calls = [];
    for (const { at, to } of cells) if (at[0] !== to[0] || at[1] !== to[1]) calls.push(["table.merge", { id, from: at, to }]);
    for (const { cell, at } of cells) {
      const lines = linesOf(cell), text = wordsOf(lines), links = linksIn(lines), looks = lines.flat().some(({ bold, italic, underline }) => bold || italic || underline);
      if (!text) continue;
      if (looks || links.length) calls.push(["text.edit", { id, cell: at }]);
      calls.push(looks ? ["edit.paste", { text, html: htmlOf(lines) }] : ["text.set", { id, cell: at, text }], ...linking(links));
    }
    for (const align of ["right", "center"]) {
      const aligned = cells.filter(({ cell }) => (cell.style.textAlign || cell.align) === align).map(({ at }) => at);
      if (aligned.length) calls.push(["table.cellAlign", { id, align, cells: aligned }]);
    }
    return { steps: 1 + (await send([...calls, ["text.exit", {}], ["edit.select", { ids: [id] }]])) };
  };

  /** `pasted` is the paste itself, as it goes without this. */
  const putLinks = async (body, writing, pasted) => {
    const answer = await pasted(), { id, caret } = answer ?? {}, place = writing ?? (id && { shape: id });
    if (!place) return { steps: 1, answer };
    const lines = wordsIn(await ask("slide.inspect", {}), place), start = writing ? [writing.anchor, writing.caret].sort(([p, c], [q, d]) => p - q || c - d)[0] : [0, 0];
    const end = caret ?? [lines.length - 1, lines.at(-1).length], links = linking(linksAmong(body, lines, start, end));
    if (!links.length) return { steps: 1, answer };
    const steps = await send(writing ? [...links, ["text.select", { anchor: end, caret: end }]] : [["text.edit", { id }], ...links, ["text.exit", {}], ["edit.select", { ids: [id] }]]);
    return { steps: 1 + steps, answer };
  };

  return () => {
    const { execute } = control;
    control.execute = (command, params, ...rest) => {
      const pasted = () => execute.call(control, command, params, ...rest);
      if (command !== "edit.paste" || !/<(?:table|a)\b/iu.test(params?.html ?? "")) return pasted();
      const mine = (async () => {
        const { selection } = await ask("document.inspect", {}), { slide, text: writing } = selection, body = bodyOf(params.html), table = tableOf(body);
        const asTable = table && !writing?.cell && !writing?.notes && table.querySelectorAll("td, th").length <= mostCells;
        if (!asTable && (writing?.notes || !body.querySelector("a[href]"))) return pasted();
        let done;
        // Where no table can be put in, its words are.
        const put = () => (asTable ? putTable(table).catch(async () => ({ steps: 1, answer: await pasted() })) : putLinks(body, writing, pasted));
        await control.steps.does(async () => (done = await put()).steps, { slide });
        return done.answer;
      })();
      return control.pastes?.wait(mine) ?? mine;
    };
  };
}
