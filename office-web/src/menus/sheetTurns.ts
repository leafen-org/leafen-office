// The keys that turn to a workbook's next sheet and the one before. Excel's own, Ctrl+PageDown, the browser keeps for
// its tabs; the engine takes them with ⌘ or Ctrl and Shift too, which come to the page. Beside those ⌥↓ and ⌥↑, for a
// keyboard with no Page Down on it, as a laptop's: Excel opens a cell's list by ⌥↓ and closes it by ⌥↑, so in a cell
// that has one they do that still.
import { drawn } from "../composing";
import type { MessageKey } from "../i18n";
import { giveBack, givenBack } from "../held";
import { onMac } from "./keys";
import type { FilteredSheet } from "./filterBox/arrows";
import { spanOf } from "./sheetPlaces";
import { quietly, type Do, type Doing, type Here, type OwnKeys } from "./types";

type Book = { activeCell?: string; activeSheet: number; sheets: { autofilter?: string | null; tables?: { range: string }[] }[] } | null;

/** Whether a cell heads a column of one of these filters. */
const heads = (cell: string, filters: (string | null | undefined)[]): boolean => {
  const at = spanOf(cell);
  return filters.some((range) => {
    if (!range) return false;
    const { rows, columns } = spanOf(range);
    return rows[0] === at.rows[0] && columns[0] <= at.columns[0] && at.columns[0] <= columns[1];
  });
};
const seenAtHeading = (here: Here): boolean => {
  const { activeCell, filters } = here.view as { activeCell?: string; filters?: FilteredSheet };
  return Boolean(activeCell && filters && heads(activeCell, filters.filtered.map(({ range }) => range)));
};
/** Where the person is, no cell being written in: the cell, and whether it heads a column that is filtered. */
async function cellAt(doing: Doing): Promise<{ cell: string; heading: boolean } | null> {
  if ((await doing.keysTo?.()) === "writing") return null;
  const book = (await quietly(doing)("document.inspect").catch(() => null)) as Book;
  const cell = book?.activeCell, sheet = book?.sheets[book.activeSheet];
  return cell && sheet ? { cell, heading: heads(cell, [sheet.autofilter, ...(sheet.tables ?? []).map(({ range }) => range)]) } : null;
}

/** Whether the list ⌥↓ opened is open still: nothing was pressed since. */
let open = false;
const modifiers = new Set(["Alt", "Control", "Meta", "Shift"]);
/** How many keys and presses came so far, when the last did, and how long after the one before it. */
let came = 0, cameAt = 0, rested = 0;
// The menus are read where no window is too, for the commands they reach.
if (typeof window !== "undefined") {
  for (const kind of ["keydown", "pointerdown"]) window.addEventListener(kind, (event) => {
    if (event instanceof KeyboardEvent && modifiers.has(event.key)) return;
    came += 1;
    rested = event.timeStamp - cameAt;
    cameAt = event.timeStamp;
  }, true);
}
/** Rested this long, where the person was seen last is where they are. */
const seenAfter = 500;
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
export const give = (key: string, keyCode: number, held: KeyboardEventInit = {}): Promise<void> => {
  giveBack(document.querySelector(".office-stage canvas"), { key, code: key, keyCode, ...held });
  return drawn();
};
const turning: KeyboardEventInit = { shiftKey: true, ...(onMac ? { metaKey: true } : { ctrlKey: true }) };

type Place = Awaited<ReturnType<typeof cellAt>>;
const headed = (asked: Promise<Place>) => asked.then((at) => (at?.heading ? at.cell : null));
/** The sheet turned, or the list opened that the engine has there: a filter's own too. */
const byEngine = async (doing: Doing, asked: Promise<Place>): Promise<void> => {
  const at = await asked;
  if (at) {
    const list = at.heading || (await quietly(doing)("data.validationList", { cell: at.cell }).then(() => true, () => false));
    if (!list) return give("PageDown", 34, turning);
    opened();
  }
  return give("ArrowDown", 40, { altKey: true });
};
/** A filter's box is the page's, and has what is typed from the key on, where the person is seen to be at a heading. */
const filterBox: Do = (doing) => {
  const asked = cellAt(doing);
  return doing.filterBox ? doing.filterBox(headed(asked), () => byEngine(doing, asked)) : byEngine(doing, asked);
};
/** Known only by now to be at one, with something typed since, that is on its way to the engine and would write over the heading: the engine's box has it. */
const nextOrList: Do = async (doing) => {
  const since = came, asked = cellAt(doing);
  return doing.filterBox && (await headed(asked)) !== null && came === since ? doing.filterBox(headed(asked), () => byEngine(doing, asked)) : byEngine(doing, asked);
};
const previousOrShut: Do = async (doing) => {
  if (open) return ((open = false), give("Escape", 27));
  return (await doing.keysTo?.()) === "writing" ? give("ArrowUp", 38, { altKey: true }) : give("PageUp", 33, turning);
};

/** The keys go to the sheet, not to a button of the page's, which opens its list by ⌥↓, nor to a cell being written in. */
export const onSheet: NonNullable<OwnKeys["when"]> = (here, now) => {
  const on = document.activeElement;
  return !(now?.boxed ?? here.boxed) && (!on || on === document.body || Boolean(on.closest(".office-stage")));
};
export const sheetTurnKeys: OwnKeys[] = [
  { keys: "Alt+Down", do: filterBox, when: (here, now) => onSheet(here, now) && rested > seenAfter && seenAtHeading(here), waits: true, opens: true },
  { keys: "Alt+Down", do: nextOrList, when: onSheet, waits: true },
  { keys: "Alt+Up", do: previousOrShut, when: onSheet, waits: true },
];

/** As the Keyboard shortcuts window lists them, with the keys that go about a file. */
export const sheetTurnRows: { label: MessageKey; keys: string }[] = [
  { label: "keys.nextSheet", keys: "Mod+Shift+PageDown" }, { label: "keys.nextSheet", keys: "Alt+Down" },
  { label: "keys.previousSheet", keys: "Mod+Shift+PageUp" }, { label: "keys.previousSheet", keys: "Alt+Up" },
];
