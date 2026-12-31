// A press on a sheet while something is written in it, a cell or a shape's words. By a cell pressed with the left button
// the engine enters what is written, or puts the cell in a formula that takes one next. By any other press it chose what
// was pressed, but left what was being written open and took the keys from it: what was typed next went nowhere till a
// cell was pressed.
//
// So it was by the letters of the columns, the numbers of the rows and the corner between them, and by the button for a
// new sheet: what is written is entered then too, the person having gone on to something else (entersLeft). Where nothing
// else was chosen, by a bar the sheet is scrolled by say, it is written on (formula-over-sheets.js).
//
// And so it was by the right button wherever that was pressed, and no menu came.
// A press of the left button there does what the person means: it enters what is written and chooses what is pressed, or
// puts the cell in a formula that takes one next. So the engine has that first, and then the right button's, which brings
// the menu of what is chosen by then. Where something is still written after it — the cell went into the formula, the
// press was on the very words, or they can't be entered so and the engine says why — that was all the press did: the
// engine hears nothing of the right button, and what is typed on is written where it was. So it is where the person has
// typed on by then: that is for the cell they pressed, and no menu comes over it.
import { pastes, tellNow } from "./keys-held.js";
import { drawAtOnce } from "./late-keys.js";
import { atOnce } from "./presses.js";

/** How far the mouse goes and comes back in the left button's press, in the page's points: no more than pressed it would follow a link in the cell, or tick its box. */
const aside = 9;

/** Whether something is being written in the sheet, by what the engine shows: a cell, or a shape's words. */
export const inWriting = ({ editor, selectedObject, mode }) => Boolean(editor) || Boolean(selectedObject && mode && mode !== "Ready");

/** What is chosen in the sheet, and which that is, asked for now: a press the engine isn't told of yet is still to come to it. */
export const chosenNow = (control) => control.docInspect().then(({ selection, activeSheet }) => `${activeSheet} ${selection}`).catch(() => null);
/** Once a press of the left button is with the engine: enters what is written still where that chose something else than `before`, unless it is a formula that took it. */
export async function entersLeft(control, before) {
  const [{ editor }, was, now] = await atOnce(Promise.all([control.uiInspect(), before, chosenNow(control)]));
  if (!editor || editor.point || was === null || was === now) return;
  // What can't be entered so the engine says itself, and it stays open.
  await atOnce(control.request("ui.edit.commit", { move: "none" })).catch(() => undefined);
}

/** Presses the left button where the right one was; answers whether that was all of the press. */
export async function entersFirst(control, { target: canvas, clientX, clientY, pointerId }) {
  // What it is asked it answers before it takes what was typed since its last drawing.
  drawAtOnce();
  const [writing, before] = await atOnce(Promise.all([control.uiInspect().then(inWriting), chosenNow(control)]));
  if (!writing) return false;
  const at = { pointerId, pointerType: "mouse", isPrimary: true, clientY, bubbles: true, cancelable: true };
  // Each is drawn before the next, at once: the person's own mouse, moving between two pictures, would make a drag of it.
  for (const [type, x, button, buttons] of [["down", clientX, 0, 1], ["move", clientX + aside, -1, 1], ["move", clientX, -1, 1], ["up", clientX, 0, 0]]) {
    tellNow(canvas, new PointerEvent(`pointer${type}`, { ...at, clientX: x, button, buttons }));
    drawAtOnce();
  }
  await entersLeft(control, before);
  const seen = await atOnce(control.uiInspect());
  return inWriting(seen) || Boolean(seen.dialog || seen.message) || pastes.typed().some(Boolean);
}
