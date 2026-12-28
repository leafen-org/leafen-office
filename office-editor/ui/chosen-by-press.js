// What a person chooses by pressing it twice or three times — a word, a paragraph — and then writes over. A paragraph
// pressed three times is chosen with its end, so that deleted, cut or copied it goes or comes as a whole; but the engines
// wrote over that end too, and the next paragraph was drawn up to what was written, its look with it. The word processor
// chooses a word with the spaces after it, so that none is left over where it is deleted; written over they went as well,
// and the next word was drawn up. So as something is put in the place of what was chosen so, and not before, its end or
// its spaces are left out of what is chosen: it is marked, deleted, cut and copied as ever. What is put in with an end or a
// space of its own, as a paragraph or a word copied so, takes the place of all of it.
//
// It is asked of the engine then and not known ahead: what is chosen may have changed since by a menu, or by nothing this
// hears of. The first key waits for the answer with all that follows it (keys-held.js).
import { altGr } from "./alt-gr.js";
import { takenByEngine } from "./late-keys.js";
import { drawn, modifiers, presses, pressWork, startsWait } from "./presses.js";
import { wordsIn } from "./slide-words.js";

const bytes = (text) => new TextEncoder().encode(text).length;
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** For each engine: what is chosen in its text, from its start to its end, null where nothing is, with whether that is a paragraph's end and the spaces a word was chosen with, and whether it is one word alone; where the paragraph before one ends, and the spaces start; and the choosing. */
const texts = {
  docx: {
    async chosen(control) {
      const { anchor, focus, text } = await control.execute("document.selection", {});
      if (!anchor || !focus || same(anchor, focus)) return null;
      const [start, end] = before(anchor, focus) ? [anchor, focus] : [focus, anchor];
      return { start, end, atEnd: end.off === 0 && !same(start.path, end.path), spaces: /\S([^\S\n]+)$/u.exec(text)?.[1], alone: /^\S+\s+$/u.test(text) };
    },
    spacesStart: ({ end, spaces }) => ({ ...end, off: end.off - bytes(spaces) }),
    async endBefore(control, { end: { path, story } }) {
      const last = [...path.slice(0, -1), path.at(-1) - 1];
      const { paragraph } = await control.execute("document.paragraph", { path: last, story });
      return { path: last, off: bytes(paragraph.text), story };
    },
    choose: (control, { start }, end) => control.execute("select.range", { anchor: start, focus: end }),
  },
  pptx: {
    async chosen(control) {
      const { text, slide } = (await control.execute("document.inspect", {})).selection ?? {};
      if (!text || same(text.anchor, text.caret)) return null;
      const [start, end] = [text.anchor, text.caret].sort(([p, c], [q, d]) => p - q || c - d);
      return { start, end, atEnd: end[1] === 0 && start[0] < end[0], in: { shape: text.shape, cell: text.cell, notes: text.notes, slide } };
    },
    async endBefore(control, { end: [paragraph], in: place }) {
      const slide = await control.execute("slide.inspect", {});
      return [paragraph - 1, wordsIn(slide, place)[paragraph - 1].length];
    },
    choose: (control, { start }, end) => control.execute("text.select", { anchor: start, caret: end }),
  },
};
function before(one, other) {
  const at = one.path.findIndex((step, n) => step !== other.path[n]);
  return at < 0 ? one.path.length < other.path.length || one.off <= other.off : one.path[at] < (other.path[at] ?? -1);
}

/** The commands that put words in the place of what is chosen, by a menu or by the paste keys (pasting.js), a link's own among them. */
const putsWords = new Set(["text.insert", "edit.paste", "edit.pasteText", "insert.link"]);
/** And, in a document, those that put in what stands among its words as a letter does. */
const putsOne = new Set(["insert.picture", "insert.symbol", "insert.dateTime", "insert.field", "insert.equation", "insert.chart",
  "developer.datePicker", "developer.dropDown", "developer.plainText"]);
/** Those that choose something else, or nothing, and what only asks. */
const choosesElse = /^(?:caret|select|selection)\.|^text\.(?:edit|exit|select\w*)$|^edit\.(?:deselect|find\w*|select\w*)$/u;
const asks = /^document\.|\.(?:commands|get|info|inspect|list|read|state|stats)$/u;
const putsIn = (ext, command, { text, html } = {}) => (putsWords.has(command) ? Boolean(text || html) : ext === "docx" && putsOne.has(command));
const bodyOf = (html) => new DOMParser().parseFromString(html, "text/html").body;
/** Whether it ends a paragraph itself, as the engines put it in: words by their last line, HTML by an empty paragraph after all else, as their own copies have it, or by a table. */
function hasEnd({ text = "", html } = {}) {
  if (!html) return text.endsWith("\n");
  const last = bodyOf(html).lastElementChild;
  return last?.localName === "table" || (last?.localName === "p" && !last.textContent.trim() && !last.querySelector("img"));
}
/** Whether it ends in a space or a paragraph itself: a plain space at the end of HTML is none, and a word copied with one comes without. */
const hasSpace = (words = {}) => (words.html ? hasEnd(words) || /\u00a0[ \t\r\n]*$/u.test(bodyOf(words.html).textContent) : /\s$/u.test(words.text ?? ""));

