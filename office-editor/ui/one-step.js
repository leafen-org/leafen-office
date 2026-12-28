// One thing done for a person with several commands is one undo, in the word processor and the presentations: words
// dragged elsewhere (dragged-words.js) are cut and put in, two steps of the engine's, and undone they are back where they
// were at once, and there again at once.
//
// The engine is asked how its undo list stands after such a thing: with it standing so again, that thing was done last,
// and all of its steps go; once undone, the same of what would be done again. Anything else is one step, as ever. The
// presentations' engine tells of its list only what was done last, so the slide it was done on tells the rest.
import { altGr } from "./alt-gr.js";
import { takenByEngine } from "./late-keys.js";

/** How many such things are remembered, how many names of the list tell where it stands, and how many commands go at once. */
const most = 50, named = 8, atOnce = 24;

const stands = {
  async docx(ask) {
    const { undo = [], depth = undo.length, redo = null } = await ask("edit.undoHistory", {});
    const done = JSON.stringify([depth, undo.slice(0, named)]);
    return { depth, done, undone: JSON.stringify([done, redo]) };
  },
  async pptx(ask, slide) {
    const [{ undo = null, redo = null, slides }, shown] = await Promise.all([ask("document.inspect", {}), ask("slide.inspect", { index: slide }).catch(() => null)]);
    const done = JSON.stringify([undo, slides, shown]);
    return { done, undone: JSON.stringify([done, redo]) };
  },
};

/**
 * Has what `control` is told to undo or do again be such a thing whole. Answers `does`, which does one to what is chosen:
 * `work` answers how many steps it was, or null where nothing was done, `slide` is the one it is on, and `again` chooses the
 * same once more.
 */
export function oneStep(control, ext) {
  const ask = control.execute.bind(control), stand = (slide) => stands[ext](ask, slide);
  let things = [];
  const step = async (way) => {
    const as = way === "undo" ? "done" : "undone", seen = new Map();
    const now = (slide) => seen.get(slide) ?? seen.set(slide, stand(slide)).get(slide);
    let thing = null;
    for (const one of things.toReversed()) if (!thing && one[as] === (await now(one.slide))[as]) thing = one;
    if (!thing) return ask(`edit.${way}`, {});
    if (ext === "docx" && way === "undo") await ask("edit.undoTo", { count: thing.count });
    else for (let left = thing.count; left > 0; left -= atOnce) await Promise.all(Array.from({ length: Math.min(left, atOnce) }, () => ask(`edit.${way}`, {})));
    if (way === "undo") thing.undone = (await stand(thing.slide)).undone;
    // What it was done to is chosen again.
    if (way === "undo") await Promise.all(thing.chooses.map(([command, params]) => ask(command, params))).catch(() => undefined);
    return undefined;
  };
  let turn = Promise.resolve();
  control.execute = (command, params, ...rest) => {
    if (!things.length || (command !== "edit.undo" && command !== "edit.redo") || params?.steps) return ask(command, params, ...rest);
    // One after another, however fast they come: each finds the list as the one before it left it.
    const mine = turn.then(() => step(command.slice(5)));
    turn = mine.catch(() => undefined);
    return control.pastes?.wait(mine) ?? mine;
  };
  return {
    holds: () => things.length > 0,
    async does(work, { slide, again: chooses = [] }) {
      const before = await stand(slide), made = await work();
      if (made === null) return;
      const after = await stand(slide), count = after.depth === undefined ? made : after.depth - before.depth;
      if (count > 1) things = [...things, { count, slide, chooses, done: after.done, undone: null }].slice(-most);
    },
  };
}

const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
/** What a key undoes or does again, null for any other: ⌘Z, and ⌘⇧Z or Ctrl+Y. */
function wayOf(event) {
  if (event.altKey || altGr(event) || !(mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return null;
  if (event.code === "KeyZ") return event.shiftKey ? "redo" : "undo";
  return event.code === "KeyY" && !event.shiftKey ? "redo" : null;
}

/** Has the engine's own keys for it do so too, where no page around has them: a page's file opened in this package (app.js). */
export function stepsByKeys(control) {
  const given = new WeakSet();
  window.addEventListener("keydown", (event) => {
    const way = !given.has(event) && control.steps?.holds() && takenByEngine(event.target) && !control.pastes.holds(event) ? wayOf(event) : null;
    if (!way) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void control.pastes.wait((async () => {
      const { dialog, focused } = await control.uiInspect();
      if (!dialog && focused !== false) return control.execute(`edit.${way}`, {});
      // A box of the engine's has the keys: it is the box's.
      for (const kind of ["keydown", "keyup"]) {
        const again = new KeyboardEvent(kind, event);
        given.add(again);
        control.pastes.tell(event.target, again);
      }
      return undefined;
    })()).catch(() => undefined);
  }, true);
}
