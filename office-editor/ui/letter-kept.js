// An engine reads what is typed from a hidden box beside its canvas and empties
// the box as it sees fit: as it takes a key, and at the end of a frame in which
// what has the keys changed — the spreadsheet's cell as it begins to be typed
// in. By then a letter put together out of several keys — Korean, Japanese,
// Chinese — may have begun in the box: on Linux the input method ends one
// letter and begins the next with one key. The box emptied under it, the
// browser lost the input method: that letter was gone, and every letter typed
// after it went nowhere till the box was left, while Enter still went on from
// cell to cell. So a box keeps the letter being put together, and the engine
// is shown the box as it asked for it: what the box held before the letter is
// hidden from it till it empties the box once no letter is being put together.
//
// And a word an input method was still asking about — Japanese, with one of
// its words chosen to be changed; Chinese, with the caret within what it is
// spelled by — is written as the person goes elsewhere, and stays chosen in
// the box, or the caret within it, where nobody sees it: the next letter took
// its place, and the engine took the word out of the file. So once a word is
// written, the box's caret is after it, as the engine's is.
//
// Safari on a Mac tells of no letter being put together in Korean: a key's letter is written as any other, and the next
// key writes 나 over the ㄴ before it — where that is in the box still. The engine empties the box as the first letter
// begins a cell, as Shift is pressed for ㅆ, and as a slide's notes are put in the file: 나라 typed on a cell was ㄴㅏ라.
// So such a letter stays in the box too, the engine shown the box without it; and once another is written over it, the
// engine is had take the one it wrote back, as by Backspace, and is shown the other.

import { takeBack, toldByPage } from "./late-keys.js";

const proto = HTMLInputElement.prototype;
const value = Object.getOwnPropertyDescriptor(proto, "value");
const ends = ["selectionStart", "selectionEnd"].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)]);
/** A Korean letter, or a part of one. */
const korean = /^[\u3131-\u3163\uac00-\ud7a3]$/u;
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
/** What writes a letter with none being put together. Safari writes one over the one before it by the second, and an iPhone takes that away by the third first. */
const [writes, writesOver, takesAway] = ["insertText", "insertReplacementText", "deleteContentBackward"];

/** Whether an event writes with no letter being put together. */
export const writtenAlone = ({ inputType, isComposing }) => !isComposing && (inputType === writes || inputType === writesOver);

/** What is kept of each box: how the engine is shown it while what is written in it waits (keys-held.js). */
const kept = new WeakMap();
export const boxKept = (box) => kept.get(box);

