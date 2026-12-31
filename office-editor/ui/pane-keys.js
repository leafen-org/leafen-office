// The keys an engine takes for something else while words are written in one of its own fields — a cell of a sheet, the
// notes under a slide, a comment's card, a box of its windows —: they go no further than here.
//
// Such a field takes a few as a terminal does: Ctrl+U takes away all before the caret, Ctrl+K all after it, Ctrl+H a
// letter and Ctrl+W a word. On Windows and Linux they are the keys to underline, to link and to replace, and what was
// written was gone by the first: a slide's notes, an entry not yet in its cell. A Mac has two of them itself, wherever
// words are written. In a document's text, a shape's and a cell only chosen they are what they are meant for.
//
// A sheet's keys for the look do there what the toolbar's buttons do (cell-looks.js). And with a chart, a picture or a shape
// chosen over the cells, those for the cells behind it are kept from them (over-cells.js).
//
// And a Tab took the keys out of the notes, whatever was typed after it going nowhere: it writes a tab there.
//
// What else on the page hears its keys does still: only the engine doesn't.
import { altGr } from "./alt-gr.js";
import { letterDone, lookOf, takesLook } from "./cell-looks.js";
import { keysWait, tellKey } from "./keys-held.js";
import { takenByEngine } from "./late-keys.js";
import { chosenOver, forCells, overNow } from "./over-cells.js";
import { inOwnBox } from "./undo-keys.js";

const onMac = /Mac|iP(?:hone|ad|od)/u.test(navigator.platform);
/** By the key's place, whatever letters are typed by it; and those a Mac's own fields know. */
const terminal = new Set(["KeyU", "KeyK", "KeyH", "KeyW"]);
const macsOwn = new Set(["KeyK", "KeyH"]);
/** Whether a field takes the key for something else than the person means. */
const mistaken = (event) => event.ctrlKey && !event.metaKey && !altGr(event) && terminal.has(event.code) && !(onMac && macsOwn.has(event.code));

/**
 * Keeps those keys from the presentations' engine drawn on `canvas` while it writes in a field beside the slide, of which
 * `beside` tells, and the one that would double what stays chosen on the slide meanwhile; and has a Tab written in its
 * notes, of which `inNotes` tells, by `write`.
 */
export function keepNotesKeys(canvas, { beside, inNotes, write }) {
  const doubles = ({ code, ctrlKey, metaKey, altKey }) => code === "KeyD" && !altKey && (onMac ? metaKey : ctrlKey);
  window.addEventListener("keydown", (event) => {
    if (!takenByEngine(event.target)) return;
    const tab = event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey && inNotes();
    if (!tab && !((mistaken(event) || doubles(event)) && beside())) return;
    event.preventDefault();
    event.stopPropagation();
    if (tab) write("\t");
  }, true);
}

/** Whether the engine writes in a field of its own, by what it tells of itself, and of the boxes it doesn't tell of — a sheet's name on its tab, the box of names — by where the one it types through stands (`field`). */
const inField = {
  gridcraft: (seen, field) => Boolean(seen.editor || seen.dialog || inOwnBox(field, seen)),
  wordcraft: ({ focused, dialogs }) => focused === false || Boolean(dialogs?.length),
};

/**
 * The same for the spreadsheet and the word processor, `app`, which say only when they are asked whether they do: the key
 * waits for that with all that is typed after it, and is the engine's where they don't. `control` answers the engine's own
 * control calls, once it is ready. Whoever on the page has the key for its own has it before.
 */
export function keepFieldKeys(app, canvas, control) {
  const writes = inField[app];
  if (!writes) return;
  const asked = new WeakSet();
  canvas.parentElement?.addEventListener("keydown", (event) => {
    const { target } = event, look = app === "gridcraft" ? lookOf(event) : null;
    // Of the cells', where something is over them, or may be since it was told.
    const cells = app === "gridcraft" && chosenOver() !== null ? forCells(event) : null;
    if (!takenByEngine(target) || !(look || cells || mistaken(event)) || (event.isComposing && !look) || event.keyCode === 229 || asked.has(event) || !control()) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    void keysWait((async () => {
      if (event.isComposing) await letterDone(target);
      const { seen, over } = await (cells ? overNow(control()) : control().uiInspect().then((now) => ({ seen: now, over: null }))).catch(() => ({ seen: null, over: null }));
      // Words being written in a shape have every key but those for a look, which the engine gives none of them.
      const theirs = over && cells === "cells" && over.writing;
      if (over && !theirs && !(cells === "look" && over.kind === "chart")) return control().refused?.("", "other");
      // A chart is let go of, and the cell behind it has the look.
      if (over && !theirs) {
        await control().request("ui.object.select", {});
        if (look) return control().execute(look, {}).catch((error) => control().refused?.(error?.message, "other"));
      }
      if (seen && look && takesLook(seen, target)) return control().execute(look, {}).catch((error) => control().refused?.(error?.message, "other"));
      if (seen && mistaken(event) && writes(seen, target)) return;
      tellKey(target, event, asked);
    })());
  }, true);
}
