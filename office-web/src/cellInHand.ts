// Whether words were just written in a sheet's cell. The spreadsheet tells what is in a cell being typed in only as it
// draws, a frame after the key: a page left within it would be let go of as if all were saved (saves.ts `unwritten`).

/** What the engine tells of what is on: the cell being typed in, if one is; a text box, or a window of its own. */
export type Told = { editor?: { cell?: string; input?: string } | null; mode?: string; selectedObject?: unknown; dialog?: unknown } | null;

/** Keys that change nothing by themselves, and those that leave a cell being typed in open. */
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Process"]);
const staysOpen = new Set(["Backspace", "Delete"]);

export type CellInHand = {
  /** A key, a press or a letter of the person's: `letter` where it writes one in the sheet. */
  heard: (event: Event, letter: boolean) => void;
  /** What the engine told, asked with so much heard (`strokes`). */
  told: (seen: Told, strokes: number) => void;
  strokes: () => number;
  /** Whether letters were written in the sheet that the engine hasn't told of yet, or has in a cell still open. */
  hasLetters: () => boolean;
  /** Whether a text box over the sheet was last seen being typed in: the engine says none of its words. */
  inBox: () => boolean;
};

export function cellInHand(): CellInHand {
  // Letters written since a key or a press that may have ended the cell; and whether what is written goes elsewhere: a
  // text box over the sheet, a window of the engine's own.
  let letters = false, elsewhere = false, box = false, strokes = 0;
  return {
    heard: (event, letter) => {
      strokes++;
      // Pressed elsewhere on the page, the cell stays open.
      if (event.type === "pointerdown" && !(event.target instanceof Element && event.target.closest(".office-stage"))) return;
      if (letter) letters = true;
      else if (!(event instanceof KeyboardEvent && (modifiers.has(event.key) || staysOpen.has(event.key)))) letters = false;
    },
    told: (seen, asked) => {
      if (asked !== strokes) return;
      box = !seen?.editor && Boolean(seen?.selectedObject && seen.mode && seen.mode !== "Ready");
      elsewhere = box || (!seen?.editor && Boolean(seen?.dialog));
      // With all its words taken out again nothing is to be kept of it: what the cell held before stays.
      if (!seen?.editor?.input) letters = false;
    },
    strokes: () => strokes,
    hasLetters: () => letters && !elsewhere,
    inBox: () => box,
  };
}
