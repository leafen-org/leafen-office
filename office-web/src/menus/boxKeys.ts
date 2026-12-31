// The keys from the press that takes a presentation's Text box on (SlideDrawing.tsx) till its box is on the slide with the
// caret in it. A letter puts the box in the slide's middle and is its first: an input method makes it — a syllable of
// Korean, a word of Japanese — only where the keys already were as its first key came, so they are in a field of the page's
// from the start (keysAhead.ts), and what is written there goes into the box. Enter puts it there too, with nothing in it, and
// Escape ends the drawing. Any other key is the editor's, as with no tool taken.
import { keptFromBrowser } from "@leafen/shared-web/editorsKeys";
import { fieldEnter, fieldEscape, imeStarting } from "@leafen/shared-web/fieldKeyBoundary";
import type { EngineControl } from "../engine";
import { keysAhead, type KeysAhead } from "../keysAhead";

/** Whether a key writes: a letter, or the first of one put together of several. */
const writes = (event: KeyboardEvent) => !event.metaKey && !event.ctrlKey && ([...event.key].length === 1 || imeStarting(event));
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);
/** How long after a key of the editor's own the next may begin a box: the editor has heard it by then. */
const againMs = 250;

export type BoxKeys = {
  /** The box is on the slide: what was written since is its. */
  into: () => Promise<void>;
  /** The drawing ended with none. */
  left: () => void;
};

/** `put` is told that the box goes in the slide's middle, by a letter or by Enter, and `ends` of Escape; `drawn`, while one is being dragged, puts it there as it is, which is Enter's then: what is written meanwhile is its. */
export function keysForBox(control: EngineControl, canvas: HTMLCanvasElement | null, on: { put: () => void; ends: () => void; drawn: () => (() => void) | null }): BoxKeys {
  const stop = new AbortController(), at = { capture: true, signal: stop.signal };
  let keys: KeysAhead | null = null, again = 0, begun = false;
  const taken = () => (keys = keysAhead(control, canvas, "pptx"));
  const end = () => (stop.abort(), window.clearTimeout(again));
  const mine = (event: KeyboardEvent) => (event.preventDefault(), event.stopImmediatePropagation());
  window.addEventListener("keydown", (event) => {
    if (begun || !event.isTrusted || modifiers.has(event.key)) return;
    if (fieldEscape(event)) return (mine(event), on.ends());
    const drawn = on.drawn(), enter = fieldEnter(event);
    if (enter) mine(event);
    if (drawn) return enter ? drawn() : undefined;
    if (enter || writes(event)) return ((begun = true), on.put());
    // The editor's own, or a shortcut its menus haven't answered: heard by its canvas, as with the keys there, and what a browser does by it is done there.
    keys?.left();
    keys = null;
    canvas?.focus({ preventScroll: true });
    window.setTimeout(() => (event.defaultPrevented && !keptFromBrowser(event)) || canvas?.dispatchEvent(new KeyboardEvent("keydown", event)));
    window.clearTimeout(again);
    again = window.setTimeout(taken, againMs);
  }, at);
  // The menus' search gives the keys back to the editor as it goes, and the editor takes them as it draws.
  document.addEventListener("focusin", ({ target }) => {
    if (target instanceof Element && target.parentElement === canvas?.parentElement && !target.matches(".typed-ahead")) keys?.focus();
  }, at);
  taken();
  return {
    into: async () => {
      end();
      await keys?.given();
    },
    left: () => (end(), keys?.left(), canvas?.focus({ preventScroll: true })),
  };
}
