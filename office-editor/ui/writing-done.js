// What the person wrote that isn't in the document yet: a letter being put
// together out of several keys — Korean, Japanese, Chinese —, which is in it
// once it is done, and what was typed right after a paste, which waits for it
// (keys-held.js). A save takes the document as it stands and the window's
// closing asks by what is unsaved, so the one has it all put in first, and
// the other counts it from its first key. The office's own editors do the
// same (office-web composing.ts, held.ts).
import { endsLetterIn } from "./letterEnds.js";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** What a letter is being put together in, if one is. */
let box = null;
for (const kind of ["compositionstart", "compositionend"]) {
  addEventListener(kind, ({ type, target }) => { box = type === "compositionstart" && target instanceof HTMLElement ? target : null; }, true);
}

/** Has all the person wrote in the document as it stands, the keys where they are: what waits behind a paste first. */
export async function endWriting(control) {
  const waited = Boolean(control.pastes?.waiting()), made = box;
  if (waited) await control.pastes.settled();
  if (made) endsLetterIn(made);
  // An engine takes what it was told with the next picture it draws.
  if (waited || made) for (let pictures = 0; pictures < 2; pictures += 1) await frame();
}

/** Whether a key pressed is ⌘S, or Ctrl+S: by its letter, or its place where the keyboard writes another script. */
export const savesBy = ({ key, code, ctrlKey, metaKey, altKey, shiftKey }) => ctrlKey !== metaKey && !altKey && !shiftKey
  && (/^[\x21-\x7e]$/u.test(key) ? key.toLowerCase() === "s" : code === "KeyS");

/**
 * Has that key save as the bar's Save does, by `save`. Handed the key itself with a comment being written in its card, the
 * word processor saved nothing and let the card go, and what was typed next was written over the words commented on.
 */
export function savesByKeys(save) {
  addEventListener("keydown", (event) => {
    if (!savesBy(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) void save().catch(() => undefined);
  }, true);
}

/** Tells `waits` whether anything written in the engine on `canvas` isn't in the document yet, as that changes. */
export function watchWriting(control, canvas, waits) {
  const there = () => Boolean(control.pastes?.waiting()) || Boolean(box && box.parentElement === canvas.parentElement);
  let watching = false;
  const look = async () => {
    if (watching || !there()) return;
    waits(watching = true);
    // In the document, the engine counts it once it has drawn it.
    for (let pictures = 0; pictures < 3; pictures += 1) {
      await frame();
      if (there()) pictures = 0;
    }
    waits(watching = false);
  };
  for (const kind of ["keydown", "paste", "compositionstart", "input"]) addEventListener(kind, () => queueMicrotask(look), true);
}
