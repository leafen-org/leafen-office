// One thing done for a person with several commands is one undo, in the word processor and the presentations: words
// dragged elsewhere (dragged-words.js) are cut and put in, two steps of the engine's, and undone they are back where they
// were at once, and there again at once.
//
// The engine is asked how its undo list stands after such a thing: with it standing so again, that thing was done last,
// and all of its steps go; once undone, the same of what would be done again. Anything else is one step, as ever. The
// presentations' engine tells of its list only what was done last, so the slide it was done on tells the rest.
//
// A thing may be made of more and more steps as well: a presentation's notes are put in it at every save, and a file being
// typed in is saved on the device several times a second, so that undo took back the last few letters of a sentence.
import { altGr } from "./alt-gr.js";
import { takenByEngine } from "./late-keys.js";

/** How many such things are remembered, how many names of the list tell where it stands, and how many commands go at once. */
const most = 50, named = 8, atOnce = 24;
const besides = /^(?:app|file|font|ui|view)\./u;

/** How a presentation stands, of what its engine tells of it (`document.inspect`) and of a slide (`slide.inspect`). */
export function deckStands({ undo = null, redo = null, slides }, slide) {
  const done = JSON.stringify([undo, slides, slide]);
  return { done, undone: JSON.stringify([done, redo]), shown: JSON.stringify(slide), name: undo, slide: slide?.index };
}

const stands = {
  async docx(ask) {
    const { undo = [], depth = undo.length, redo = null } = await ask("edit.undoHistory", {});
    const done = JSON.stringify([depth, undo.slice(0, named)]);
    return { depth, done, undone: JSON.stringify([done, redo]) };
  },
  async pptx(ask, slide) {
    return deckStands(...(await Promise.all([ask("document.inspect", {}), ask("slide.inspect", slide === undefined ? {} : { index: slide }).catch(() => null)])));
  },
};

/**
 * Has what `control` is told to undo or do again be such a thing whole. Answers `does`, which does one to what is chosen:
 * `work` answers how many steps it was, or null where nothing was done, `slide` is the one it is on, and `again` chooses the
 * same once more; and `adds`, for one done otherwise (typed-together.js, the control's `typing`, which is still going on till it is asked
 * to end), that may be up to `maybe` steps more, told by the slide, which was `was`: it is undone whole only where that is so after.
 */
