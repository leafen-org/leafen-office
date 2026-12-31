// What was taken out of a document's tables, put back struck through where it was, in the version drawn after it
// (documentEdits.ts): a table's row as a row, a column's cells in the rows that stayed, and a table as a table — as the
// version before drew them. Cells merged over a place filled again go over it too.
import type { TablePair } from "./tableMatch";

/** A table of the version before as it was drawn, and of this one. */
export type Pair = TablePair & { was: HTMLTableElement; is: HTMLTableElement };
/** What went of a table that stayed: rows, and a column's cells by their rows; by the version before's places. */
export type TakenOut = { rows: Set<number>; cells: Set<string> };

/** The column of its table's a cell begins in, counting each it is merged over. */
export const columnOf = (cell: HTMLTableCellElement) => [...(cell.parentElement as HTMLTableRowElement).cells].slice(0, cell.cellIndex).reduce((sum, one) => sum + one.colSpan, 0);
/** One merged into the cell above it, which the light view keeps in its row, drawn by nothing. */
const underAnother = (cell: HTMLTableCellElement | undefined) => cell?.style.display === "none";

/** Strikes through the words of what is put back, each in the letters it had. */
export function struck<One extends HTMLElement>(gone: One): One {
  gone.classList.add("edit-gone");
  for (const one of gone.querySelectorAll("[id]")) one.removeAttribute("id");
  const walker = document.createTreeWalker(gone, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim() && walker.currentNode.parentElement?.closest("p")) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    const mark = Object.assign(document.createElement("span"), { className: "edit-removed" });
    text.before(mark);
    mark.append(text);
  }
  return gone;
}

/** Each column's cell of a row, a merged one's at every column it is over. */
function cellsOf(row: HTMLTableRowElement | undefined): HTMLTableCellElement[] {
  return [...(row?.cells ?? [])].flatMap((cell) => Array.from({ length: cell.colSpan }, () => cell));
}

/** The columns of both versions side by side: the one it was, the one it is, or both; those with no words of what went left out. */
function columnsOfBoth({ was, is, columns }: Pair): { was?: number; is?: number }[] {
  const rows = [...was.rows].map(cellsOf);
  const wide = Math.max(...rows.map((cells) => cells.length), 0);
  const said = (column: number) => rows.some((cells) => cells[column] !== cells[column - 1] && Boolean(cells[column]?.textContent?.trim()));
  const both: { was?: number; is?: number }[] = [];
  const goneAfter = (from: number) => {
    for (let at = from; at < wide && (columns[at] ?? -1) < 0; at++) if (said(at)) both.push({ was: at });
  };
  goneAfter(0);
  const now = Math.max(...[...is.rows].map((row) => cellsOf(row).length), 0);
  for (let at = 0; at < now; at++) {
    const from = columns.indexOf(at);
    both.push(from < 0 ? { is: at } : { was: from, is: at });
    if (from >= 0) goneAfter(from + 1);
  }
  return both;
}

/** Cells for a row in the columns it has none of: more of the cell merged over both beside one, or an empty one. */
const withEmpty = (cells: (HTMLTableCellElement | undefined)[], ofRow: (column: number) => boolean) => cells.map((cell, at) => {
  if (cell || ofRow(at)) return cell;
  const [left, right] = [cells.slice(0, at).reverse().find(Boolean), cells.slice(at + 1).find(Boolean)];
  return left && left === right ? left : Object.assign(document.createElement("td"), { className: "edit-gone" });
});

/** Fills a row with the cell of each column of both versions: one over several of them goes over all, and those not of the row come in. */
function fill(row: HTMLTableRowElement, cells: (HTMLTableCellElement | undefined)[]): void {
  const over = new Map<HTMLTableCellElement, number>();
  for (const cell of cells) if (cell) over.set(cell, (over.get(cell) ?? 0) + 1);
  for (const cell of [...row.cells]) if (!over.has(cell)) cell.remove();
  let last: HTMLTableCellElement | null = null;
  for (const [cell, wide] of over) {
    if (cell.colSpan !== wide) cell.colSpan = wide;
    if (cell.parentElement !== row) (last ? last.after(cell) : row.prepend(cell));
    last = cell;
  }
}

