// What the spreadsheet refuses by itself — a letter in a protected sheet, a part of an array written over, a name that
// is none in the name box, cells cut and pasted over an area of another size — it says in a window of its own, under its
// own name and in English whatever language the rest of it is in. The window is closed as it opens, by the Enter its OK
// takes: closed by the engine's command, it left the keys nowhere, an arrow and an Escape too. The page is told why by a
// name (refusedAs), which it says in the person's language with what else it couldn't do. A line it has no name for stays
// in the engine's window: better read in English than not told. What the page's own commands are refused comes as their
// error, and never here.
import { keysWait, tellNow } from "./keys-held.js";
import { drawAtOnce } from "./late-keys.js";

const reasons = [
  ["protected", /^The cell (?:or chart )?you.re trying to change is on a protected sheet\.$/u],
  ["workbook", /^The workbook is protected and cannot be changed\.$/u],
  ["array", /^You can.t change part of an array\.$/u],
  ["arrayInTable", /^Multi-cell array formulas aren.t allowed in tables\.$/u],
  ["name", /^(?:The name that you entered is not valid|Reference isn.t valid|The reference isn.t valid)\.$/u],
  ["nameTaken", /^(?:The name entered already exists\. Enter a unique name|That name is already taken)\.$/u],
  ["cutSize", /^The cut cells and the paste area aren.t the same size and shape\b/u],
  ["cutHidden", /^The cut area can.t be pasted into rows the filter hides\.$/u],
  ["cutInside", /^The cut rows or columns can.t be inserted inside themselves\.$/u],
  ["merged", /^To do this, all the merged cells need to be the same size\.$/u],
  ["pushedOff", /^To prevent possible loss of data, (?:cells can.t be pushed off the end of|columns cannot be shifted off of) the worksheet\.$/u],
  ["tableShift", /^This operation isn.t allowed: it would shift cells in a table on your worksheet\.$/u],
  ["several", /^This action won.t work on multiple selections\.$/u],
  ["tooLarge", /^(?:That selection is too large to fill|The fill is too large)\.$/u],
  ["longFormula", /^The formula is too long\.$/u],
];

/** What the engine's message refuses, by a name of these; null for a line that has none. */
export const refusedAs = (text) => reasons.find(([, line]) => line.test(String(text ?? "").trim()))?.[0] ?? null;

/** What a page says that has no word for a refusal, as one before these does. */
export const refusedWords = { en: { other: "This can’t be done here." }, ko: { other: "지금 선택한 곳에서는 할 수 없습니다." } };

/** Presses the window's OK, what is typed meanwhile waiting for it (keys-held.js); answers whether it closed. */
async function pressOk(control, canvas) {
  for (const kind of ["keydown", "keyup"]) {
    tellNow(canvas, new KeyboardEvent(kind, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
  }
  drawAtOnce();
  return !(await control.uiInspect()).message;
}

/** Has `control` tell what its engine, drawn on `canvas`, refuses by itself: `control.refuses(told)` calls `told(why)` in place of the engine's window, and answers what stops it. Called once it tells what it shows (engine-shows.js). */
export function tellRefused(control, canvas) {
  const heard = new Set();
  let stop = null, closing = false;
  const look = async ({ message }) => {
    const why = message && refusedAs(message.text);
    if (!why || closing) return;
    closing = true;
    // One that isn't closed says so itself.
    const closed = await keysWait(pressOk(control, canvas)).catch(() => false);
    closing = false;
    if (closed) for (const told of [...heard]) told(why);
  };
  control.refuses = (told) => {
    heard.add(told);
    stop ??= control.shows(look);
    return () => {
      heard.delete(told);
      if (heard.size) return;
      stop?.();
      stop = null;
    };
  };
}
