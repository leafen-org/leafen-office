// The shortcuts of the document, spreadsheet and presentation editors, by the lines of their menus and their engines' lists
// (the Keyboard shortcuts window's): pressed while they still open (earlyKeys.ts), and once a file is edited.
import type { Kind } from "../engine";
import { earlyKeys, keysBy } from "./earlyKeys";
import engineKeys from "./engine-keys.json";
import { keptByBrowser, pressed } from "./keys";
import { foldKeys } from "./MenusFold";
import { sheetKeys, sheetMenus } from "./sheets";
import { slideMenus } from "./slides";
import { wordKeys, wordMenus } from "./word";

const engines = (kind: Kind) => () => [...engineKeys[kind].flatMap(({ keys }) => keys), ...(foldKeys ? [foldKeys] : [])];

const own: Record<Kind, () => string[]> = {
  docx: keysBy(() => wordMenus, () => [...wordKeys.map(({ keys }) => keys), ...engines("docx")()]),
  // Go to by F5 too, which the spreadsheet's engine knows and doesn't list.
  xlsx: keysBy(() => sheetMenus, () => [...sheetKeys.map(({ keys }) => keys), "F5", ...engines("xlsx")()]),
  pptx: keysBy(() => slideMenus, engines("pptx")),
};

/** Whether an editor of a kind will answer a shortcut pressed before it is there. */
export const answered: Record<Kind, (event: KeyboardEvent) => boolean> = { docx: earlyKeys(own.docx), xlsx: earlyKeys(own.xlsx), pptx: earlyKeys(own.pptx) };

/** Whether a press is a shortcut of the editor of a file of this kind, which it answers with the file open: none that no page in a tab has, though an engine knows it. */
export const isEditors = (kind: Kind, event: KeyboardEvent): boolean => own[kind]().some((keys) => pressed(keys, event) && !keptByBrowser(keys));
