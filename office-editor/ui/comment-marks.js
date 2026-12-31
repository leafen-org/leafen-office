// Where a comment begins and ends in a document, and a bookmark, stands a mark that nobody sees. The word processor counts
// each as a letter: Backspace after a word commented on took the mark away and not a letter, and in the file saved the
// comment was on nothing, gone for whoever opened it in another program; an arrow stood still at each; what was
// written right after a comment went into the middle of the word; and what was taken out, or written over, from before a
// comment's words on into them, or from them on, took the mark between along, and the comment was on the rest of the
// line, or on nothing. So before a key that goes by letters is the engine's, the caret is put past the marks between it
// and the letter the key is for — it is seen in the same place on either side of them —, and of what is chosen the words
// alone go where a comment goes on past it (marked-letters.js), in as many stretches as there are, undone as one
// (steps-together.js).
//
// Asked only where it matters: what the paragraph the caret is in holds is read once nothing has come for a moment, and
// in one with no marks a key is the engine's as it comes. A key that comes before that waits for the answer, and what
// comes after it for the key (keys-held.js); a letter only where something may be chosen for it to be written over.
//
// A file has where a comment is all the same, one written here before or by what takes a mark along yet: comment-ends.js.
//
// A page's break before the caret's paragraph, or at its end, is one more thing a key is asked about first, and the caret
// rests at no place after one (page-break.js).
import { altGr } from "./alt-gr.js";
import { clipboardEvent } from "./clipboardEvent.js";
import { beforeWriting, gave, keysWait, sinceLeft, tellNow } from "./keys-held.js";
import { drawAtOnce, takenByEngine } from "./late-keys.js";
import { tellKnown } from "./mac-arrows.js";
import { aimed, byWords, cutsOf, erasing, goesOn, joinedPieces, moving, pieceAt, piecesOf, placeAround, placeOf, roomFor, unread } from "./marked-letters.js";
import { afterBreak, atBreak, atLineStart, breakBefore, overBreak, pastBreak } from "./page-break.js";
import { stepsTogether } from "./steps-together.js";

/** How long nothing has to have come before the paragraph is read. */
const restsFor = 120;
/** What only asks the engine something, or has it save. */
const asks = /^document\.|^file\.save$|\.(?:changes|commands|comments|get|info|inspect|list|read|state|stats|undoHistory)$/u;
/** What the menus and the clipboard have written over what is chosen, and taken out. */
const replaces = /^edit\.(?:cut|paste|pasteText|pasteMerge)$/u;
/** The keys after which nothing is chosen, by themselves. */
const letsGo = new Set(["Enter", "Home", "End", "ArrowUp", "ArrowDown", "PageUp", "PageDown"]);
/** How many paragraphs are read at once of what is chosen, from its beginning and from its end; and how many commands are sent at once: an engine keeps no more than 64 waiting. */
const atEachEnd = 24, atOnce = 48;
/** How many marks a word is looked past for its end. */
const mostInWord = 12;

/** The page was left while something was asked: it has been done without the answer, and nothing is by it (keys-held.js). */
const late = new Error("The page was left before the engine answered.");
/** Null in place of an answer that doesn't come, but for one that comes too late. */
const orNull = (error) => {
  if (error === late) throw error;
  return null;
};
/** Answered by the drawing after the next: that is now, where nobody waits for a picture. */
async function soon(asked) {
  const left = sinceLeft();
  // What is asked is with the engine a few promises later.
  for (let promises = 0; promises < 16; promises += 1) await null;
  drawAtOnce();
  const answer = await asked;
  if (left()) throw late;
  return answer;
}

