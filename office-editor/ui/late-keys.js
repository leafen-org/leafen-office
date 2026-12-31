// A letter put together out of several keys — Korean, Japanese, Chinese — and the key that ended it, for the engines.
// They take what came since they last drew all at once, and then an Enter, an arrow or a Tab right after such a letter
// is dropped as a part of its writing: on Windows, where the input method ends the letter and lets the key go on in one
// go, lines typed in Korean ran together. So the engine draws in between: the letter taken first, then the key, then
// the next letter's beginning.
//
// On Linux the input method lets such a key go on apart from the letter, and to one who types on at once it comes when
// the next letter has begun: a key while a letter is put together, which the engines leave to the input method. Lines
// ran together, in a sheet's cells too, and an arrow pressed after a letter didn't move. So the engine is told the
// letter has nothing written yet, then the key, then the letter again, as they were typed; the input method goes on with
// it all the while. Only a key it gave back is one: what it keeps, as the Enter that picks a Japanese word, comes as no
// key of any name (229), and reaches the engine no more than it did. The letter is told as the box shows it to the
// engine, which keeps a letter being put together while the engine empties it (letter-kept.js): a
// sheet's Enter, ending the cell, empties it, and the next cell takes that letter alone. Both pages that start an
// engine (craft-host.js startEngine) have it: the office's own and a page's file opened in this package (app.js).
//
// The spreadsheet has more to be through with once an entry ends. One that gives the workbook a look it had none of — its
// first time of day, date, share or sum with its thousands set apart — has it make its letters ready anew, and in the
// drawing it does so in it looks at nothing that came since the one before: the first letter of the next cell was lost
// (12 went in as 2), all that was typed meanwhile where the computer is slow, or a whole cell that came at once. So
// before the spreadsheet is handed what comes next, it draws what it still has to of the entry before.
//
// And of a drawing in which Ctrl or ⌘ went down the spreadsheet takes no letter at all, neither one typed after it nor
// one before, for whatever the key was pressed: where its pictures come slowly, what was typed into the last cells was
// gone as ⌘Z, ⌘B or ⌘C was pressed on it, and ⌘A in the cell being written chose the whole sheet. So it draws what was
// typed before it is told of the key, and the key before the next letter; and so any key that does something, but for
// those that go on to another cell: ⇧Home had the letters after it lost too. The word processor and the presentations do
// some shortcuts last of all that came in a drawing: letters and lines typed right after ⌘Z were undone with it, a
// second ⌘Z was none. So they draw a shortcut before what comes next.

import { altGr } from "./alt-gr.js";
import { asSeen, drawsOn, drawsUnseen } from "./unseen.js";
import { keepView } from "./view-kept.js";

