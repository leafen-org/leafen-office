// What a key or a press does in a workbook, for who keeps what is entered in its cells and done to them (enteredCells.ts).
import { fieldEnter, imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { letters, place } from "./menus/smartChips";

const inSheet = (event: Event): boolean => event.target instanceof Element && event.target.matches(".office-stage canvas, .office-stage > input");
/** A letter typed, or put together, ends no cell; any other key, or a press, may. The engine takes it at its next frame. */
export const mayEnd = (event: Event): boolean =>
  event instanceof KeyboardEvent ? event.key !== "Process" && (event.key.length > 1 || event.ctrlKey || event.metaKey) : event.type === "pointerdown";
/** Enter and Tab, and with Shift, enter the cell typed in as the engine takes them; Alt+Enter breaks its line. */
export const enters = (event: Event): boolean =>
  event instanceof KeyboardEvent && (fieldEnter(event) || event.key === "Tab") && !event.altKey && !event.ctrlKey && !event.metaKey && !imeComposing(event);
/** A letter, or one put together, typed in the sheet: what begins a cell where none is being typed in. */
export const begins = (event: Event): boolean => inSheet(event) &&
  (event.type === "compositionend" || event.type === "input" || (event instanceof KeyboardEvent && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey));

/** Keys that by themselves do nothing, and those that with ⌘ or Ctrl held choose other cells, or change what is in them. */
const holds = /^(?:Control|Meta|Alt|AltGraph|Shift|CapsLock)$/u, goesOn = /^(?:Arrow.*|Home|End|Page.*|Enter|Tab|Backspace|Delete|Escape| |a)$/iu;
/**
 * What it may do beside typing: `looks`, give the cells chosen other ones, or clear them, by a shortcut or in the page's menus
 * and tools; or have `others` chosen. A shortcut the editor takes for itself is heard as its keys are let go of.
 */
export function mayDo(event: Event): "looks" | "others" | null {
  const key = event instanceof KeyboardEvent ? event : null, chord = Boolean(key && (key.ctrlKey || key.metaKey));
  if (event.type === "keyup") return chord || key?.key === "Meta" || key?.key === "Control" ? "looks" : null;
  if (key && holds.test(key.key)) return null;
  if (!inSheet(event)) return chord || event.type === "click" || key?.key === "Enter" || key?.key === " " ? "looks" : null;
  if (chord ? !goesOn.test(key!.key) : key && /^(?:Delete|Backspace)$/u.test(key.key)) return "looks";
  return mayEnd(event) ? "others" : null;
}

/** The keys that undo, and do again what was undone. */
export const stepsBack = (event: Event): boolean =>
  event instanceof KeyboardEvent && event.type === "keydown" && (event.ctrlKey || event.metaKey) && (/^[zy]$/iu.test(event.key) || /^Key[ZY]$/u.test(event.code));

/**
 * The cells passed over between one seen being typed in and where the keys went on to, when keys came faster than the
 * engine is looked at: of what is typed down a column, Enter by Enter, or along a row, Tab by Tab, the cells between, no
 * more than the keys that enter a cell heard meanwhile; none where the keys went elsewhere.
 */
export function passedOver(from: string, to: string | null, enters: number): string[] {
  if (!to || !/^[A-Z]+\d+$/u.test(from) || !/^[A-Z]+\d+$/u.test(to)) return [];
  const [c1, r1] = place(from), [c2, r2] = place(to);
  const between = c1 === c2 ? r2 - r1 - 1 : r1 === r2 ? c2 - c1 - 1 : -1;
  if (between < 1 || between >= enters) return [];
  return Array.from({ length: between }, (_, n) => (c1 === c2 ? `${letters(c1)}${r1 + n + 1}` : `${letters(c1 + n + 1)}${r1}`));
}