export function oneStep(control, ext) {
  const ask = control.execute.bind(control), stand = (slide) => stands[ext](ask, slide);
  // Each with how the list stood once it was done, and, undone, how it stood then.
  let things = [];
  // What was undone can't be done again once something else is.
  const adds = (thing) => void (things = [...things.filter(({ undone }) => undone === null), thing].slice(-most));
  // The steps of one being made of more of them (`more`), while it isn't known yet how the list stands after the last.
  let coming = null;
  /** So many steps; as many as there are, where the engine's list, which has an end, hasn't the first of them any more. */
  const together = async (way, count) => {
    for (let left = count; left > 0; left -= atOnce) {
      const [first, ...rest] = await Promise.allSettled(Array.from({ length: Math.min(left, atOnce) }, () => ask(`edit.${way}`, {})));
      if (left === count && first.reason) throw first.reason;
      if ([first, ...rest].some(({ status }) => status === "rejected")) return;
    }
  };
  /**
   * Undoes the last step, no thing known being what was done last. It may be one more of the thing before it (`last`), of
   * what was still being written as the engine put it in itself: that is undone with it.
   */
  const undoOne = async (last, now) => {
    const answer = await ask("edit.undo", {});
    if (!last?.whose?.on || now.name !== last.name || (await stand(last.slide)).done !== last.done) return answer;
    await together("undo", last.count);
    Object.assign(last, { count: last.count + 1, done: now.done, undone: (await stand(last.slide)).undone });
    return answer;
  };
  const step = async (way) => {
    await control.typing?.ends(true);
    // What is still being written is put in first: that is one more of its thing.
    await coming;
    if (things.some(({ whose }) => whose)) await Promise.resolve(control.notesIn?.()).catch(() => undefined);
    await coming;
    const as = way === "undo" ? "done" : "undone", seen = new Map();
    const now = (slide) => seen.get(slide) ?? seen.set(slide, stand(slide)).get(slide);
    // One made of more and more, and undone, isn't what was done last, though all is again as it was after it.
    const may = ({ whose, undone }) => way === "redo" || !whose || undone === null;
    let thing = null;
    for (const one of things.toReversed()) if (!thing && may(one) && one[as] === (await now(one.slide))[as]) thing = one;
    const last = thing || way === "redo" ? null : things.findLast(({ whose, undone }) => whose && undone === null);
    if (last) return undoOne(last, await now(last.slide));
    if (!thing) return ask(`edit.${way}`, {});
    if (ext === "docx" && way === "undo") await ask("edit.undoTo", { count: thing.count });
    else await together(way, thing.count);
    for (; way === "undo" && thing.maybe > 0 && (await stand(thing.slide)).shown !== thing.was; thing.maybe -= 1) {
      await ask("edit.undo", {});
      thing.count += 1;
    }
    thing.maybe = 0;
    if (way === "undo" && thing.was !== undefined && !thing.sure && thing.count > 1 && (await stand(thing.slide)).shown !== thing.was) {
      // Not all of them were its own: they are there again, and one goes.
      await together("redo", thing.count);
      things = things.filter((one) => one !== thing);
      return ask("edit.undo", {});
    }
    thing.sure = true;
    thing.undone = way === "undo" ? (await stand(thing.slide)).undone : null;
    // What it was done to is chosen again.
    if (way === "undo") await Promise.all(thing.chooses.map(([command, params]) => ask(command, params))).catch(() => undefined);
    return undefined;
  };
  let turn = Promise.resolve(), under = 0;
  control.execute = (command, params, ...rest) => {
    // Another took its place, which has all of it (typed-together.js).
    if (control.steps !== steps) return ask(command, params, ...rest);
    const undoes = (command === "edit.undo" || command === "edit.redo") && !params?.steps;
    // What is sent after one that looks at the list first comes after it all the same, as the engine has what is sent at
    // once in its order: a look at what it left, or the next thing to try. What isn't done to the file, nor told of it as
    // it is after, waits for nothing: a save of it, a font handed over while a letter is held aside for it (font-handed.js).
    if (!undoes || (!under && !things.length && !coming && !control.typing?.holds())) {
      return under && !besides.test(command) ? turn.then(() => ask(command, params, ...rest)) : ask(command, params, ...rest);
    }
    // One after another, however fast they come: each finds the list as the one before it left it.
    under += 1;
    const mine = turn.then(() => step(command.slice(5)));
    turn = mine.catch(() => undefined).then(() => void (under -= 1));
    return control.pastes?.wait(mine) ?? mine;
  };
  const steps = {
    adds,
    holds: () => things.some(({ count, maybe, whose }) => count > 1 || maybe > 0 || whose?.on) || Boolean(control.typing?.holds()),
    async does(work, { slide, again: chooses = [] }) {
      const before = await stand(slide), made = await work();
      if (made === null) return;
      const after = await stand(slide), count = after.depth === undefined ? made : after.depth - before.depth;
      if (count > 1) adds({ count, slide, chooses, done: after.done, undone: null });
    },
    /**
     * For one more step of a thing made of more and more, on the slide shown: called right before it, and what it answers
     * right after. `whose` is the same for all of one thing, its `on` said while more of it is written and not put in.
     * Where anything else was done since its last step, it is another thing.
     */
    more(whose) {
      const before = stand();
      return () => {
        const mine = (coming = Promise.all([before, stand(), coming]).then(([was, { done, name, slide }]) => {
          if (was.done === done) return;
          const last = things.at(-1), goesOn = last?.whose === whose && last.undone === null && last.done === was.done;
          if (goesOn) things = things.slice(0, -1);
          adds({ count: goesOn ? last.count + 1 : 1, slide, chooses: [], whose, name, done, undone: null });
        }).catch(() => undefined).finally(() => coming === mine && (coming = null)));
      };
    },
  };
  return steps;
}

const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
/** What a key undoes or does again, null for any other: ⌘Z, and ⌘⇧Z or Ctrl+Y. On a Mac the engines know them by Ctrl too. */
function wayOf(event) {
  if (event.altKey || altGr(event) || !(mac ? event.metaKey !== event.ctrlKey : event.ctrlKey && !event.metaKey)) return null;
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
      return control.pastes.tellKey(event.target, event, given);
    })()).catch(() => undefined);
  }, true);
}
