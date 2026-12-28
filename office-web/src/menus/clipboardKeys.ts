// The keys that copy and cut in an engine's document, done as the menus' Copy and Cut are (useMenus.tsx): the
// words with their formatting beside them. The engines' own web builds put the plain words alone, and the
// presentations' Cut nothing at all, having cut twice. And a presentation's Select all, which the engine leaves the
// browser to do as well where its canvas has the keys.
import type { Kind } from "../engine";
import { onMac } from "./keys";
import type { Chosen } from "./types";

/** What stands on the clipboard for what has no words — a shape, a chart —: the mark the presentations' engine knows its own copy by, and Leafen the word processor's (the Office Editor's pasting.js). */
export const wordless = "\u2060";

/** Words as HTML writes them. */
export const shown = (words: string) => words.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");

/** A range's words, tab and line apart, as a table, where the engine gives none (a range too large for it). */
export function tableOf(text: string): string {
  return `<table>${text.replace(/\n$/u, "").split("\n").map((row) => `<tr>${row.split("\t").map((cell) => `<td>${shown(cell)}</td>`).join("")}</tr>`).join("")}</table>`;
}

/**
 * Watches the keys; `chosen` is what is chosen, null where a key or a press came since it was read (here.ts watchHere),
 * and `copied` the menus' Copy and Cut, which ask the engine then. `boxes`, they copy in the engine's boxes too
 * (itsBox.ts): one way for both, or a cut right after a copy left the clipboard empty. Answers how to stop.
 */
export function watchCopyKeys(kind: Kind, boxes: boolean, chosen: () => Chosen | null, copied: (cut: boolean) => void): () => void {
  const isItsOwn = (target: EventTarget | null) => target instanceof Element && target.matches(".office-stage canvas, .office-stage > input");
  /** Ours to do, or nothing to do ("none"): with a caret alone, or nothing chosen on a slide, nothing is copied and the clipboard stays. In one of its boxes the engine's, where it doesn't say what is chosen in it. */
  const ours = (): "copy" | "none" | false => {
    const now = chosen();
    if (!now) return "copy";
    if (now.boxed) return boxes && "copy";
    return now.nothing ? "none" : "copy";
  };
  const key = (event: KeyboardEvent) => {
    const { code, key, shiftKey, altKey, metaKey, ctrlKey } = event;
    if (shiftKey || altKey || !(onMac ? metaKey && !ctrlKey : ctrlKey && !metaKey)) return;
    // Select all with the keys on a presentation's canvas: the engine picks the slide's shapes or the slides, and the
    // browser would pick the page's own words too, the menus' and the buttons'.
    if (kind === "pptx" && code === "KeyA" && event.target instanceof HTMLCanvasElement && isItsOwn(event.target)) return void event.preventDefault();
    if (!(/^[cx]$/iu.test(key) || code === "KeyC" || code === "KeyX") || !isItsOwn(event.target) || !ours()) return;
    // The engine cuts by the key too; the browser's own copy and cut events follow it all the same.
    event.stopImmediatePropagation();
  };
  const taken = (event: ClipboardEvent) => {
    // The engine only asked what is chosen in its box (the Office Editor's notes-pane.js) copies nothing.
    const what = !("onlyAsked" in event) && isItsOwn(event.target) && ours();
    if (!what) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (what === "copy") copied(event.type === "cut");
  };
  window.addEventListener("keydown", key, true);
  window.addEventListener("copy", taken, true);
  window.addEventListener("cut", taken, true);
  return () => {
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("copy", taken, true);
    window.removeEventListener("cut", taken, true);
  };
}