/** The keys an input method lets go on as it ends a letter, which may come once the next has begun. */
const lateKeys = new Set(["Enter", "Tab", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

// What this page tells an engine itself, which is no input method's. Not told by the browser's own word, `isTrusted`: on
// Linux the browser's end of a letter comes untrusted, with nothing in it, and so the end of one a program types as an
// input method would, with the letter.
const told = new WeakSet();
/** Whether this page told it to an engine: of a letter that has nothing written yet, and the key that came late. */
export const toldByPage = (event) => told.has(event);

/** Whether it is what an engine takes keys by: its canvas, or its own hidden box beside it. */
export const takenByEngine = (target) => (target instanceof HTMLCanvasElement ? Boolean(target.dataset.host)
  : target instanceof HTMLInputElement && Boolean(target.parentElement?.querySelector(":scope > canvas[data-host]")));

/** The keys that end an entry whatever it is; an arrow does only one being written. */
const endsEntry = new Set(["Enter", "Tab"]);
const arrows = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
/** Those that make a shortcut of the key pressed with them. */
const commandKeys = new Set(["Control", "Meta"]);
/**
 * How many drawings the spreadsheet may take over what ends an entry: the entry's last letters, its end, the letters made
 * ready anew, one for a Tab, which waits for the letters before it — and over a language or a font given to it, for which
 * it makes them ready twice. One it has no need of costs nothing.
 */
const drawingsOfEnd = 5;
/** What only asks the spreadsheet something, which the page does as each letter comes. */
const asks = /^document\.|\.(commands|get|inspect|list|read|state|stats)$/;
/** The drawings the spreadsheet may still take over entries that ended, and over what the page had it do. */
let owed = 0;

let drawing = (at, draw) => draw();
/** Has `does` do each of the engine's drawings (`draw`) from now on, told when the browser meant it for. */
export const drawingsBy = (does) => void (drawing = does);
let drawsNow = () => undefined;
/** Has the engine draw what it was asked to at once, and answer it, and not at the browser's next picture: to a page about to go none comes. */
export const drawAtOnce = () => {
  drawsOn();
  asSeen(() => drawsNow());
};

let readiesNow = () => undefined;
/** Has the spreadsheet draw till it is through with what ended before, and with what the page had it do: ready for a letter. */
export const drawTillReady = () => asSeen(() => readiesNow());

let boxOfLetter = () => null;
/** Whether a letter is being put together for the engine now, which it was told of. */
export const letterOnItsWay = () => Boolean(boxOfLetter());

let takesLetter = () => null;
/**
 * Has the engine take the letter being put together, if one is, for not written yet, the input method going on with it:
 * answers what has it take it as it is again, or null where none is.
 */
export const letterAside = () => {
  const back = asSeen(() => takesLetter());
  return back && (() => asSeen(back));
};

let takesBack = () => undefined;
/** Has the engine take back the last letter written in its box, as by Backspace, and ready for the one in its place. */
export const takeBack = (box) => asSeen(() => takesBack(box));

/** How far apart the engine's pictures come at least while they make way for something else. */
const apart = 150;
let makesWay = () => false;
/**
 * Has the engine's pictures come seldom while `is` says so: a file is drawn to be read beside it. The page has a turn
 * after each picture, and where there is no graphics processor a picture takes it for longer than any step of that work.
 * What the engine is told meanwhile it still takes at once (drawNow).
 */
export const drawsSeldomWhile = (is) => void (makesWay = is);

let watching = false;
let wordProcessor = false;
let spreadsheet = false;

/** Has any engine started in the page from now on draw between them, and this one take a key that comes late. */
export function drawBetweenLetterAndKey(app) {
  wordProcessor = app === "wordcraft";
  spreadsheet = app === "gridcraft";
  if (watching) return;
  watching = true;
  drawsUnseen();
  const ask = window.requestAnimationFrame.bind(window);
  const drop = window.cancelAnimationFrame.bind(window);
  // The engine's next drawing, asked for and not come yet; and what it was told since the last.
  let next = null;
  // When it drew last.
  let last = 0;
  let letterEnded = false;
  let keyCame = false;
  // Whether the spreadsheet was handed anything since it last drew, a shortcut among it; and whether anything was written
  // since an entry ended.
  let handed = false;
  let shortcut = false;
  let writing = false;
  // Whether it was told of a letter since, but for one being put together, and of a key a letter after it isn't taken with;
  // and the key of the shortcut another engine was told of.
  let letters = false;
  let acted = false;
  let did = "";
  // And whether anything was pressed since it last drew.
  let pressed = false;
  const drawn = () => {
    next = null;
    letterEnded = keyCame = handed = shortcut = pressed = letters = acted = false;
    did = "";
    if (owed > 0) owed -= 1;
  };
  window.requestAnimationFrame = (draw) => {
    // The engine's own are the ones its WebAssembly made.
    if (!("_wbg_cb_unref" in draw)) return (drawsOn(), ask(draw));
    // By the number the browser gave it first, and the one it has now.
    const asked = { id: 0, now: 0, draw };
    asked.id = asked.now = ask(function come(time) {
      if (next === asked && performance.now() - last < apart && makesWay()) return void (asked.now = ask(come));
      drawn();
      drawing(time, () => draw(time));
      last = performance.now();
    });
    next = asked;
    return asked.id;
  };
  window.cancelAnimationFrame = (id) => {
    if (next?.id !== id) return drop(id);
    drop(next.now);
    next = null;
  };
  const drawNow = () => {
    if (!next) return;
    const { now, draw } = next;
    drop(now);
    drawn();
    const time = performance.now();
    drawing(time, () => draw(time));
  };
  drawsNow = drawNow;
  const its = ({ target }) => takenByEngine(target);
  // One the input method has yet is no key of the engine's.
  const keyOfIts = (event) => !event.isComposing && event.keyCode !== 229 && its(event);
  // A letter that ended is drawn before all that is said below of the key: what is told in the drawing after it.
  window.addEventListener("keydown", (event) => letterEnded && keyOfIts(event) && drawNow(), true);
  readiesNow = () => {
    while (owed > 0 && next) drawNow();
  };
  // What comes in the same drawing as an entry's end the spreadsheet keeps in its turn itself.
  const readyFor = (ends) => {
    if (!handed) readiesNow();
    handed = true;
    if (ends) owed += drawingsOfEnd;
  };
  // Before a key a drawing takes no letters with, what was typed is drawn; and the key itself before the next letter (below).
  const lettersFirst = () => {
    if (letters) drawNow();
    readiesNow();
    handed = true;
    owed = 1;
  };
  const ending = ({ key, code, ctrlKey, metaKey }) => ctrlKey || metaKey || endsEntry.has(key) || endsEntry.has(code) || (writing && arrows.has(code));
  window.addEventListener("keydown", (event) => {
    if (!spreadsheet || !its(event)) return;
    if (commandKeys.has(event.key) && !event.repeat) {
      lettersFirst();
      acted = true;
    }
    if (modifiers.has(event.key)) return;
    const { key, code, altKey } = event, held = (event.ctrlKey || event.metaKey) && !altGr(event);
    // ⇧Space chooses the row, and its own space is one of the letters not taken.
    const row = code === "Space" && event.shiftKey;
    if (row) lettersFirst();
    const letter = key.length === 1 || event.keyCode === 229 || key === "Dead";
    // In a drawing with a shortcut in it no letter is taken: it may be the shortcut's own.
    if (shortcut || (acted && letter && !held)) handed = false;
    const ends = ending(event);
    readyFor(ends);
    shortcut = row || event.ctrlKey || event.metaKey;
    // A sum begun by ⌥= is no letter: what is typed next is written over it, and a drawing with both in it lost a part.
    acted = !(letter && (!altKey || altGr(event))) && !endsEntry.has(key) && (altKey || !arrows.has(code));
    if (acted) owed = Math.max(owed, 1);
    writing = !ends && (writing || letter || key === "F2");
  }, true);
  // A press elsewhere ends an entry too, and its letting go is handed on after it; so are words that come with no key.
  for (const kind of ["pointerdown", "pointerup", "paste"]) {
    window.addEventListener(kind, (event) => {
      if (!spreadsheet || !its(event)) return;
      // A paste is lost in a drawing with a press in it, which another cell is chosen by: that is drawn first.
      if (kind === "paste" && pressed) drawNow();
      readyFor(true);
      pressed = kind !== "paste";
    }, true);
  }
  window.addEventListener("beforeinput", (event) => {
    if (!spreadsheet || !its(event)) return;
    // Words that waited for something else (keys-held.js) come with no key before them, a shortcut's own among it.
    if (event.data && (acted || shortcut)) handed = false;
    readyFor(false);
    letters ||= Boolean(event.data);
  }, true);
  for (const kind of ["keydown", "beforeinput", "compositionstart"]) {
    window.addEventListener(kind, (event) => {
      if (spreadsheet || !its(event) || modifiers.has(event.key) || (kind === "beforeinput" && !event.data)) return;
      // One pressed over and over is done but once in a drawing: two undone by two of ⌘Z were one. One held down comes
      // faster than some computers draw, and goes on as far as they do.
      const does = kind === "keydown" && (event.ctrlKey || event.metaKey || event.altKey) && !altGr(event) ? event.code : "";
      if (did && !(event.repeat && does === did)) drawNow();
      did ||= does;
    }, true);
  }
  // The letter now put together, as far as it is: none while no letter is. What this page tells the engine itself, it
  // doesn't hear.
  let letter = null;
  window.addEventListener("input", (event) => {
    if (!spreadsheet && its(event) && event.inputType === "insertText" && !event.isComposing) letters = true;
  }, true);
  window.addEventListener("compositionend", (event) => {
    if (told.has(event)) return;
    letterEnded ||= its(event);
    letter = null;
  }, true);
  window.addEventListener("compositionupdate", (event) => {
    if (!told.has(event) && its(event)) letter = event.data;
  }, true);
  window.addEventListener("compositionstart", (event) => {
    if (told.has(event) || !its(event)) return;
    letter = "";
    // In a drawing with a letter's beginning, a comment's card and a window's field drop the words typed before it.
    if (keyCame || (letters && !spreadsheet)) drawNow();
  }, true);
  const composing = () => new InputEvent("input", { isComposing: true, inputType: "insertCompositionText", bubbles: true });
  const send = (target, event) => {
    told.add(event);
    target.dispatchEvent(event);
  };
  const tell = (box, event) => {
    send(box, event);
    drawNow();
  };
  // How an engine is told the letter has nothing written yet: the word processor drops a key that comes right after a
  // letter ended, as the one that picks a Japanese word, so it is told the letter is taken away as it is being written;
  // the others are told it ended, and that it begins again after the key — the presentations, told it was taken away,
  // put a new box in for a key that came while a letter was being written, and the letter typed on was lost.
  const letterAway = (box) => {
    const ends = !wordProcessor;
    // The engine reads the box as the package shows it (letter-kept.js), the letter at its end, and is shown it as it
    // was before the letter, which the input method goes on with meanwhile.
    const own = Object.getOwnPropertyDescriptor(box, "value");
    const read = own ?? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    const shown = String(read?.get?.call(box) ?? "");
    const held = shown.endsWith(letter) ? shown.slice(0, shown.length - letter.length) : shown;
    Object.defineProperty(box, "value", { configurable: true, get: () => held, set: (text) => read?.set?.call(box, text) });
    tell(box, ends ? new CompositionEvent("compositionend", { data: "", bubbles: true }) : composing());
    if (own) Object.defineProperty(box, "value", own);
    else Reflect.deleteProperty(box, "value");
    return () => {
      if (ends) tell(box, new CompositionEvent("compositionstart", { data: "", bubbles: true }));
      tell(box, composing());
    };
  };
  boxOfLetter = () => {
    const box = document.activeElement;
    return letter !== null && box instanceof HTMLInputElement && takenByEngine(box) ? box : null;
  };
  // Taken by two at once, as a font comes while a slide's notes are put in, it is taken once, and is back as both are done.
  let takers = 0;
  let giveBack = null;
  takesLetter = () => {
    const box = boxOfLetter();
    if (!box) return null;
    if (!takers) giveBack = letterAway(box);
    takers += 1;
    return () => {
      takers -= 1;
      if (!takers) giveBack();
    };
  };
  // To the canvas: what comes to the box empties it, and the letter with it.
  const pressKey = (box, { key, code, shiftKey, ctrlKey, altKey, metaKey }) => {
    const canvas = box.parentElement?.querySelector(":scope > canvas[data-host]");
    if (!canvas) return;
    for (const type of ["keydown", "keyup"]) {
      send(canvas, new KeyboardEvent(type, { key, code, shiftKey, ctrlKey, altKey, metaKey, bubbles: true, cancelable: true }));
    }
    drawNow();
  };
  takesBack = (box) => pressKey(box, { key: "Backspace", code: "Backspace" });
  const keyBeforeLetter = (box, event) => {
    if (letter === null) return;
    const letterBack = letterAway(box);
    pressKey(box, event);
    letterBack();
  };
  window.addEventListener("keydown", (event) => {
    if (event.isComposing && event.keyCode !== 229 && lateKeys.has(event.key) && its(event) && event.target instanceof HTMLInputElement) {
      return keyBeforeLetter(event.target, event);
    }
    if (!keyOfIts(event)) return;
    keyCame = true;
  }, true);
}

/**
 * Has the spreadsheet through with what the page has it do too — make a cell bold, a share, take a font that came late —
 * before it is handed what is typed next. Once it has said it is ready: it puts its control calls on the page right after.
 */
export function drawAfterCommands(app) {
  const control = globalThis[app];
  // The word processor has another matter with what the page has it do: its view goes to the caret.
  if (app === "wordcraft" && control) keepView(control);
  if (app !== "gridcraft" || !control) return;
  // With nothing pressed it draws a command and no more: what is left of it waited for the next key, and took it along.
  // So it is asked something once it has answered, which has it draw again.
  let asked = false, again = false;
  const drawOn = () => {
    if (asked) return void (again = true);
    asked = true;
    again = false;
    void control.uiInspect().catch(() => undefined).finally(() => {
      asked = false;
      if (again) drawOn();
    });
  };
  for (const name of ["execute", "request"]) {
    const ask = control[name];
    control[name] = (command, ...rest) => {
      const answer = ask.call(control, command, ...rest);
      if (!asks.test(command)) {
        owed += drawingsOfEnd;
        void answer.then(drawOn, drawOn);
      }
      return answer;
    };
  }
}
