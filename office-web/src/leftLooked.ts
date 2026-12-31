// Whether a save kept on this device would take something of its file with it that the person is to be asked about first
// (savesAsked.ts). An editor tells that by what its engine wrote of the file untouched. What it had at the moment its
// page was left is kept without: no more is done of a page by then. So it is told here, by the file as the drive has it,
// before it goes over that (leftSaves.ts). Only a workbook's cells formatted in part of their text are lost so.
import { engineBase } from "./packages";
import type { ToAsk } from "./savesAsked";
import { entriesOf, partPieces } from "./zip";
import type { Kept } from "./engine";

type KeepParts = { keepParts: (file: { ext: "xlsx"; original: Uint8Array }) => { seen: (bytes: Uint8Array) => void; keep: (bytes: Uint8Array) => Promise<Kept> } };

/** The parts of a workbook a cell's text is in. */
const withTexts = /^xl\/(?:worksheets\/)?(?!workbook|styles|comments)[^/]+\.xml$/u;
/** What says that a run of a text has a look of its own, which nothing else in those parts does. */
const look = "rPr";

/** Whether what is kept of a file of that name is a workbook's: by its parts, or its name where a password keeps it shut. */
export function isWorkbook(bytes: Uint8Array, name: string): boolean {
  const parts = entriesOf(bytes);
  return parts ? parts.some((part) => part.name.startsWith("xl/")) : /\.xls[xm]$/iu.test(name);
}

/** Whether a workbook has a cell formatted in part of its text: true of one that can't be read. */
export async function formattedInPart(bytes: Uint8Array): Promise<boolean> {
  const letters = new TextDecoder("latin1");
  try {
    for (const entry of entriesOf(bytes)!) {
      if (!withTexts.test(entry.name)) continue;
      let found = false, before = "";
      await partPieces(bytes, entry, (piece) => {
        const text = before + letters.decode(piece);
        found = text.includes(look);
        before = text.slice(1 - look.length);
        return found;
      });
      if (found) return true;
    }
    return false;
  } catch {
    return true;
  }
}

/** What `kept` would lose of `file` that its person is to be asked about, null for nothing. */
export async function lostOver(file: Uint8Array, kept: Uint8Array): Promise<ToAsk | null> {
  if (!(await formattedInPart(file))) return null;
  const { keepParts } = (await import(/* @vite-ignore */ `${await engineBase()}keep-parts.js`)) as KeepParts;
  const parts = keepParts({ ext: "xlsx", original: file });
  // In place of the engine's save of the file untouched, the file itself: what is kept is told by its cells' texts and the looks of those.
  parts.seen(file);
  const { lost, judged } = await parts.keep(kept);
  return lost.length || !judged ? { lost, judged } : null;
}