function keep(box) {
  // Where the letter being put together began in the box, if one is; and how much of the box the engine isn't shown.
  let letterAt = -1;
  let hidden = 0;
  // Where a Korean letter stands that was written with none being put together, which the next key may write over; and which.
  let openAt = -1;
  let openIs = "";
  // What the engine is shown before what is in the box, that isn't: typed on its canvas and given to it as written there.
  // Shown the box without it as the letter after it began, the engine took it out again.
  let front = "";
  // While what is written waits for a paste before it, what the engine is shown in its place, and has it be.
  let shown = null;
  // An input method's, or a program's typing as one would: what the page tells the engine itself, of a key that came late
  // (late-keys.js), begins and ends no letter. Not the browser's word, `isTrusted`: on Linux its end of a letter comes
  // untrusted with nothing in it, and a box kept every letter typed till it was left.
  box.addEventListener("compositionstart", (event) => {
    if (toldByPage(event)) return;
    const at = ends[0][1].get.call(box);
    letterAt = at ?? value.get.call(box).length;
    openAt = -1;
  }, true);
  const caretAfter = () => {
    const { length } = value.get.call(box);
    if (letterAt < 0 && ends.some(([, own]) => own.get.call(box) !== length)) box.setSelectionRange(length, length);
  };
  box.addEventListener("compositionend", (event) => {
    if (toldByPage(event)) return;
    letterAt = -1;
    caretAfter();
  }, true);
  // The browser chooses in it anew as it is left.
  box.addEventListener("blur", caretAfter, true);
  /** Whether an event writes another letter over the one at `at`, or takes that away: an input method that is done with one writes the same once more. */
  const goesOver = ({ data, inputType, isComposing }, at) => !isComposing && (inputType === takesAway || (inputType === writesOver && data !== value.get.call(box).charAt(at)));
  box.addEventListener("beforeinput", (event) => {
    if (openAt < 0 || openAt >= hidden || shown !== null || !goesOver(event, openAt)) return;
    hidden = openAt;
    takeBack(box);
  }, true);
  box.addEventListener("input", (event) => {
    if (letterAt >= 0 || shown !== null || toldByPage(event)) return;
    const { data, inputType } = event, all = value.get.call(box), was = openIs;
    hidden = Math.min(hidden, all.length);
    openAt = writtenAlone(event) && korean.test(data ?? "") ? (ends[0][1].get.call(box) ?? all.length) - 1 : -1;
    openIs = openAt < 0 ? "" : data;
    // Done with a letter, the input method writes the same once more: to the engine that was one more thing to undo.
    if (inputType === writesOver && openIs && openIs === was) event.stopImmediatePropagation();
  }, true);
  box.addEventListener("keydown", (event) => {
    if (openAt < 0 || event.isComposing || event.keyCode === 229) return;
    // Of a letter being put together an engine hears no key: with this one, 이 goes on to 있.
    if (event.key === "Shift") Object.defineProperty(event, "isComposing", { value: true });
    else if (!modifiers.has(event.key)) openAt = -1;
  }, true);
  Object.defineProperty(box, "value", {
    configurable: true,
    get() {
      return shown ?? front + value.get.call(this).slice(hidden);
    },
    set(text) {
      if (shown !== null) {
        shown = text;
        return;
      }
      front = "";
      if (text === "" && (letterAt >= 0 || openAt >= 0)) {
        hidden = letterAt >= 0 ? letterAt : value.get.call(this).length;
        return;
      }
      hidden = 0;
      value.set.call(this, text);
    },
  });
  for (const [name, own] of ends) {
    Object.defineProperty(box, name, {
      configurable: true,
      get() {
        if (shown !== null) return shown.length;
        const at = own.get.call(this);
        return at === null ? at : front.length + Math.max(0, at - hidden);
      },
      set(at) {
        if (shown === null) own.set.call(this, at === null ? at : Math.max(0, at - front.length) + hidden);
      },
    });
  }
  kept.set(box, {
    /** Where in the box a Korean letter stands that this event writes another over, or takes away; -1 for one that does neither. */
    over: (event) => {
      const [from, to] = ends.map(([, own]) => own.get.call(box)), at = from === to ? from - 1 : from;
      return goesOver(event, at) && korean.test(value.get.call(box).charAt(at)) ? at : -1;
    },
    /** While what is written waits: takes the letter before it, which was written over since, from the engine, which knows of it by the box it was shown, or by a key. */
    takeLast: () => (korean.test(shown.slice(-1)) ? (shown = shown.slice(0, -1)) : takeBack(box)),
    /** Nothing is written over the last letter any more: it was pressed elsewhere, or the box is left. */
    done: () => (openAt = -1),
    /** All that is written in the box, whatever the engine is shown of it. */
    written: () => value.get.call(box),
    /** From now on the engine is shown the box as it is to it now, whatever is written in it, till it is `given` it. */
    hold: () => (shown ??= front + value.get.call(box).slice(hidden)),
    show: (text) => (shown = text),
    /** The engine has all that was written, the last of it `alone` (writtenAlone): the box is its again, the letter being put together from `at` on, if one is, left as it is. */
    given: (at, alone) => {
      const text = shown;
      shown = null;
      const all = value.get.call(box);
      hidden = 0;
      front = "";
      if (at < 0) {
        if (all !== text) value.set.call(box, text);
        openAt = alone && korean.test(text.slice(-1)) ? text.length - 1 : -1;
        openIs = openAt < 0 ? "" : text.slice(-1);
        return;
      }
      letterAt = at;
      if (all.endsWith(text)) return void (hidden = all.length - text.length);
      hidden = at;
      const letter = all.slice(at);
      if (text.endsWith(letter)) front = text.slice(0, text.length - letter.length);
    },
    /** The letter being put together, whose beginning the engine was told of late, was for nothing after all: it goes from the box; answers whether there is one. */
    forNothing: () => {
      if (letterAt < 0) return false;
      value.set.call(box, value.get.call(box).slice(0, letterAt));
      letterAt = -1;
      return true;
    },
    /** The letter being put together began at `at`, whenever the engine was told of it. */
    begins: (at) => {
      letterAt = at;
      hidden = Math.min(hidden, at);
    },
  });
}

/** Has each box the engine starting on `canvas` puts beside it keep a letter being put together. */
export function keepLetterInBox(canvas) {
  const place = canvas.parentElement;
  if (!place) return;
  const watch = (box) => {
    if (!(box instanceof HTMLInputElement) || box.parentElement !== place || kept.has(box)) return;
    keep(box);
  };
  // A letter is put together in the box that has the keys. One put there anew may have them, and a letter begun in it, before
  // the browser says so (focusin): what was typed there as it waited for something else was nobody's.
  new MutationObserver((changed) => changed.forEach(({ addedNodes }) => addedNodes.forEach(watch))).observe(place, { childList: true });
  place.addEventListener("focusin", (event) => watch(event.target), true);
  const done = (box) => kept.get(box)?.done();
  place.addEventListener("pointerdown", () => done(document.activeElement), true);
  place.addEventListener("focusout", (event) => done(event.target), true);
  for (const box of place.querySelectorAll(":scope > input")) watch(box);
}
