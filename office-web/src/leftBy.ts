// How a file open in an editor is kept at the moment its page may go: whole (atOnce.ts), a workbook's cells beside it
// (enteredCells.ts).
import { landsLate, type EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import type { AtOnce } from "./atOnce";
import type { EnteredCells } from "./enteredCells";

/**
 * What keeps the file as it is at the moment its page may be left, told whether it is known to have changed: whole, as
 * `now` has it from the engine (atOnce.ts), by `keep`, a workbook's cells beside it, or alone where the drive has all
 * else (`inDrive`) or it isn't to be had.
 * Nothing under the person's hands is ended by it, as they may stay. The words of a text box over a sheet the engine
 * gives in a save alone that ends it: they are kept once the page does go, in place of what was kept as it was asked.
 * What it answers tells, from then on, whether all that was changed is on this device or in the drive, sure to be there
 * though the page went that moment.
 */
export function leftBy(now: AtOnce["now"], keep: (bytes: Uint8Array, beside?: EntryAtOnce[]) => boolean, inDrive: () => Uint8Array | undefined,
  changed: () => void, trying: () => boolean, entered?: EnteredCells): (sure: boolean) => () => boolean {
  let isKept = () => true;
  const give = (bytes: Uint8Array | null, clean: boolean): void => {
    const own = bytes !== inDrive() && bytes;
    if (own || !entered) changed();
    if (own && keep(own, entered && [entered.whole()])) {
      entered?.wentWhole();
      isKept = () => !landsLate();
      return;
    }
    const kept = entered ? entered.atOnce(clean) : Boolean(bytes) && !own;
    isKept = () => kept;
  };
  entered?.goes(() => !trying() && entered.inBox() && now(true, give, { ends: true }));
  return (sure) => {
    isKept = () => true;
    if (!trying()) {
      now(sure, give, { late: entered?.meanwhile });
      void entered?.asked();
    }
    return () => isKept();
  };
}
