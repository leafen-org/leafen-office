// What a person types in a presentation one letter after another is one undo, as in the word processor. The presentations'
// engine makes a step of each letter: a sentence took as many ⌘Z as it has letters, and its undo list held nothing else.
//
// The letters are counted as the engine has them, one step for each time it is told of some, and for each put together of
// several keys as it ends. They are one thing till something else comes — another key, a press, a command — or till the
// person has rested. How the deck stood before the first and stands after the last is asked of the engine then, which
// answers before it takes what comes next. As many steps as they were are undone, and are one where the slide stands then
// as it did before the first; else they are there again at once and a letter is undone, as ever (one-step.js). So nothing
// done before is undone with them, and what the engine mended as it was typed — a sentence's first letter, quotes, a
// word — goes too, which it does in the step of a letter. A look given to the first of them (office-web/src/nextLetters.ts),
// and what was taken away for them to go in its place (over-paragraphs.js), is part of it.
import { asks, writes, writesNothing } from "./chosen-by-press.js";
import { drawAtOnce, takenByEngine, toldByPage } from "./late-keys.js";
import { toldInPane } from "./notes-pane.js";
import { deckStands, oneStep } from "./one-step.js";
import { modifiers } from "./presses.js";
import { wordsIn } from "./slide-words.js";

/** How long, in milliseconds, without a letter is a rest: what is typed after it is another thing. */
const rest = 2_000;
/** How long, in milliseconds, whoever undoes waits at the most for the end of a letter being put together. */
const most = 1_000;
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const inOrder = ([p, c], [q, d]) => p - q || c - d;
const chooses = /^(?:caret|select|selection)\.|^text\.select$/u;

let engine = null;
/** What is being typed: how many steps it is, how many more it may be, whether any letter was, how the deck stood before; whether it is whole as it is, and what is chosen again once it is undone. */
let open = null;
/** What was typed and isn't told of yet, one after another, and how many. */
let closing = Promise.resolve(), left = 0;
/** The engine was told of something it may not have drawn. */
let undrawn = false;
const told = () => {
  undrawn = true;
  requestAnimationFrame(() => requestAnimationFrame(() => (undrawn = false)));
};

const read = async () => {
  // Asked, it answers before it takes what it was told of since its last picture.
  if (undrawn) drawAtOnce();
  const [deck, slide] = await Promise.all([engine.ask("document.inspect", {}), engine.ask("slide.inspect", {})]);
  return { deck, slide };
};

/** Where in a deck words are being written, from the start of what is chosen to its end: all of a shape's that is chosen itself. */
export function placeIn({ deck: { selection }, slide }) {
  if ((selection?.target?.kind ?? "slides") !== "slides") return null;
  const { text, shapes } = selection;
  if (text) return { place: text, ends: [text.anchor, text.caret].sort(inOrder) };
  if (shapes?.length !== 1) return null;
  const place = { shape: shapes[0] }, words = wordsIn(slide, place);
  return { place, ends: [[0, 0], [words.length - 1, words.at(-1).length]] };
}

const begin = (was = read(), more = {}) => {
  was.catch?.(() => undefined);
  open = { steps: 0, maybe: 0, letters: false, last: performance.now(), looks: [], again: [], ...more, was };
};

/**
 * A letter being put together of several keys, till it is done: it is in the slide already, and is no step yet. The box it
 * is written in, and what is told of its end. Nobody may be: pressed elsewhere, the engine writes the letter itself and
 * puts another box in the place of that one. Waited for all the same, a ⌘Z never came, nor anything after it.
 */
let letter = null;
const letterOver = () => {
  const { over } = letter;
  letter = null;
  over();
};
/** The letter is done, though nothing told of it: a step, or none. */
function unheard() {
  if (open) Object.assign(open, { maybe: open.maybe + 1, letters: true, last: performance.now() });
  told();
  letterOver();
}

/** What was typed is all there is of it, with the letter being put together. Answers once it can be undone: soon, where that is `asked` for. */
function end(asked = false) {
  if (letter && document.activeElement !== letter.box) unheard();
  const one = open;
  if (one && letter) {
    const its = letter;
    one.ends = true;
    if (asked) setTimeout(() => letter === its && unheard(), most);
    return its.done.then(() => (open === one ? end() : closing));
  }
  open = null;
  if (!one?.steps) return closing;
  left += 1;
  const now = read();
  const add = (async () => {
    const [was, is] = [await one.was, await now], { slide } = is.deck.selection;
    // Of a layout being edited, or of what is no text of a slide's, the engine tells nothing to know it by.
    if (!placeIn(was)) return;
    // One step alone is told of too: the deck may stand after it as it once did after more of them.
    const all = was.slide.id === is.slide.id ? { count: one.steps, maybe: one.maybe, chooses: one.again, was: deckStands(was.deck, was.slide).shown } : { count: 1, maybe: 0, chooses: [] };
    engine.control.steps.adds({ ...all, slide, done: deckStands(is.deck, is.slide).done, undone: null });
  })().catch(() => undefined).finally(() => (left -= 1));
  return (closing = Promise.all([closing, add]));
}

