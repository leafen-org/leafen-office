// The keys that turn to a workbook's next sheet and the one before. Excel's own, Ctrl+PageDown, the browser keeps for
// its tabs; the engine takes them with ⌘ or Ctrl and Shift too, which come to the page. Beside those ⌥↓ and ⌥↑, for a
// keyboard with no Page Down on it, as a laptop's: Excel opens a cell's list by ⌥↓ and closes it by ⌥↑, so in a cell
// that has one they do that still.
import { drawn } from "../composing";
import type { MessageKey } from "../i18n";
import { giveBack, givenBack } from "../held";
import { onMac } from "./keys";
import { spanOf } from "./sheetPlaces";
import { quietly, type Do, type Doing, type OwnKeys } from "./types";

type Book = { activeCell?: string; activeSheet: number; sheets: { autofilter?: string | null; tables?: { range: string }[] }[] } | null;

/** Whether the cell the person is at opens a list: its column's filter, where it heads one, or what may be put in it. */
async function opensList(doing: Doing): Promise<boolean> {
  const ask = quietly(doing);
  const book = (await ask("document.inspect").catch(() => null)) as Book;
  const cell = book?.activeCell, sheet = book?.sheets[book.activeSheet];
  if (!cell || !sheet) return false;
  const at = spanOf(cell);
  const heads = [sheet.autofilter, ...(sheet.tables ?? []).map(({ range }) => range)].some((range) => {
    if (!range) return false;
    const { rows, columns } = spanOf(range);
    return rows[0] === at.rows[0] && columns[0] <= at.columns[0] && at.columns[0] <= columns[1];
  });
  return heads || ask("data.validationList", { cell }).then(() => true, () => false);
}

/** Whether the list ⌥↓ opened is open still: nothing was pressed since. */
let open = false;
const modifiers = new Set(["Alt", "Control", "Meta", "Shift"]);
function opened(): void {
  open = true;
  const done = new AbortController();
  const shut = (event: Event) => {
    if (givenBack(event) || (event instanceof KeyboardEvent && modifiers.has(event.key))) return;
    open = false;
    done.abort();
  };
  for (const kind of ["keydown", "pointerdown"]) window.addEventListener(kind, shut, { capture: true, signal: done.signal });
}

/**
 * The engine's own keys, given to it: it knows itself where they do nothing, as with a list or a window of its own open.
 * What is typed next waits till it has drawn: of a key and the letters after it in one frame it wrote the letters first.
 */
const give = (key: string, keyCode: number, held: KeyboardEventInit = {}): Promise<void> => {
  giveBack(document.querySelector(".office-stage canvas"), { key, code: key, keyCode, ...held });
  return drawn();
};
const turning: KeyboardEventInit = { shiftKey: true, ...(onMac ? { metaKey: true } : { ctrlKey: true }) };

const nextOrList: Do = async (doing) => {
  const writing = (await doing.keysTo?.()) === "writing";
  if (!writing && !(await opensList(doing))) return give("PageDown", 34, turning);
  if (!writing) opened();
  return give("ArrowDown", 40, { altKey: true });
};
const previousOrShut: Do = async (doing) => {
  if (open) return ((open = false), give("Escape", 27));
  return (await doing.keysTo?.()) === "writing" ? give("ArrowUp", 38, { altKey: true }) : give("PageUp", 33, turning);
};

/** The keys go to the sheet, not to a button of the page's, which opens its list by ⌥↓, nor to a cell being written in. */
const onSheet: OwnKeys["when"] = (here, now) => {
  const on = document.activeElement;
  return !(now?.boxed ?? here.boxed) && (!on || on === document.body || Boolean(on.closest(".office-stage")));
};
export const sheetTurnKeys: OwnKeys[] = [
  { keys: "Alt+Down", do: nextOrList, when: onSheet, waits: true },
  { keys: "Alt+Up", do: previousOrShut, when: onSheet, waits: true },
];

/** As the Keyboard shortcuts window lists them, with the keys that go about a file. */
export const sheetTurnRows: { label: MessageKey; keys: string }[] = [
  { label: "keys.nextSheet", keys: "Mod+Shift+PageDown" }, { label: "keys.nextSheet", keys: "Alt+Down" },
  { label: "keys.previousSheet", keys: "Mod+Shift+PageUp" }, { label: "keys.previousSheet", keys: "Alt+Up" },
];
