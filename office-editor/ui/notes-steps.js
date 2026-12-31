// Undo and redo with the caret in a presentation's notes. Their pane is a box of the engine's with an undo of its own,
// which knows only what was written since the notes were last put in the presentation (notes-kept.js), and they are put
// there at every save: words written over a moment before didn't come back by ⌘Z. And the presentation's own undo, by the
// menu or the toolbar, took back what was done before the words just written, and them too where nobody could do them
// again; or it took the words back in the presentation while the pane went on showing them, and the next letter put them
// all in once more.
//
// So the notes are steps of the presentation as all else is, by the keys as by the menu: what is written in the pane is
// put in first, and what the step changed is what the pane shows after it, the caret where it changed.
import { takenByEngine } from "./late-keys.js";
import { undoesBy } from "./undo-keys.js";

const letters = (words) => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(words)].map(({ segment }) => segment);

/** The words after what is another in `now` than it was in `was`. */
export function afterChange(was, now) {
  const [old, is] = [letters(was), letters(now)], both = Math.min(old.length, is.length);
  let before = 0, after = 0;
  while (before < both && old[before] === is[before]) before += 1;
  while (after < both - before && old.at(-1 - after) === is.at(-1 - after)) after += 1;
  return is.slice(is.length - after).join("");
}

/**
 * Has the engine's `execute` undo and redo so: `putIn` puts in what is written in the pane, if it isn't in; `inPane` says
 * whether the pane has the keys; and `showAnew` has it show the notes as they are, the caret before the words named and
 * whether there are any. Answers what takes one such command.
 */
export function stepsInNotes(canvas, control, { putIn, inPane, showAnew }) {
  const inspect = control.execute.bind(control, "slide.inspect", {});
  const notes = () => inspect().then(({ id, notes: words }) => ({ id, words: words ?? "" }), () => null);
  // How the notes were before the first of those asked for together, and what follows the last of them.
  let before = null, following = null;
  /** Of `ask`, which has the engine undo or redo, now: several asked for together are done in one drawing. */
  const step = (ask) => {
    if (!inPane()) return ask();
    before ??= notes();
    const answer = Promise.resolve(ask());
    const mine = (following = (async () => {
      await answer.catch(() => undefined);
      if (following !== mine) return;
      const was = await before, now = await notes();
      before = null;
      if (was && now && was.id === now.id && was.words !== now.words) await showAnew({ after: afterChange(was.words, now.words), any: Boolean(now.words) });
    })());
    void control.pastes?.wait(mine);
    return mine.then(() => answer);
  };
  /** For whoever asks what there is to undo, before that (undo-keys.js; office-web's pageEngine.ts). Answers whether the pane has the keys. */
  control.notesIn = () => putIn().then(inPane);
  control.inNotes = inPane;
  /** Once the pane shows what was undone last. */
  control.notesShown = () => Promise.resolve(following);
  // The keys, where nothing else on the page has them for its own: the box's own undo has none of them.
  canvas.parentElement?.addEventListener("keydown", (event) => {
    const way = takenByEngine(event.target) && !event.isComposing && event.keyCode !== 229 && inPane() ? undoesBy(event) : null;
    if (!way) return;
    event.preventDefault();
    event.stopPropagation();
    void control.execute(`edit.${way}`, {}).catch(() => undefined);
  }, true);
  return step;
}
