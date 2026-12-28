// A Hangul file that is read by everyone, one who may edit it too, as the
// Hangul editor's page has it (HangulEditor.tsx): one whoever made it saved for
// distribution, as what an editor saves of it would hold nothing back, and one
// some of which can't be read, which a save would leave out (brokenHere.ts).
// What it says of that, and what someone who may edit the file still does with
// it from here: an earlier version made its newest again, and its pages given
// to the drive for those who may only see them.
import { hangulHeld, type HangulHeld } from "@leafen/shared-web/hangulShut";
import { heldSaid } from "@leafen/shared-web/officeReadingWords";
import { noteHeld } from "./heldBack";
import { t } from "./i18n";
import { pagesIfWanted, pagesOfHangul } from "./pages";
import { hangulFile } from "./read";
import { brokenSaid, isBroken, restoreRead } from "./brokenHere";
import type { DriveFacts, host } from "./wopi";

export type HeldReading = {
  /** What its maker holds back of it; undefined for one that is broken. */
  held?: HangulHeld;
  /** Why it is read, and what else is held back; "" where there is nothing to say to one who may only read it. */
  said: string;
  /** Restores a version, for one who may edit the file. */
  restore: ((version: string) => Promise<void>) | null;
  /** Gives the drive its pages where it wants them. */
  givePages: () => void;
};

/** How one is read some of which can't be, or nothing. */
export const brokenReading = (file: ReturnType<typeof host>, facts: DriveFacts): HeldReading =>
  ({ said: t(brokenSaid(facts)), restore: restoreRead(file, facts), givePages: () => undefined });

/** How a file is read that isn't to be changed here; null for any other. */
export async function heldReading(base: string, bytes: Uint8Array, file: ReturnType<typeof host>, facts: DriveFacts, language: string): Promise<HeldReading | null> {
  const held = noteHeld(hangulHeld(bytes));
  if (!held) {
    if (!(await isBroken(bytes))) return null;
    return brokenReading(file, facts);
  }
  const edits = facts.capabilities?.canEdit === true;
  return {
    held,
    said: await heldSaid(language, held, edits),
    restore: restoreRead(file, facts),
    givePages: () => {
      if (edits) void pagesIfWanted(file.id, async () => pagesOfHangul(await hangulFile(base, bytes))).catch(() => undefined);
    },
  };
}
