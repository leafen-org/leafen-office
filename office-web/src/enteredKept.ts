// The cells entered in a workbook that wait on this device (enteredCells.ts), as they lie here: a file's in its place, over
// the version of it they were entered on; and beside that (shared-web keptAside.ts) those of a page before, which the one
// after it couldn't read as it opened the file. They go in as the file is next opened, those in its place first.
import { newId } from "@leafen/shared-web/offlineMade";
import { asideOf, ENTERED_CELLS, fileOfEntry } from "@leafen/shared-web/keptAside";
import { changeWrittenEntries, readWrittenAnswered, writtenEntries } from "@leafen/shared-web/writtenHere";
import { notInSave, type Round } from "./bookSteps";
import type { Look } from "./cellLooks";
import type { Cell } from "./enteredCell";

/**
 * `over`: the version they were entered on; "" the one the file opens with next, where that couldn't be told (enteredIn).
 * `looks`: what was done to the looks of cells since, entered or not (cellLooks.ts).
 * `steps`: where something else was done to the workbook since, all of it in its order (bookSteps.ts), and `cells` none.
 * `page`: the one that kept them, `unread` where this device didn't answer it what was here before.
 */
export type Kept = { over: string; cells: Cell[]; looks?: Look[]; steps?: Round[]; page?: string; unread?: boolean };
/** What was done to a workbook, as it is kept: none but the last has a step after it. */
export const roundsOf = ({ steps, cells, looks }: Kept): Round[] => (steps?.length ? steps : [{ cells, looks }]);
export const ofRounds = (kept: Omit<Kept, "cells" | "looks" | "steps">, rounds: Round[]): Kept =>
  rounds.length > 1 ? { ...kept, cells: [], steps: rounds } : { ...kept, cells: rounds[0]?.cells ?? [], ...(rounds[0]?.looks?.length && { looks: rounds[0].looks }) };
/** A save by its name, with those of other pages it has in it. */
export type Went = { save: string; unheard?: readonly string[] };
/** What of it went nowhere yet, where a save of it has some of the steps in it: done again, they would be done twice. */
const since = ({ cells: _, looks: __, steps, ...kept }: Kept, went: Went): Kept => ofRounds(kept, notInSave(steps!, went));
/** This page, as what it keeps says. */
export const PAGE = newId();
/** Each file's cells, by its ID, under the person. */
export const NAME = ENTERED_CELLS;
/** The files whose cells wait here for their next opening. */
export const filesWithCells = async (user: string): Promise<string[]> => [...new Set((await writtenEntries(NAME, user)).map(fileOfEntry))];
/** Where those of a file's wait beside the ones in its place. */
const besideOf = async (user: string, fileId: string) => (await writtenEntries(NAME, user)).filter((entry) => entry !== fileId && fileOfEntry(entry) === fileId);
/** Lets go of the cells kept of a file the person can no longer reach: what they were is in a copy of their own (fileFate.tsx). */
export const forgetEntered = (user: string, fileId: string) => changeWrittenEntries<Kept>(NAME, user, [fileId], (all) => void delete all[fileId]);

/** Whether cells entered in the file wait here for its next opening. */
export const enteredLeft = async (user: string, fileId: string): Promise<boolean> => (await filesWithCells(user)).includes(fileId);

/** What was left of the file here over a version `went` to the drive, as a newer one: the cells entered after it are over that. */
export const enteredOver = (user: string, fileId: string, was: string, over: string, went: Went) =>
  changeWrittenEntries<Kept>(NAME, user, [fileId], (all) => void (all[fileId]?.over === was && (all[fileId] = { ...(all[fileId].steps ? since(all[fileId], went) : all[fileId]), over })));
/**
 * Or in a copy, `over` that one's, "" where the drive didn't say: they are the copy's then, and go in as it opens. Of what
 * was left `beside` a later page's, those beside that page's.
 */
export async function enteredIn(user: string, fileId: string, was: string, copy: string, over: string, went: Went, beside = false): Promise<void> {
  const from = beside ? await besideOf(user, fileId) : [fileId];
  await changeWrittenEntries<Kept>(NAME, user, [...from, copy], (all) => {
    const entry = from.find((one) => all[one]?.over === was);
    if (!entry) return;
    all[copy] = { ...(all[entry].steps ? since(all[entry], went) : all[entry]), over };
    delete all[entry];
  });
}

/** Those of the file to go in as it opens: undefined where there are none, null where this device didn't answer. */
export async function toGoIn(user: string, fileId: string): Promise<Kept | undefined | null> {
  const read = await readWrittenAnswered<Kept>(NAME, user, [fileId]);
  if (!read) return null;
  if (read[fileId]) return read[fileId];
  const [entry] = await besideOf(user, fileId);
  if (!entry) return undefined;
  let taken: Kept | undefined;
  await changeWrittenEntries<Kept>(NAME, user, [entry, fileId], (all) => {
    if (!all[entry] || all[fileId]) return;
    taken = all[fileId] = all[entry];
    delete all[entry];
  });
  return taken;
}

/** Puts these, as they are by then, in the file's place, or none, those of its `others` going: `unread` where this device didn't answer what was there before. */
export const keepCells = (user: string, fileId: string, now: () => Kept | null, others: string[], unread: boolean, gone: () => boolean): Promise<boolean> =>
  changeWrittenEntries<Kept>(NAME, user, [fileId, ...others], (all) => {
    if (gone()) return;
    const kept = now();
    for (const other of others) delete all[other];
    const aside = asideOf(NAME, fileId, all[fileId], { page: PAGE, unread });
    if (aside) all[aside] = all[fileId];
    if (kept) all[fileId] = kept;
    else delete all[fileId];
  });