/** The engine that has the page, with how it is asked, and told at once. */
let engine = null;
/** What was last chosen by pressing twice or more, as a promise, null where nothing was, and once it is known; whether that was a word, or more drawn over from one, by two; and whether it may be chosen still. */
let chosen = null, known = null, word = false, stands = false;
/** Whether a command chooses it again, as the page does when it has been elsewhere for the person: to ask what the right button is on. */
const again = (command, { anchor, focus } = {}) => command === "select.range" && known !== null && ((same(anchor, known.start) && same(focus, known.end)) || (same(anchor, known.end) && same(focus, known.start)));

/** Has the end of what was chosen by pressing left out of it, before something else is put in its place: `words`, where it is known. */
async function leaveEnd({ asked, text }, words) {
  const was = await chosen;
  await pressWork();
  const now = was && (await text.chosen(asked));
  // An engine counts presses that come slowly otherwise: by three it may have chosen a word yet.
  if (!now || !same(was, now) || !(now.atEnd ? !hasEnd(words) : now.spaces && (word || now.alone) && !hasSpace(words))) return;
  // Sent, it is before whatever comes to the engine from then on.
  void text.choose(asked, now, now.atEnd ? await text.endBefore(asked, now) : text.spacesStart(now)).catch(() => undefined);
}
const leavesEnd = (words) => {
  stands = false;
  return leaveEnd(engine, words).catch(() => undefined);
};

const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
/** Whether a key writes a letter, or is on its way to one. */
const writes = (event) => event.keyCode === 229 || (event.key.length === 1 && !event.metaKey && (altGr(event) || (!event.ctrlKey && (mac || !event.altKey))));

/** Hears what comes to an engine, before whatever keeps it waiting does: it is read before an engine starts (keys-held.js keepKeysInOrder). */
function hear() {
  const its = (event) => engine && takenByEngine(event.target) && (startsWait(event) || !engine.control.pastes?.holds(event));
  const on = (kind, heard) => window.addEventListener(kind, (event) => its(event) && heard(event), true);
  // The right button, or a press with Control on a Mac, leaves what it is pressed on chosen, and opens a menu for it.
  const left = ({ button, ctrlKey }) => !button && !(mac && ctrlKey);
  on("pointerdown", (event) => {
    if (!left(event)) return;
    chosen = known = null;
    stands = false;
  });
  on("pointerup", (event) => {
    if (!left(event) || presses() < 2) return;
    const { asked, text } = engine;
    stands = true;
    // Counted now: a press on a menu is one of its own.
    word = presses() === 2;
    const now = drawn().then(() => text.chosen(asked)).catch(() => null);
    chosen = now;
    void now.then((ends) => { if (chosen === now) known = ends; });
  });
  // The key itself waits with what comes after it. Words are chosen as long as the engine has the box it types through in
  // use: what comes to its canvas is written elsewhere, and what comes there with no key can't wait.
  const replaces = ({ target }, text = "") => stands && target instanceof HTMLInputElement && engine.control.pastes?.wait(leavesEnd({ text }));
  on("keydown", (event) => {
    if (modifiers.has(event.key)) return;
    if (writes(event)) replaces(event, event.key === " " ? " " : "");
    // Taken back, what was written over is chosen again.
    else if (event.ctrlKey || event.metaKey) stands ||= chosen !== null && event.code === "KeyZ";
    // Those that open the right button's menu change nothing of it.
    else if (event.key !== "ContextMenu" && event.key !== "F10") stands = false;
  });
  // What is written with no key: by voice, from the computer's own list of characters, by an input method that tells of none.
  on("beforeinput", (event) => /^insert(?!LineBreak|Paragraph)/u.test(event.inputType) && replaces(event, event.data ?? ""));
  on("compositionstart", (event) => replaces(event));
}
if (globalThis.window) hear();

/** Has what a person writes over a word or a paragraph they chose by pressing leave its spaces or its end, in the word processor and the presentations. */
export function writesOverPressed(control, ext) {
  const text = texts[ext], ask = control.execute;
  engine = text ? { control, text, asked: { execute: ask.bind(control) } } : null;
  chosen = known = null;
  if (!text) return;
  /** Till what is being put in has gone to the engine. */
  let going = null;
  control.execute = (command, params, ...rest) => {
    const put = () => ask.call(control, command, params, ...rest);
    // The page sends what follows one another at once: a box and its space before a paragraph's words, a picture and the
    // caret after it. What comes after one that waits here waits too, but for what a press itself has done.
    if (going && !asks.test(command) && !pressWork()) return going.then(put);
    if (engine?.control === control && choosesElse.test(command) && !pressWork()) stands = again(command, params);
    if (!stands || engine?.control !== control || !putsIn(ext, command, params)) return put();
    let sent = null;
    const once = () => (sent ??= put());
    const now = leavesEnd(params).then(() => {
      if (going === now) going = null;
      void once().catch(() => undefined);
    });
    going = now;
    const done = now.then(once);
    return control.pastes?.wait(done, once) ?? done;
  };
}
