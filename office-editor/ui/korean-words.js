// The words of a Korean text, for the presentations: their engine takes each syllable for a word. Pressed twice, one was
// chosen — a syllable of 시장에서, and 우리 written over so was 우저희 —, and the keys that go, choose and delete by the
// word went by the letter. A word with Korean in it is all that is written together, its endings and its numbers with it,
// as the word processor's engine and the system have it. Words with none stay as the engine has them.
//
// On a Mac ⌥→ goes to the end of the word, over the spaces before it, where the engine goes to the start of the next: in
// any writing, with what stands between words, a comma in a number too, a stop of its own.
//
// Where words are chosen, a key that deletes by the word, or a Mac's ⌘⌫, deletes those: the engine passed over what was
// chosen, and took out the word beside it.
//
// The engine is asked what it chose, or where its caret is, and told what to choose instead; what a person does next waits
// for it (keys-held.js), but for a press more: what that chooses stands.
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { keysAfter, presses } from "./presses.js";
import { wordsIn } from "./slide-words.js";

const korean = /\p{Script=Hangul}/u, letter = /[\p{L}\p{M}\p{N}_]/u, latin = /\p{Script=Latin}/u, digit = /\p{Nd}/u;
/** Whether the letter at a place is of a word: a hyphen and an apostrophe are among Latin letters, a point and a comma among digits. */
function inWord(letters, at) {
  const [one, before, after] = [letters[at] ?? " ", letters[at - 1] ?? " ", letters[at + 1] ?? " "];
  if (letter.test(one)) return true;
  const among = /[-'’]/u.test(one) ? latin : /[.,]/u.test(one) ? digit : null;
  return Boolean(among?.test(before) && among.test(after));
}
/** The word the letter at a place is of, from its start to its end, where it has Korean in it; null elsewhere. */
export function koreanWord(letters, at) {
  if (!inWord(letters, at)) return null;
  let start = at, end = at + 1;
  while (start > 0 && inWord(letters, start - 1)) start -= 1;
  while (end < letters.length && inWord(letters, end)) end += 1;
  return letters.slice(start, end).some((one) => korean.test(one)) ? [start, end] : null;
}

const isSpace = (one) => one !== undefined && /\s/u.test(one);
/** Where the engine's keys by the word go from a place, out of a word with Korean in it: over the spaces after it, and to its start over those before the place. Null where there is none. */
const goes = {
  after(letters, at) {
    let [, to] = koreanWord(letters, at) ?? [];
    while (isSpace(letters[to])) to += 1;
    return to ?? null;
  },
  before(letters, at) {
    let from = at;
    while (isSpace(letters[from - 1])) from -= 1;
    return koreanWord(letters, from - 1)?.[0] ?? null;
  },
};
/** Chinese and Japanese, of which the engine takes each letter for a word. */
const each = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
/** Where the word at a place, or the next after it, ends, as ⌥→ has it on a Mac; null at a paragraph's end. */
function wordsEnd(letters, at) {
  let to = at;
  while (isSpace(letters[to])) to += 1;
  if (to >= letters.length) return to > at ? to : null;
  if (each.test(letters[to])) return to + 1;
  const written = (at) => inWord(letters, at) && letters[at] !== ",", word = written(to);
  do to += 1; while (to < letters.length && !isSpace(letters[to]) && !each.test(letters[to]) && written(to) === word);
  return to;
}
const byKey = { ArrowRight: "after", Delete: "after", ArrowLeft: "before", Backspace: "before" };
const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
/** ⌥ on a Mac, Ctrl elsewhere: the engine knows them by Ctrl alone, on a Mac too, and may have been handed one so. */
const byTheWord = ({ altKey, ctrlKey, metaKey }) => !metaKey && (mac ? altKey !== ctrlKey : ctrlKey && !altKey);
/** ⌘⌫ on a Mac, which the engine knows as ⌥⌫. */
const byTheLine = ({ key, altKey, ctrlKey, metaKey }) => mac && key === "Backspace" && metaKey && !altKey && !ctrlKey;

/** What the engine has chosen in its words, with the letters of its paragraphs; null where its caret is in none, or a window of its own has the keys. */
async function chosenIn(control) {
  const [{ selection: { text } }, slide, { dialog }] = await Promise.all([control.execute("document.inspect", {}), control.execute("slide.inspect", {}), control.uiInspect()]);
  return dialog || !text ? null : { ...text, paragraphs: wordsIn(slide, text) };
}
const same = ([p, c], [q, d]) => p === q && c === d;

let engine = null;
/** The person's last press. */
let press = null;
/** The keys the engine was given back, which are its own. */
const givenBack = new WeakSet();
/** Whether it is being asked for a key. */
let asked = false;

/** Has what a second press chose, and what was dragged over after it, be of whole words, once the engine has chosen it. */
async function chooseWords(control, one) {
  // The engine is told of the letting go after this.
  await new Promise((done) => setTimeout(done));
  drawAtOnce();
  const { anchor, caret, paragraphs } = (await chosenIn(control)) ?? {};
  if (press !== one || !anchor || same(anchor, caret)) return;
  const forth = anchor[0] < caret[0] || (anchor[0] === caret[0] && anchor[1] < caret[1]);
  const [[p, from], [q, to]] = forth ? [anchor, caret] : [caret, anchor];
  const start = [p, koreanWord(paragraphs[p], from)?.[0] ?? from], end = [q, koreanWord(paragraphs[q], to - 1)?.[1] ?? to];
  if (start[1] === from && end[1] === to) return;
  await control.execute("text.select", forth ? { anchor: start, caret: end } : { anchor: end, caret: start });
}

/** Does what a key by the word does, to what is chosen or by the Korean word its caret is at, or gives the engine the key, as it knows it where words are written. */
async function goByWord(control, event) {
  const { key, code, keyCode, shiftKey, ctrlKey, altKey, metaKey, target } = event, takes = key === "Delete" || key === "Backspace";
  // It answers before it takes the keys it was told of since its last picture, as the one before this.
  drawAtOnce();
  const { anchor, caret, paragraphs } = (await chosenIn(control).catch(() => null)) ?? {};
  // Sent, it is before whatever comes to the engine from then on, as are those below.
  if (takes && caret && !same(anchor, caret)) return void control.execute("text.delete", {}).catch(() => undefined);
  const go = mac && key === "ArrowRight" ? wordsEnd : goes[byKey[key]];
  const to = caret && !metaKey ? go(paragraphs[caret[0]], caret[1]) : null;
  if (to === null) {
    control.pastes.tellKey(target, { key, code, keyCode, shiftKey, ctrlKey: ctrlKey || (Boolean(caret) && !metaKey), altKey: altKey && !caret, metaKey, bubbles: true, cancelable: true }, givenBack);
    return;
  }
  const there = [caret[0], to];
  void control.execute("text.select", { anchor: takes || shiftKey ? anchor : there, caret: there }).catch(() => undefined);
  if (takes) void control.execute("text.delete", {}).catch(() => undefined);
}

/** Hears what comes to the engine before whatever keeps it waiting does: it is read before an engine starts (keys-held.js keepKeysInOrder). */
function hear() {
  const on = (kind, heard) => window.addEventListener(kind, (event) => engine && takenByEngine(event.target) && !engine.pastes?.holds(event) && heard(event), true);
  on("pointerdown", (event) => { press = event; });
  on("pointerup", () => presses() === 2 && keysAfter(engine, chooseWords(engine, press)));
  window.addEventListener("keydown", (event) => {
    if (!engine?.pastes || givenBack.has(event) || !takenByEngine(event.target) || !byKey[event.key] || !(byTheWord(event) || byTheLine(event))) return;
    if (event.isComposing || event.keyCode === 229 || (event.shiftKey && !event.key.startsWith("Arrow"))) return;
    // Held down, a key comes faster than the engine answers: it goes no further than it is held.
    const over = asked && event.repeat;
    if (!over && engine.pastes.holds(event)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (over) return;
    asked = true;
    void engine.pastes.wait(goByWord(engine, event).finally(() => { asked = false; }));
  }, true);
}
if (globalThis.window) hear();

/** Has the presentations choose, go and delete by the Korean word, and not by its syllables, and go to a word's end by ⌥→ on a Mac. */
export function goesByKoreanWords(control, ext) {
  engine = ext === "pptx" ? control : null;
}
