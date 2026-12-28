// The cells kept on this device that could go in nowhere as their file opened again (enteredCells.ts): their sheet was
// deleted or named otherwise by someone meanwhile, or they were locked. They were let go of with those that went in, and
// nothing said so. They are kept by themselves, over every opening of the file, and shown above the sheet with where
// they were (LeftOut.tsx), to be copied, till the person puts them away.
import { changeWrittenEntries, readWrittenEntry } from "@leafen/shared-web/writtenHere";
import type { Cell } from "./enteredCell";
import { place } from "./menus/smartChips";

/** Each file's, by its ID, under the person. */
const NAME = "leafen-office-cells-left-out";
type Hears = (cells: Cell[]) => void;
const shown = new Map<string, Set<Hears>>();
const whose = (user: string, fileId: string) => `${user}:${fileId}`;

/** Keeps cells of a file so, each in place of what was kept of it before, and has them shown: with no room for them on this device, only shown. */
export async function keepLeftOut(user: string, fileId: string, cells: Cell[]): Promise<void> {
  let all = cells;
  await changeWrittenEntries<Cell[]>(NAME, user, [fileId], (kept) => {
    const before = (kept[fileId] ?? []).filter((one) => !cells.some(({ sheet, cell }) => sheet === one.sheet && cell === one.cell));
    all = kept[fileId] = [...before, ...cells];
  });
  shown.get(whose(user, fileId))?.forEach((hears) => hears(all));
}

/** Tells which are kept of a file, now and as more are; answers how to stop. */
export function followLeftOut(user: string, fileId: string, hears: Hears): () => void {
  const key = whose(user, fileId), all = shown.get(key) ?? new Set<Hears>();
  let told = false;
  const tell: Hears = (cells) => ((told = true), hears(cells));
  shown.set(key, all.add(tell));
  void readWrittenEntry<Cell[]>(NAME, user, fileId).then((cells) => !told && all.has(tell) && hears(Array.isArray(cells) ? cells : []), () => undefined);
  return () => void all.delete(tell);
}

/** The person has put them away. */
export const letGoLeftOut = (user: string, fileId: string) => changeWrittenEntries<Cell[]>(NAME, user, [fileId], (kept) => void delete kept[fileId]);

/** What a cell held, as the sheet showed it. */
export const wordsOf = ({ input, text }: Cell): string => text ?? input;

/** The cells' words as a sheet takes them pasted: those of a row side by side, a sheet's rows below one another. */
export function asCopied(cells: Cell[]): string {
  const rows = new Map<string, { column: number; words: string }[]>();
  const placed = cells.map((cell) => ({ cell, at: place(cell.cell) })).sort((one, other) => one.at[1] - other.at[1]);
  for (const sheet of new Set(cells.map((cell) => cell.sheet))) {
    for (const { cell, at: [column, row] } of placed) {
      if (cell.sheet !== sheet) continue;
      const key = `${sheet}\n${row}`, words = wordsOf(cell);
      rows.set(key, [...(rows.get(key) ?? []), { column, words: cells.length > 1 && /[\t\n"]/u.test(words) ? `"${words.replaceAll('"', '""')}"` : words }]);
    }
  }
  return [...rows.values()].map((row) => row.sort((one, other) => one.column - other.column).map(({ words }) => words).join("\t")).join("\n");
}