/** `control` is the engine's own, once it is ready. */
export function keepMarks(control) {
  const ask = control.execute.bind(control), same = (one, other) => JSON.stringify([one.story, one.path]) === JSON.stringify([other.story, other.path]);
  /** What the caret's paragraph holds, and where in it the caret is, as last read; null once anything came that may have changed it. */
  let known = null;
  /** The first and the last of the paragraphs chosen with it, where none holds a mark; and what a command alone has chosen since. */
  let clean = null, ranged = null;
  /** The paragraph the caret was last in. */
  let where = null;
  /** The key pressed last and how often it can come again, as it is held down. */
  let held = null;
  /** Whether something may be chosen, while that isn't known. */
  let chosen = true;
  let resting = 0;
  let came = 0;
  let telling = false;
  /** The arrow the caret came by to where it is, and what heard it; null where it came another way. And whether the mouse is down. */
  let arrow = null, pressed = false;
  const steps = stepsTogether(ask);

  /** Reads it now. With the keys in a comment's card, or a window of the engine's, there is nothing to say of the caret. */
  const look = async (again = (asked) => asked) => {
    // Most often it is the paragraph it was, asked for along with where the caret is.
    const was = where;
    const [{ focused }, { anchor, focus }, likely] = await again(Promise.all([control.uiInspect(), ask("document.selection", {}),
      was && ask("document.paragraph", was).catch(() => null)]));
    if (focused === false) return { away: true };
    const now = where = { story: focus.story, path: focus.path };
    const { paragraph, resolved } = likely && same(was, now) ? likely : await again(ask("document.paragraph", now));
    const read = piecesOf(paragraph), apart = same(anchor, focus) ? null : anchor;
    return { ...read, plain: !read.pieces.some(({ mark }) => mark), apart, anchor: apart ? -1 : pieceAt(read, anchor.off), focus: pieceAt(read, focus.off),
      rightward: Boolean(resolved?.bidi), where: now, own: paragraph };
  };
  const beside = (one, other) => one.path.length === other.path.length && same({ ...one, path: one.path.slice(0, -1) }, { ...other, path: other.path.slice(0, -1) });
  /** Whether there is no mark in what is chosen from one place to another, as was read. */
  const free = (one, other) => clean !== null && [one, other].every((at) => beside(at, clean[0]) && at.path.at(-1) >= clean[0].path.at(-1) && at.path.at(-1) <= clean[1].path.at(-1));
  /** A reading with all that is chosen in it, from another paragraph on too; null where it isn't in paragraphs one after another, as in a table's cells. */
  const whole = async (read, again = soon) => {
    const { apart, focus, where: { story, path }, rightward } = read;
    if (!apart) return read;
    if (!beside(apart, read.where)) return null;
    const [first, last] = [apart.path.at(-1), path.at(-1)].sort((one, other) => one - other), many = last - first + 1, all = many <= 2 * atEachEnd;
    const reads = await again(Promise.all(Array.from({ length: all ? many : 2 * atEachEnd }, (_, n) => {
      const it = { story, path: [...path.slice(0, -1), all || n < atEachEnd ? first + n : last + 1 + n - 2 * atEachEnd] };
      return ask("document.paragraph", it).then(({ paragraph }) => ({ ...piecesOf(paragraph), where: it })).catch(() => null);
    })));
    if (!reads[0] || !reads.at(-1)) return null;
    const line = joinedPieces(all ? reads : reads.toSpliced(atEachEnd, 0, unread)), before = line.pieces.length - reads.at(-1).pieces.length;
    const on = apart.path.at(-1) === first, from = on ? pieceAt(reads[0], apart.off) : before + pieceAt(reads.at(-1), apart.off);
    return { ...line, rightward, anchor: from, focus: on ? before + focus : focus };
  };
  /** A reading with the word chosen that a key by words is for: a mark in a word is no end of it, as it is to the engine. */
  const word = async (read, event) => {
    const { pieces, focus, rightward } = read, on = goesOn(event, rightward), beyond = (piece) => pieces[on ? piece : piece - 1], step = on ? 1 : -1;
    let at = focus;
    for (let marks = 0; marks < mostInWord; marks += 1) {
      const from = at;
      while (beyond(at)?.mark) at += step;
      if (!beyond(at) || marks && (at === from || beyond(at).space || pieces[on ? from - 1 : from]?.space)) {
        at = from;
        break;
      }
      const goes = on === rightward ? "caret.wordLeft" : "caret.wordRight";
      const [, , { focus: to }] = await soon(Promise.all([ask("caret.set", { pos: placeOf(read, at) }), ask(goes, {}), ask("document.selection", {})]));
      const next = same(to, read.where) ? pieceAt(read, to.off) : on ? pieces.length : 0;
      if (on ? next <= at : next >= at) break;
      at = next;
    }
    return { ...read, anchor: focus, focus: at, word: true };
  };
  /** Whether more has to be read for a key than is known. */
  const needs = (read, event) => erasing.has(event.key) && !read.away && (read.apart !== null && !free(read.apart, read.where) || byWords(event) && !read.plain && read.anchor === read.focus);
  const aim = (read, event) => (!read || read.away || read.apart && erasing.has(event.key) ? null : aimed(read, read, event));

  const rests = () => {
    const turn = (came += 1);
    window.clearTimeout(resting);
    resting = window.setTimeout(async () => {
      // The engine answers before it takes a key that waits for the same drawing: asked twice, it has taken it.
      const read = await ask("document.selection", {}).then(() => look()).catch(() => null);
      const line = read && !read.away ? await whole(read, (asked) => asked).catch(() => null) : null;
      if (turn !== came) return;
      known = read;
      const ends = line && line.pieces.every(({ mark, at }) => !mark && at !== undefined) ? [read.apart ?? read.where, read.where] : null;
      clean = ends && ends.toSorted((one, other) => one.path.at(-1) - other.path.at(-1));
      if (read && !pressed && atBreak(read) === 1) void leavesBreak(read, arrow, () => turn === came).catch(() => undefined);
    }, restsFor);
  };
  /** `on` of a command that only chooses: what it chooses. */
  const unknown = (may = true, on = null) => {
    known = held = null;
    ranged = on;
    if (!on) clean = null;
    chosen = may;
    rests();
  };

  const tell = (target, event) => {
    telling = true;
    for (const kind of ["keydown", "keyup"]) tellKnown(target, new KeyboardEvent(kind, event));
    telling = false;
    drawAtOnce();
  };
  /** The caret come to rest between a page's break and the end of the paragraph it ends: on by the arrow it came by, else before the break. */
  const leavesBreak = async (read, by, still = () => true) => {
    if (!(await soon(afterBreak(ask, read))) || !still()) return;
    arrow = null;
    if (by) {
      tell(by.target, by.event);
      return unknown(false);
    }
    const last = read.pieces.length - 1;
    known = { ...read, anchor: last, focus: last };
    await soon(ask("caret.set", { pos: placeOf(read, last) }));
  };
  /** Hands the engine an arrow up or down, and has the caret where it is to rest before what is typed on at once is written. */
  const settles = async (by) => {
    tell(by.target, by.event);
    unknown(false);
    const read = await soon(ask("document.selection", {})).then(() => look(soon));
    if (atBreak(read) === 1) await leavesBreak(read, by);
  };

  /** Takes stretches of a line out, the last first, so that the others are where they were, all of it one undo, with what is written in their place where it `goesOn`. */
  const takeOut = async (line, cuts, goesOn) => {
    unknown(false);
    gave();
    const calls = cuts.toReversed().flatMap(([from, to]) => [["select.range", { anchor: placeOf(line, from), focus: placeOf(line, to) }], ["text.delete", {}]]);
    for (let from = 0; from < calls.length; from += atOnce) {
      const told = await soon(Promise.all([...calls.slice(from, from + atOnce), ["edit.undoHistory", {}]].map(([command, given]) => ask(command, given).catch(() => null))));
      if (from + atOnce >= calls.length) steps.made(cuts.length, told.at(-1), goesOn);
    }
  };
  /**
   * Has what is chosen ready to be written over (`writes`), or cut: what goes of it in one stretch is chosen for the engine
   * to do so itself, and of more there is nothing left but the caret where the first was. Answers whether it was taken out;
   * `first` is done before it is.
   */
  const ready = async (writes, first = async () => undefined) => {
    // What came before it is the engine's first.
    drawAtOnce();
    const now = await look(soon);
    const line = now.away ? null : await whole(now);
    if (!line || line.anchor === line.focus) return false;
    const from = Math.min(line.anchor, line.focus), to = Math.max(line.anchor, line.focus), cuts = cutsOf(line.pieces, from, to, writes);
    if (cuts.length > 1) {
      await first();
      await takeOut(line, cuts, writes);
      return true;
    }
    const [start, end] = cuts[0] ?? [from, from];
    if (start !== from || end !== to) await soon(ask("select.range", { anchor: placeOf(line, start), focus: placeOf(line, end) }));
    unknown(false);
    return false;
  };
  const nameOf = ({ key, shiftKey, ctrlKey, altKey, metaKey }) => [key, shiftKey, ctrlKey, altKey, metaKey].join();
  /** What is known of the next of the same key, once this one is the engine's, from where it stood. */
  const goes = (from, event) => {
    unknown(moving.has(event.key) && event.shiftKey);
    if (from && !from.away && !needs(from, event)) held = { name: nameOf(event), room: roomFor(from, from.focus, event, from.rightward) };
  };
  /** Tells the page around of a key done here, by which it saves, and looks again at what there is: the engine doesn't hear of it. */
  const done = new WeakSet();
  const tellPage = (target, event, kinds = ["keydown", "keyup"]) => {
    telling = true;
    for (const kind of kinds) {
      const told = new KeyboardEvent(kind, event);
      done.add(told);
      tellKnown(target, told);
    }
    telling = false;
  };
  for (const kind of ["keydown", "keyup"]) document.addEventListener(kind, (event) => done.has(event) && event.stopImmediatePropagation(), true);
  /** `asIs` tells the engine the key, once. */
  const press = async (target, event, read, asIs) => {
    // What came before it is the engine's first.
    if (!read) drawAtOnce();
    let from = read ?? await look(soon).catch(orNull);
    const over = from && pastBreak(from, event) ? await soon(overBreak(ask, from, event)).catch(orNull) : null;
    if (over) {
      await soon(over.caret ? ask("caret.set", { pos: over.caret }) : ask("select.range", over)).catch(orNull);
      if (!over.caret) asIs();
      return unknown(false);
    }
    if (from && needs(from, event)) from = await (from.apart ? whole(from) : word(from, event)).catch(orNull);
    const to = aim(from, event), chosenIn = ({ pieces, anchor, focus }) => cutsOf(pieces, Math.min(anchor, focus), Math.max(anchor, focus));
    const cuts = to?.cuts ?? (from?.word ? chosenIn(from) : []);
    if (cuts.length) {
      asIs.done = true;
      await takeOut(from, cuts, false);
      return tellPage(target, event);
    }
    const at = to ? { ...from, ...to } : from, broken = at && atLineStart(at, event) ? await soon(breakBefore(ask, at)).catch(orNull) : null;
    if (broken) {
      await soon(ask("select.range", { anchor: broken.anchor, focus: broken.focus })).catch(orNull);
      from = null;
    } else if (to) {
      await soon(ask("select.range", { anchor: to.anchor < 0 ? from.apart : placeOf(from, to.anchor), focus: placeOf(from, to.focus) })).catch(orNull);
      from = at;
    }
    asIs();
    // The break taken alone, the caret is where it was still.
    if (broken?.alone) await soon(ask("caret.set", { pos: { story: "body", path: [broken.anchor.path[0] + 1], off: 0 } })).catch(() => undefined);
    goes(from, event);
  };

  /** Heard at once, or, from the document on, only what the page around doesn't do itself. */
  const hear = (kinds, heard, from = window) => {
    for (const kind of kinds) from.addEventListener(kind, (event) => !telling && takenByEngine(event.target) && heard(event), true);
  };
  /** The keys taken from the engine: let go of, they are no news to it, which would hold what is held with them for held on. */
  const taken = new Set();
  const takes = (event, work, unasked) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "keydown") taken.add(event.code);
    void keysWait(work, unasked).catch(() => undefined);
  };
  hear(["keyup"], (event) => taken.delete(event.code) && event.stopImmediatePropagation());
  hear(["keydown"], (event) => {
    const { key, target, isComposing, keyCode, metaKey, shiftKey, ctrlKey } = event;
    if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(key)) return;
    arrow = key.startsWith("Arrow") && !shiftKey && !byWords(event) ? { target, event } : null;
    if (isComposing || keyCode === 229 || (key.length === 1 && !metaKey && (!ctrlKey || altGr(event)))) return;
    if (!erasing.has(key) && !moving.has(key) || metaKey && moving.has(key) || shiftKey && key === "Delete") {
      return arrow && !event.repeat ? takes(event, settles(arrow)) : unknown(!letsGo.has(key) || shiftKey);
    }
    if (held?.name === nameOf(event) && held.room > 0) {
      held.room -= 1;
      known = null;
      return rests();
    }
    if (known && !needs(known, event) && !aim(known, event) && !atLineStart(known, event) && !pastBreak(known, event)) return goes(known, event);
    const asIs = () => {
      if (asIs.done) return;
      asIs.done = true;
      tell(target, event);
    };
    takes(event, press(target, event, known, asIs), asIs);
  });
  // Letters bring no marks: a paragraph with none has none, but for one they join to another, written over both.
  hear(["input", "compositionend"], () => {
    held = null;
    if (!known?.plain || known.apart) unknown(false);
    chosen = false;
  });
  hear(["paste", "cut", "pointerdown", "pointerup"], () => ((arrow = null), unknown()));
  for (const kind of ["pointerdown", "pointerup", "pointercancel"]) window.addEventListener(kind, () => void (pressed = kind === "pointerdown"), true);

  /** Whether what is written now may be written over something a mark in which stays. */
  const overMarks = () => (known ? !known.away && (known.apart !== null ? !free(known.apart, known.where) : !known.plain && known.anchor !== known.focus)
    : chosen && !(ranged && free(ranged.anchor, ranged.focus)));
  /** Whether an event is something written: a letter, by whichever of the browser's ways, or an Enter; the engine's canvas alone takes letters as keys. */
  const writes = ({ type, inputType, key, target, isComposing, ctrlKey, metaKey, altKey }) => (type === "keydown"
    ? !isComposing && !ctrlKey && !metaKey && !altKey && (key === "Enter" || key.length === 1 && target instanceof HTMLCanvasElement)
    : type === "compositionstart" || type === "beforeinput" && !isComposing && ["insertText", "insertReplacementText", "insertFromDictation"].includes(inputType));
  beforeWriting((event) => (event === undefined || writes(event)) && overMarks() && void keysWait(ready(true)).catch(() => undefined));
  // Where the page around has no Cut of its own (the office's asks for `edit.cut`), what is cut in stretches is copied first.
  const tellClipboard = (target, kind) => {
    telling = true;
    tellNow(target, clipboardEvent(kind, new DataTransfer()));
    telling = false;
  };
  hear(["cut"], (event) => {
    const { target } = event;
    takes(event, ready(false, async () => {
      tellClipboard(target, "copy");
      // The engine asks itself what is chosen, and copies that as it next draws.
      for (let drawings = 0; drawings < 2; drawings += 1) await soon(ask("document.selection", {}));
    }).catch(() => false).then((out) => out || tellClipboard(target, "cut")));
  }, document);
  hear(["keydown"], (event) => {
    const { key, code, target, ctrlKey, metaKey, altKey, shiftKey } = event, is = (letter) => key.toLowerCase() === letter || code === `Key${letter.toUpperCase()}`;
    const way = !(ctrlKey || metaKey) || altKey ? null : is("z") ? (shiftKey ? "redo" : "undo") : is("y") && !shiftKey ? "redo" : null;
    if (!way || !steps.holds()) return;
    takes(event, (async () => {
      if ((await soon(control.uiInspect())).focused !== false) {
        gave();
        await steps.step(way);
        // It heard of the key as it was pressed.
        return tellPage(target, event, ["keyup"]);
      }
      return tell(target, event);
    })());
  }, document);

  for (const name of ["execute", "request"]) {
    const told = control[name];
    control[name] = (command, ...rest) => {
      const tell = () => {
        if (!asks.test(command)) unknown(true, command === "select.range" && rest[0]?.anchor && rest[0].focus ? rest[0] : null);
        return told.call(control, command, ...rest);
      };
      if (name === "request") return tell();
      if (steps.holds() && ["edit.undo", "edit.redo"].includes(command)) return unknown(), keysWait(steps.step(command.slice("edit.".length)));
      if (!replaces.test(command) || !overMarks()) return tell();
      const cuts = command === "edit.cut";
      let copied, sent;
      const once = () => (sent ??= tell());
      return keysWait(ready(!cuts, async () => cuts && (copied = await soon(ask("edit.copy", {})))).catch(() => false).then((out) => (out && cuts ? copied : once())), once);
    };
  }

  /**
   * Past the end of what a comment was just put on (`{ id }`), where what is written next goes — or, with nothing chosen
   * for it, where the caret stood then (`at`), as in the middle of the word it took —; or, of a bookmark just made
   * (`{ name }`), chosen as they were, the words it is on. The engine leaves both where they were by its count before the
   * marks came.
   */
  control.pastMark = async ({ id, name, at }) => {
    const { anchor, focus } = await ask("document.selection", {});
    for (const { story, path } of same(anchor, focus) ? [focus] : [focus, anchor]) {
      const read = { ...piecesOf((await ask("document.paragraph", { path, story })).paragraph), where: { story, path } }, pos = (piece) => placeOf(read, piece);
      const found = (opens) => read.pieces.findIndex(({ mark }) => mark?.opens === opens && (id === undefined ? mark.of === "bookmark" && mark.id === name : mark.of === "comment" && mark.id === id));
      const from = found(true), to = found(false), after = id !== undefined;
      if (to < 0 || !after && from < 0) continue;
      const stood = at && same(at, read.where) ? placeAround(read, id, at.off) : to + 1;
      await (after ? ask("caret.set", { pos: pos(stood) }) : ask("select.range", { anchor: pos(from + 1), focus: pos(to) }));
      // What was read before is of where it was.
      return unknown(!after);
    }
  };
}
