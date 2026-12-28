// The shortcuts of the document, spreadsheet and presentation editors pressed while they still open (earlyKeys.ts).
import type { Kind } from "../engine";
import { earlyKeys } from "./earlyKeys";
import engineKeys from "./engine-keys.json";
import { foldKeys } from "./MenusFold";
import { sheetKeys, sheetMenus } from "./sheets";
import { slideMenus } from "./slides";
import { wordKeys, wordMenus } from "./word";

const engines = (kind: Kind) => () => [...engineKeys[kind].flatMap(({ keys }) => keys), ...(foldKeys ? [foldKeys] : [])];

/** Whether an editor of a kind will answer a shortcut pressed before it is there. */
export const answered: Record<Kind, (event: KeyboardEvent) => boolean> = {
  docx: earlyKeys(() => wordMenus, () => [...wordKeys.map(({ keys }) => keys), ...engines("docx")()]),
  xlsx: earlyKeys(() => sheetMenus, () => [...sheetKeys.map(({ keys }) => keys), ...engines("xlsx")()]),
  pptx: earlyKeys(() => slideMenus, engines("pptx")),
};
