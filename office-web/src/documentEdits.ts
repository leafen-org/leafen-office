// What changed in a Word file's version against the one before it (showEdits.ts): both drawn by the light view, paragraph
// against paragraph; what was taken out stands where it was, struck through — of a table, its row, its column's cells or
// all of it as they were drawn (takenOutCells.ts).
import { editsOf, type Edit } from "./edits";
import { readInLight } from "./read";
import type { Shown, Version } from "./showEdits";
import { tablesPaired } from "./tableMatch";
import { columnOf, putBack, struck, type Pair, type TakenOut } from "./takenOutCells";

/** Wraps a paragraph's words that came in marks, and puts those that went where they were. */
export function mark(paragraph: HTMLElement, edit: Edit): HTMLElement | null {
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  let at = 0;
  let within = 0;
  let first: HTMLElement | null = null;
  const marked = (how: string, text: string) => {
    const span = Object.assign(document.createElement("span"), { className: `edit-${how}`, textContent: text });
    first ??= span;
    return span;
  };
  for (const { how, text } of edit.pieces) {
    if (how === "removed") {
      const gone = marked("removed", text);
      const here = texts[at];
      if (!here) paragraph.append(gone);
      else if (within === 0) here.before(gone);
      else {
        const rest = here.splitText(within);
        texts.splice(at + 1, 0, rest);
        rest.before(gone);
        at++;
        within = 0;
      }
      continue;
    }
    for (let left = text.length; left > 0 && texts[at];) {
      const here = texts[at];
      const take = Math.min(left, here.data.length - within);
      if (how === "added" && take > 0) {
        const part = within ? here.splitText(within) : here;
        const rest = part.data.length > take ? part.splitText(take) : null;
        const span = marked("added", "");
        part.before(span);
        span.append(part);
        texts.splice(at, 1, ...(within ? [here] : []), part, ...(rest ? [rest] : []));
        at += within ? 2 : 1;
        within = 0;
      } else if (within + take < here.data.length) within += take;
      else (at++, (within = 0));
      left -= take;
    }
  }
  return first;
}

const goTo = (places: () => (HTMLElement | null)[]) => (at: number) => {
  const all = places();
  for (const place of all) place?.classList.remove("edit-here");
  all[at]?.classList.add("edit-here");
  all[at]?.scrollIntoView({ block: "center", behavior: "smooth" });
};

/** What the light view answers of a document it drew: `whole` has its paragraphs as the file has them while something reads them, where a page ends in one. */
type WordRead = { wordRead?: { whole: <Done>(run: () => Done) => Done } };
const whole = <Done>(root: HTMLElement & WordRead, run: () => Done): Done => (root.wordRead ? root.wordRead.whole(run) : run());

/** A Word file: both versions drawn, paragraph against paragraph. */
export async function inDocument(base: string, name: string, language: string, now: Version, before: Uint8Array): Promise<Shown> {
  const older = document.createElement("main");
  older.className = "light edit-unseen";
  now.into.after(older);
  let was: Was;
  try {
    await readInLight(base, "docx", before, name, language, older, document.createElement("nav"));
    was = whole(older, () => {
      const all = paragraphs(older);
      return { old: all.map((one) => one.textContent ?? ""), oldBoxes: boxesOf(older, all), looks: all.map((one) => one.className), ...tablesOf(older, all) };
    });
  } finally {
    older.remove();
  }
  const places = whole(now.into, () => markedIn(now.into, was));
  return { count: places.length, go: goTo(() => places), cutAgain: () => whole(now.into, () => undefined) };
}

/**
 * The paragraphs of the version before: their words, the boxes they are in, and the styles they are drawn by; and its
 * tables as they were drawn, by their places among the document's, with the paragraphs that are in one.
 */
type Was = { old: string[]; oldBoxes: string[]; looks: string[]; tables: HTMLTableElement[]; inTables: Map<number, HTMLElement> };

/** Copies of a document's tables, those in another in its copy, and each paragraph in one by its place among them all. */
function tablesOf(root: HTMLElement, all: HTMLElement[]): Pick<Was, "tables" | "inTables"> {
  all.forEach((one, at) => (one.dataset.was = String(at)));
  const outer = [...root.querySelectorAll<HTMLTableElement>("section.docx table")].filter((table) => !table.parentElement?.closest("table"));
  const tables = outer.map((table) => table.cloneNode(true) as HTMLTableElement).flatMap((table) => [table, ...table.querySelectorAll("table")]);
  const inTables = new Map<number, HTMLElement>();
  for (const table of tables) for (const one of table.querySelectorAll<HTMLElement>("[data-was]")) (inTables.set(Number(one.dataset.was), one), delete one.dataset.was);
  return { tables, inTables };
}

/** Each table a paragraph is in with the cell of it, the one no other holds first. */
function cellsAround(paragraph: HTMLElement): { table: HTMLTableElement; cell: HTMLTableCellElement; row: number; column: number }[] {
  const around = [];
  for (let cell = paragraph.closest<HTMLTableCellElement>("td, th"); cell; cell = cell.parentElement!.closest<HTMLTableCellElement>("td, th")) {
    around.unshift({ table: cell.closest("table")!, cell, row: (cell.parentElement as HTMLTableRowElement).rowIndex, column: columnOf(cell) });
  }
  return around;
}

