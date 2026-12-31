// What the spreadsheet's engine refuses of the keys and presses it takes itself, said as what the menus couldn't do is:
// its package closes the window it says it in, in English, and tells why by a name (the package's engine-refuses.js).
import { useEffect } from "react";
import type { MessageKey } from "./i18n";

const words: Record<string, MessageKey> = {
  protected: "menu.protectedSheet", workbook: "refuses.workbook", array: "refuses.array", arrayInTable: "refuses.arrayInTable", name: "refuses.name",
  nameTaken: "refuses.nameTaken", cutSize: "refuses.cutSize", cutHidden: "refuses.cutHidden", cutInside: "refuses.cutInside", merged: "refuses.merged",
  pushedOff: "refuses.pushedOff", tableShift: "refuses.tableShift", several: "refuses.several", tooLarge: "refuses.tooLarge", longFormula: "refuses.longFormula",
  sheetBlank: "refuses.sheetBlank", sheetLong: "refuses.sheetLong", sheetSigns: "refuses.sheetSigns", sheetQuotes: "refuses.sheetQuotes", sheetReserved: "refuses.sheetReserved",
};
/** That a document's check of the spelling left words out, the package tells too (its spelling.js): the check's own card says it here (SpellingCard.tsx). */
const saidThere = "unchecked";

/** Has `tell` say what the engine of `control` refuses; a package before it leaves the engine its own window. */
export function useEngineRefuses(control: object | null, tell: (words: MessageKey) => void): void {
  useEffect(() => (control as { refuses?: (told: (why: string) => void) => () => void } | null)?.refuses?.((why) => why !== saidThere && tell(words[why] ?? "menu.notHere")), [control, tell]);
}
