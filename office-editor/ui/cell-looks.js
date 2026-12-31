// The keys for the words' look in a spreadsheet: ⌘B, ⌘I, ⌘U, ⌘⇧X, and the ones by Ctrl and a number. While a cell is
// being written in, its engine passes over them without a word, where the toolbar's buttons and the menu's lines give the
// cell the look: who pressed ⌘B and typed on, or chose all that was written first, had plain words. And it knows ⌘⇧X on a
// Mac alone: elsewhere nothing was struck through by the key the menu shows for it. So the keys do what those do
// (pane-keys.js). The engine gives a look to a whole cell and to no part of its words, so all of them have it, and it is
// drawn once the cell is entered.
import { altGr } from "./alt-gr.js";
import { endsLetterIn } from "./letterEnds.js";
import { inOwnBox } from "./undo-keys.js";

const onMac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
const byLetter = { KeyB: "home.bold", KeyI: "home.italic", KeyU: "home.underline" };
const byNumber = { Digit2: "home.bold", Digit3: "home.italic", Digit4: "home.underline", Digit5: "home.strikethrough" };

/** The look a key is for, as the engine's command that gives it, by the key's place, whatever letters are typed by it; null for any other. */
export function lookOf(event) {
  const { code, ctrlKey, metaKey, altKey, shiftKey } = event;
  if (altKey || altGr(event)) return null;
  if (onMac ? metaKey && !ctrlKey : ctrlKey && !metaKey) {
    const look = shiftKey ? (code === "KeyX" ? "home.strikethrough" : null) : byLetter[code];
    if (look) return look;
  }
  return (ctrlKey && !metaKey && !shiftKey && byNumber[code]) || null;
}

/** Whether the cells have it — the one being written in, in the sheet or in the bar above it, or those chosen —: not a box or a window of the engine's, nor a text box or a picture over the sheet. */
export const takesLook = (seen, field) => !seen.dialog && !seen.backstage && (Boolean(seen.editor) || (!seen.selectedObject && !inOwnBox(field, seen)));

const frame = () => new Promise((done) => requestAnimationFrame(() => done()));

/** Has a letter being put together in `box` done: by the input method, as it is about to where it lets the key go on, or from here. */
export async function letterDone(box) {
  let done = false;
  box.addEventListener("compositionend", () => { done = true; }, { once: true });
  for (let pictures = 0; pictures < 2 && !done; pictures += 1) await frame();
  if (!done) endsLetterIn(box);
  // The engine takes the letter with the next picture it draws.
  await frame();
}