/** Marks in a document drawn what it has another way than the one before it. */
function markedIn(into: HTMLElement, { old, oldBoxes, looks, tables: drawn, inTables }: Was): (HTMLElement | null)[] {
  const here = paragraphs(into);
  const boxes = boxesOf(into, here), texts = here.map((one) => one.textContent ?? "");
  const own = [...into.querySelectorAll<HTMLTableElement>("section.docx table")];
  const tables = tablesPaired({ texts: old, boxes: oldBoxes }, { texts, boxes });
  const pairOf = (table: HTMLTableElement): Pair | null | undefined => {
    const pair = tables.get(String(drawn.indexOf(table)));
    return pair && { ...pair, was: table, is: own[Number(pair.to)] };
  };
  const places: (HTMLElement | null)[] = [];
  // Several gone one after another are put by the same paragraph: each after the one before it, as they stood.
  const lastBy = new Map<Element, HTMLElement>();
  const putAfter = (by: Element | null | undefined, gone: HTMLElement) => {
    if (!by) return;
    (lastBy.get(by) ?? by).after(gone);
    lastBy.set(by, gone);
  };
  // What it stands by: one gone of the body, or of a cell no longer there, by a cell of a table goes by the table instead.
  const stand = (gone: HTMLElement, edit: Edit) => {
    const at = here[edit.to] ? edit.to : here.length - 1;
    const beside = here[at] as HTMLElement | undefined;
    const by = (beside && edit.box !== boxes[at] ? outermostTable(beside) : null) ?? beside;
    if (by && here[edit.to] && !edit.after) by.before(gone);
    // After the last of the document, or in one with no words left.
    else putAfter(by ?? into.querySelector("section.docx p"), gone);
    return by;
  };
  // What went of each table that stayed, put back once all of it is known; and the tables that went, each put back once.
  const taken = new Map<HTMLTableElement, TakenOut>();
  const went = new Set<HTMLTableElement>();
  /** Has a paragraph that went with its table, or with its row or column of one, put back with it; false for one of a cell that stayed, or of the body. */
  const goesWith = (edit: Edit): boolean => {
    const paragraph = inTables.get(edit.from ?? -1);
    let room: HTMLTableCellElement | undefined;
    for (const { table, row, column } of paragraph ? cellsAround(paragraph) : []) {
      const pair = pairOf(table);
      if (pair === undefined) continue;
      if (pair === null) {
        if (went.has(table)) return true;
        went.add(table);
        const gone = struck(table.cloneNode(true) as HTMLTableElement);
        // One that was in a cell still there, in that cell: before what stood after it there, or at its end.
        const next = room && [...room.children].find((one) => one.contains(here[edit.to] ?? null));
        if (next) next.before(gone);
        else if (room) room.append(gone);
        else stand(gone, { ...edit, box: "gone" });
        places.push(...[...gone.rows].filter((one) => one.textContent?.trim()));
        return true;
      }
      const [to, across] = [pair.rows[row] ?? -1, pair.columns[column] ?? -1];
      if (to < 0 || across < 0) {
        const of = taken.get(table) ?? { rows: new Set(), cells: new Set() };
        taken.set(table, of);
        if (to < 0) of.rows.add(row);
        else of.cells.add(`${row}:${column}`);
        return true;
      }
      room = [...(pair.is.rows[to]?.cells ?? [])].find((one) => columnOf(one) === across);
    }
    return false;
  };
  // A style is drawn by its class, named for it in both versions.
  const drawnAs = new Set(here.map((one) => one.className)), styles = [...into.querySelectorAll("style")].map((one) => one.textContent).join("\n");
  const draws = (look: string) => drawnAs.has(look) || (look !== "" && look.split(" ").every((name) => styles.includes(`.${name}`)));
  for (const edit of editsOf(old, texts, { before: oldBoxes, now: boxes, tables })) {
    if (!edit.gone) {
      const beside = here[edit.to];
      places.push(beside ? mark(beside, edit) : null);
    } else if (!goesWith(edit)) {
      const gone = document.createElement("p");
      gone.append(Object.assign(document.createElement("span"), { className: "edit-removed", textContent: edit.pieces[0].text }));
      const by = stand(gone, edit);
      // In the style it had, where the version still draws one so; else as what it stands by.
      const look = looks[edit.from ?? -1] ?? "";
      gone.className = draws(look) ? look : ((by?.matches("table") ? here.find((one) => !one.closest("td, th")) : by)?.className ?? here.at(-1)?.className ?? "");
      // Without the marks it takes no line of the page.
      gone.classList.add("edit-gone");
      places.push(gone);
    }
  }
  for (const [table, of] of taken) {
    const put = putBack(pairOf(table)!, of);
    places.push(...[...[...of.rows].map(String), ...of.cells].map((name) => put.get(name) ?? null));
  }
  // In the order they stand in, which what was put back with a table isn't found in.
  const [seen, unseen] = [places.filter((one) => one !== null), places.filter((one) => one === null)];
  seen.sort((one, other) => (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return [...seen, ...unseen];
}

/** A document's paragraphs with words, and a table's cell with none by its first: what was in a cell emptied is told in it. */
const paragraphs = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("section.docx p")].filter((one) => {
  const cell = one.closest("td, th");
  return Boolean(one.textContent?.trim()) || (cell !== null && !cell.textContent?.trim() && cell.querySelector("p") === one);
});

/** The table a paragraph is in that no other table holds. */
function outermostTable(paragraph: HTMLElement): HTMLElement | null {
  let table = paragraph.closest("table");
  for (let outer = table?.parentElement?.closest("table"); outer; outer = outer.parentElement?.closest("table")) table = outer;
  return table;
}

/** The table's cell each paragraph is in — the table's place among the document's, its row's, its column's — or "" for the body. */
function boxesOf(root: HTMLElement, all: HTMLElement[]): string[] {
  const tables = [...root.querySelectorAll("section.docx table")];
  return all.map((one) => {
    const cell = one.closest<HTMLTableCellElement>("td, th");
    const row = cell?.parentElement;
    return cell && row instanceof HTMLTableRowElement ? `${tables.indexOf(cell.closest("table")!)}:${row.rowIndex}:${columnOf(cell)}` : "";
  });
}

