// The arrows with ⌘, and with ⌥ and Shift, as a Mac has them wherever words are written: ⌘← and ⌘→ go to the line's start
// and its end, ⌘↑ and ⌘↓ to the text's, and ⌥⇧← and ⌥⇧→ choose a word; with Shift, ⌘'s choose as far. The word processor and
// the presentations take ⌘ for Ctrl elsewhere — a word on, a paragraph up — and ⌥⇧ for Alt+Shift, which has a paragraph be a
// heading, or one of another level: on a Mac ⌃⇧ does that. So each is handed to them as the key they know it by, which their
// own boxes — a comment's card, a window's field — know it by too. The spreadsheet has the arrows of a Mac itself.
import { keysWait, tellNow } from "./keys-held.js";
import { takenByEngine } from "./late-keys.js";

const home = { key: "Home", code: "Home", keyCode: 36 }, end = { key: "End", code: "End", keyCode: 35 };
const ends = { ArrowLeft: home, ArrowUp: home, ArrowRight: end, ArrowDown: end };
const across = new Set(["ArrowLeft", "ArrowRight"]);

/** The key an engine knows an arrow by; null for one that is the same to it. */
function knownBy(app, { key, code, keyCode, metaKey, ctrlKey, altKey, shiftKey }) {
  if (!ends[key]) return null;
  if (metaKey) return ctrlKey || altKey ? null : { ...ends[key], shiftKey, ctrlKey: !across.has(key) };
  if (!shiftKey || altKey === ctrlKey || !across.has(key)) return null;
  // The presentations have no levels by keys: ⌃⇧ chooses a word there too.
  return altKey || app === "wordcraft" ? { key, code, keyCode, shiftKey, ctrlKey: altKey, altKey: ctrlKey } : null;
}

/** The app whose engine has the keys that come to `target`. */
const appOf = (target) => (target instanceof HTMLCanvasElement ? target : target.parentElement.querySelector(":scope > canvas[data-host]")).id.replace(/_canvas$/u, "");
/** Whether words are written in a presentation, not a shape or a slide chosen, which the arrows move. */
const writes = async (control) => Boolean((await control.execute("document.inspect")).selection?.text);

/** The keys an engine is handed as it knows them: made here, or been through here and kept a while by what hears them after. */
const known = new WeakSet();
/** Hands an engine a key as it was heard after this: taken for one pressed, ⌃⇧→, which chooses a word, would be made ⌥⇧→ again, a heading's level. */
export function tellKnown(target, event) {
  known.add(event);
  tellNow(target, event);
}

let watching = false;
/** Hands them so to any engine started in the page from now on. */
export function keepMacArrows() {
  if (watching) return;
  watching = true;
  // The keys the engine wasn't told of, till they are let go of.
  const down = new Set();
  // Whether words are written in the presentation, as long as nothing else is pressed: an arrow held down comes too often to ask of each.
  let writing = null;
  const hand = (target, key) => {
    for (const kind of ["keydown", "keyup"]) tellKnown(target, new KeyboardEvent(kind, { ...key, bubbles: true, cancelable: true }));
  };
  window.addEventListener("pointerdown", () => (writing = null), true);
  window.addEventListener("focusin", () => (writing = null), true);
  window.addEventListener("keydown", (event) => {
    if (known.has(event)) return;
    const { target, code, key, keyCode, metaKey, ctrlKey, altKey, shiftKey } = event;
    down.delete(code);
    // One that ends a letter being put together comes again once it is written.
    const app = takenByEngine(target) && !event.isComposing && keyCode !== 229 ? appOf(target) : "";
    const its = app === "wordcraft" || app === "deckcraft" ? knownBy(app, event) : null;
    if (!its) return void (["Meta", "Alt", "Control", "Shift"].includes(key) || (writing = null));
    // On its canvas alone no words are written in a presentation.
    const asks = app === "deckcraft", control = globalThis[app];
    if (asks && (!control || target instanceof HTMLCanvasElement || writing === false)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    down.add(code);
    if (!asks || writing) return hand(target, its);
    // What is typed on at once comes after it.
    void keysWait(writes(control).catch(() => false).then((so) => {
      writing = so;
      hand(target, so ? its : { key, code, keyCode, metaKey, ctrlKey, altKey, shiftKey });
    }));
  }, true);
  window.addEventListener("keyup", (event) => {
    if (!known.has(event) && down.delete(event.code)) event.stopImmediatePropagation();
  }, true);
}
