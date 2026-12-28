// The engine's title row, cut away over a page's file: its file's name, a
// switch to save by itself, its own start screen, Save, Share and the way to
// its makers. The window in Leafen around it names the file, gives it as a
// download and has the one Save (the bar over the engine), so two of each
// stood there, and the row's own did something else or nothing. Undo and redo,
// which the row has and the ribbon under it hasn't, stand in the bar instead.
// While the engine shows its File screen, one of its windows or a slideshow,
// all of it is shown: what it puts at its top is there.

import { undoes } from "./undo-keys.js";

/** How high each engine draws the row, at its own size. */
const rows = { docx: 32, xlsx: 38, pptx: 38 };

/** Cuts the row away from here on, but while all of the engine is shown (engine-shows.js). */
export function cutTitle(control, canvas, ext) {
  canvas.style.setProperty("--title", `${rows[ext]}px`);
  control.shows((_, all) => canvas.classList.toggle("untitled", !all));
}

/** Undo and redo in the bar, named in the person's language; pressed, they leave the engine its keys. */
export function undoButtons(control, ext, buttons, say) {
  for (const [name, button] of Object.entries(buttons)) {
    button.hidden = false;
    button.title = say[name];
    button.setAttribute("aria-label", say[name]);
    for (const kind of ["pointerdown", "mousedown"]) button.addEventListener(kind, (event) => event.preventDefault());
    button.onclick = () => void undoes(control, ext, name).catch(() => undefined);
  }
}
