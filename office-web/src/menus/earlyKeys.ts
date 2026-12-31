// The shortcuts an editor answers, pressed while it still opens its file: kept, and done in their turn once it and its
// menus are there (shared-web keptKeys.js). Left to the browser, ⌘P printed the page as it stood; let through to an engine
// that was there a moment before the menus, it printed at once where they ask how. Only what the editor will answer is kept,
// as its menus and its engine's list say (the Keyboard shortcuts window's): the browser's own — a tab, a reload, the page's
// zoom — go on, and so do copying and pasting, which a browser does only as the keys are pressed.
import { linesOf, type Line, type Menu } from "./types";
import { nowhere } from "./here";
import { onMac, pressed } from "./keys";
import { whoseKey } from "./whoseKeys";

/** The page's own beside its menus' lines (useMenus.tsx, ContextMenu.tsx, MenusFold.tsx): finding, a link, undoing, the menus' search and the right button's menu. */
export const beside = ["Mod+F", "Mod+K", "Mod+Z", "Mod+Y", "Mod+Shift+Z", "Alt+/", "Mod+Shift+\\", "Shift+F10"];
/** Copying, cutting and pasting: the browser hands what is on the clipboard over only as the keys are pressed. */
const clipboard = ["Mod+C", "Mod+X", "Mod+V", "Mod+Shift+V", "Mod+Insert", "Shift+Insert", "Shift+Delete"];

/** The browser's: a new page or window, the address, reading the page again, its zoom and the tabs by their number. */
const browsers = ({ code, key, altKey, shiftKey, ctrlKey, metaKey }: KeyboardEvent): boolean =>
  altKey ? false : ctrlKey || metaKey ? /^(?:Key[RTWNL]|Equal)$/u.test(code) || (!shiftKey && /^(?:Minus|Digit\d)$/u.test(code)) : key === "F5" || key === "F11";

/** The shortcuts of the lines, those of the lines under them too. */
const keysOf = (lines: Line[]): string[] =>
  lines.flatMap((line) => (line === "line" ? [] : [line.keys, line.alsoKeys, ...keysOf(linesOf(line.sub, nowhere))].filter((keys) => keys !== undefined)));

/** Whether a shortcut has a key held with it, or is one of a keyboard's own: what is typed is none. */
const held = (keys: string) => /(?:Mod|Cmd|Ctrl|Alt)\+/u.test(keys) || /(?:^|\+)F\d+$/u.test(keys);

/** The shortcuts of an editor: those of the lines of its `menus`, and `more` it has beside them. Both are asked for once, as the first is pressed. */
export function keysBy(menus: () => Menu[], more: () => string[] = () => []): () => string[] {
  let all: string[] | null = null;
  return () => (all ??= [...menus().flatMap(({ lines }) => keysOf(lines)), ...more()]);
}

/** Tells a press the editor will answer, by its shortcuts (`own`). */
export function earlyKeys(own: () => string[]): (event: KeyboardEvent) => boolean {
  let all: string[] | null = null;
  return (event) => {
    if (!(event.metaKey || event.ctrlKey || event.altKey || /^F\d+$/u.test(event.key))) return false;
    // Where AltGr writes, it comes as Ctrl and Alt held.
    if (!onMac && event.getModifierState("AltGraph")) return false;
    if (browsers(event) || clipboard.some((keys) => pressed(keys, event))) return false;
    // On a Mac ⌥ with a letter writes one, but for the menus' search.
    if (onMac && event.altKey && !event.metaKey && !event.ctrlKey && event.key.length === 1) return pressed("Alt+/", event) && whoseKey(event) === "file";
    // A shortcut of two presses, one after the other, is kept as both.
    all ??= [...beside, ...own()].flatMap((keys) => keys.split(" ")).filter(held);
    return all.some((keys) => pressed(keys, event)) && whoseKey(event) === "file";
  };
}