/** Puts back what went of a table that stayed; answers what was put, a row each and a column's cell each, by the version before's places. */
export function putBack(pair: Pair, taken: TakenOut): Map<string, HTMLElement> {
  const { was, is, rows } = pair;
  const put = new Map<string, HTMLElement>();
  const [before, now] = [[...was.rows], [...is.rows]];
  const columns = columnsOfBoth(pair);
  const columnsWent = columns.some((one) => one.is === undefined);
  // The rows that stayed, with the cells of the columns that went.
  if (columnsWent) {
    now.forEach((row, to) => {
      const at = rows.indexOf(to), own = cellsOf(row);
      // One put in since has no cell in them.
      if (at < 0) return fill(row, withEmpty(columns.map((column) => (column.is === undefined ? undefined : own[column.is])), (column) => columns[column].is !== undefined));
      const old = cellsOf(before[at]);
      const copies = new Map<HTMLTableCellElement, HTMLTableCellElement>();
      fill(row, columns.map((column) => {
        if (column.is !== undefined) return own[column.is];
        const cell = old[column.was!];
        if (!cell) return undefined;
        // Of a cell merged over a column that stayed too, no more than its width went.
        const stayed = columns.find((one) => one.was !== undefined && one.is !== undefined && old[one.was] === cell);
        if (stayed) return own[stayed.is!];
        const copy = copies.get(cell) ?? struck(cell.cloneNode(true) as HTMLTableCellElement);
        copies.set(cell, copy);
        put.set(`${at}:${columnOf(cell)}`, copy);
        return copy;
      }));
    });
    const [drawn, own] = [was, is].map((table) => [...table.querySelectorAll<HTMLElement>(":scope > colgroup > col")]);
    columns.forEach((column, at) => {
      const wide = column.is === undefined ? drawn[column.was!] : undefined;
      if (!wide || !own.length) return;
      const copy = wide.cloneNode(true) as HTMLElement;
      copy.classList.add("edit-gone");
      const beside = columns.slice(at).find((one) => one.is !== undefined);
      if (beside && own[beside.is!]) own[beside.is!].before(copy);
      else own.at(-1)!.parentElement!.append(copy);
    });
  }
  // The rows that went, each after the one it stood under.
  const after = new Map<number, HTMLTableRowElement>();
  for (const at of [...taken.rows].sort((one, other) => one - other)) {
    if (!before[at]) continue;
    const row = struck(before[at].cloneNode(true) as HTMLTableRowElement);
    const own = cellsOf(row);
    // A column put in since has no cell in it.
    fill(row, withEmpty(columns.map((column) => (column.was === undefined ? undefined : own[column.was])), (column) => columns[column].was !== undefined));
    const above = rows.slice(0, at).filter((to) => to >= 0).at(-1) ?? -1;
    const beside = after.get(above) ?? now[above];
    if (beside) beside.after(row);
    else if (now[0]) now[0].before(row);
    else is.append(row);
    after.set(above, row);
    put.set(String(at), row);
  }
  mergeDown(is);
  return put;
}

/** Has the cells merged down over a row put back go over it, and those put back over the rows there now: as far as the cells under each, in their places, are merged into it. */
function mergeDown(table: HTMLTableElement): void {
  const rows = [...table.rows];
  const back = (one: Element) => one.classList.contains("edit-gone");
  const placed = rows.map((row) => new Map([...row.cells].map((cell) => [columnOf(cell), cell])));
  rows.forEach((row, at) => {
    for (const [column, cell] of placed[at]) {
      if (underAnother(cell)) {
        // One the cell above was never merged with is a cell of its own again.
        if (!back(row) || placed[at - 1]?.get(column)?.colSpan === cell.colSpan) continue;
        cell.style.display = "";
      }
      let end = at + 1;
      for (let under = placed[end]?.get(column); under && underAnother(under) && under.colSpan === cell.colSpan; under = placed[end]?.get(column)) end++;
      const over = rows.slice(at + 1, end).filter(back);
      if (cell.rowSpan === end - at || !(over.length || back(row) || back(cell))) continue;
      cell.rowSpan = end - at;
      for (const one of over) one.classList.add("edit-gone-under");
    }
  });
}