/** A letter is about to be: of what is being typed, or the first. What goes to the notes' pane is a step as it is put in (notes-kept.js). */
function starts() {
  if (letter) unheard();
  if (engine.control.inNotes?.()) return void end();
  if (open && (open.whole || open.ends || performance.now() - open.last > rest)) void end();
  if (!open) begin();
}

function typed(letters, steps = 1) {
  if (!letters || !open) return;
  open.steps += steps;
  open.letters = true;
  open.last = performance.now();
  told();
}

let hearing = false;
/** Hears what the engine is told of, and nothing that is kept from it yet: after whatever keeps it (keys-held.js). */
function hear() {
  if (hearing) return;
  hearing = true;
  // Not what the package tells the engine of its own: a letter held aside for a moment, the caret put back in the notes.
  const own = (event) => toldInPane(event) || (event.type.startsWith("composition") && toldByPage(event));
  const on = (kind, heard, first) => window.addEventListener(kind, (event) => engine && takenByEngine(event.target) && !own(event) && heard(event), first);
  on("keydown", (event) => {
    if (modifiers.has(event.key)) return;
    if (event.isComposing) return;
    // The letter taken back for another to be written over it (letter-kept.js), which is told of below.
    if (event.key === "Backspace" && toldByPage(event)) return;
    if (writes(event)) return starts();
    // What was chosen over several paragraphs goes by this key, or a line is broken in its place.
    const over = open?.over && !open.letters && !open.whole;
    if (over && ["Backspace", "Delete", "Enter"].includes(event.key)) took();
    else {
      if (letter) unheard();
      void end();
    }
    told();
  }, true);
  let last = "";
  on("input", ({ data, inputType, isComposing }) => {
    if (isComposing || !data || inputType.includes("Composition")) return;
    // Before the engine has it, which is asked first how the deck stands.
    starts();
    // Written over the one before it, as Safari writes Korean, the engine takes that away first, a step too; the same again is none.
    typed(data, inputType !== "insertReplacementText" ? 1 : data === last ? 0 : 2);
    last = data;
  }, true);
  on("compositionstart", ({ target }) => {
    starts();
    letter = { box: target };
    letter.done = new Promise((is) => (letter.over = is));
  }, true);
  on("compositionend", (event) => {
    typed(event.data);
    if (letter) letterOver();
  }, false);
  // Wherever it is: a menu's command comes after it.
  window.addEventListener("pointerdown", () => engine && (void end(), told()), true);
}

/** One step more, and the last of it. */
function took() {
  if (!open) return;
  Object.assign(open, { steps: open.steps + 1, whole: true });
}

/** Has what a person types in a presentation be one undo; to be called once over-paragraphs.js has its own way with what is chosen. */
export function typedIsOne(control, ext) {
  void end();
  engine = null;
  if (ext !== "pptx") return;
  const { execute } = control, ask = (command, params) => execute.call(control, command, params);
  engine = { ask, control };
  hear();
  control.typing = {
    // More than one letter: a single one is a step as it is.
    holds: () => left > 0 || Boolean(open && open.steps + open.maybe > 1),
    ends: end,
    /** Something is taken away for what comes next to go in its place: `was` is how the deck stood before it. */
    over: (was, again) => (void end(), begin(Promise.resolve(was), { over: true, steps: 1, again })),
    took,
    /** The commands that are about to give what was just typed its look. */
    looks: (calls) => { if (open) open.looks.push(...calls); },
  };
  control.execute = (command, params, ...rest) => {
    if (open && !asks.test(command) && !writesNothing.test(command)) {
      const at = open.looks.findIndex((one) => one[0] === command && same(one[1] ?? {}, params ?? {}));
      if (at < 0) void end();
      else {
        open.looks.splice(at, 1);
        if (!chooses.test(command)) open.maybe += 1;
      }
    }
    return execute.call(control, command, params, ...rest);
  };
  control.steps = oneStep(control, ext);
}
