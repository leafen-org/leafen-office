// The keys after a press on something of a file's that isn't its words: a picture's or a table's handle, the line between
// two columns, the bar a document is scrolled by, a comment's card.
//
// An engine reads what is typed through a hidden box beside its canvas, and only while something of its own that takes
// words has the keys. Such a press took them from the document and gave them to nothing: the browser's keys were on the
// canvas, and what was typed next — words, an arrow, Delete, an undo — was dropped without a word. So wherever the press
// was, the document has the keys back after it, what was chosen left as it is. One place for every such press: the
// engine itself says that it reads no words, by the browser's keys left on its canvas.
//
// A field of the page's, one of the engine's windows and a comment being written keep them: there the keys aren't on the
// canvas, or the engine says who has them. Nor are they given after a finger, which would bring up its keyboard.
//
// Where the document has the keys and the browser's are on its canvas still, the caret is in words that aren't drawn, a
// footnote's with the print layout off: they are then (drawn-notes.js), and what is typed is theirs. It is let go of only
// where the engine says that the document hasn't the keys, and doesn't take them.
//
// The presentations take every key on their canvas itself, and a sheet but for one thing (formula-over-sheets.js).
import { onCanvas, saysAnew } from "./box-keeps.js";
import { piecesOf } from "./marked-letters.js";
import { keysWait, pastes } from "./keys-held.js";
import { takenByEngine } from "./late-keys.js";
import { drawAroundCaret, withNotesDrawn } from "./drawn-notes.js";
import { writtenBeside } from "./written-beside.js";

/** The keys that do nothing by themselves. */
export const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);
export const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
/** How many drawings the canvas has the browser's keys in passing, as it is pressed. */
const settles = 3;

/** What the word processor calls the document itself, by which it is given the keys: a word of the language its windows are in. */
const documents = {
  Dokument: "sr-latn pl cs et de sv hr da sl bs nb sk",
  "Документ": "uk sr ru bg",
  Documento: "es pt-br it",
  Dokumentum: "hu",
  Dokumen: "id",
  Dokuments: "lv",
  Belge: "tr",
  "Tài liệu": "vi",
  "Έγγραφο": "el",
  "文档": "zh-hans",
  "文件": "zh-hant",
  "文書": "ja",
  "문서": "ko",
  "المستند": "ar",
  "سند": "fa",
  "מסמך": "he",
  "दस्तावेज़": "hi",
  "დოკუმენტი": "ka",
};
const documentIn = (language) => Object.keys(documents).find((name) => documents[name].split(" ").includes(language)) ?? "Document";

/** Till the engine, asked by its `control`, reads words again, or doesn't. */
export async function hasKeys(canvas, control) {
  for (let frames = 0; frames < 20 && onCanvas(canvas); frames += 1) await (saysAnew(() => control.uiInspect()) ?? frame());
}

/** Till the caret is drawn, and the engine reads words where it is: the drawing its box comes in empties that. */
async function drawsCaret(control, canvas) {
  if (!(await drawAroundCaret(control))) return;
  await hasKeys(canvas, control);
  await frame();
}

/**
 * Right before the first letter of a table's cell the word processor chooses the whole cell, a hair from where the caret
 * is put: pressed at `x` and `y` there, the caret goes there. What was asked for together it does and answers at once.
 */
async function caretBeforeCell(control, { x, y }, { anchor, focus }) {
  const cell = ({ path }) => path.slice(0, -1).join();
  const atStart = ({ path, off }) => !off && !path.at(-1);
  if (anchor.path.length < 4 || cell(anchor) !== cell(focus) || !atStart(anchor) || atStart(focus)) return;
  let [, { caret }] = await Promise.all([control.execute("caret.set", { pos: anchor }), control.uiInspect()]);
  // Beside another of its lines, to the beginning of that one.
  while (caret && caret.y + caret.h < y) {
    const [, { caret: next }, { focus: now }] = await Promise.all([control.execute("caret.down", {}), control.uiInspect(), control.execute("document.selection", {})]);
    const last = cell(now) !== cell(anchor);
    if (last) await control.execute("caret.up", {});
    if (last || !next || next.y <= caret.y) break;
    caret = next;
  }
  // Beside a line that begins further on, or over or beside its table, the cell was meant.
  if (!caret || Math.abs(caret.x - x) > 6 || y < caret.y - 3) await control.execute("select.range", { anchor, focus });
}

/**
 * Put on words chosen, a comment's own mark stands before them, and the word processor still has chosen as many of the
 * bytes from there on: the mark and the words but their end. What was typed over that took the comment away. So what is
 * chosen is moved on by the mark, to those words. Which may be scrolled away from: what the person looks at stays, and so
 * the mark is read from its paragraph, as the engine goes to the caret for telling of its comments.
 */
const markLength = 3;
async function chooseCommented(control, { anchor, focus }) {
  const paragraph = ({ path, story }) => JSON.stringify([path, story]);
  const one = paragraph(anchor) === paragraph(focus);
  const turn = one ? 0 : anchor.path.findIndex((step, at) => step !== focus.path[at]);
  const from = (one ? anchor.off < focus.off : anchor.path[turn] < focus.path[turn]) ? anchor : focus;
  if (one && anchor.off === focus.off) return;
  const read = await control.execute("document.paragraph", { path: from.path, story: from.story });
  if (!piecesOf(read.paragraph).pieces.some(({ at, mark }) => at === from.off && mark?.of === "comment" && mark.opens)) return;
  const on = (end) => (one || end === from ? { ...end, off: end.off + markLength } : end);
  await control.still(() => control.execute("select.range", { anchor: on(anchor), focus: on(focus) }));
}

/**
 * A document has the keys back, unless something else of the engine's has them: one of its windows, or a comment `writing`
 * in its card. `press` is where it was pressed with the mouse as it is over what is chosen whole. Answers whether the
 * document `reads` what is typed as it is, and what is `chosen` where a comment's card was open.
 */
async function backToDocument(control, canvas, { press, writing }) {
  const [{ focused, dialogs, dialogRect, ui, balloon, window: drawn }, { effective }, chosen] = await Promise.all([
    control.uiInspect(),
    control.execute("ui.language", {}),
    control.execute("document.selection", {}),
  ]);
  if (dialogs?.length || dialogRect || ui?.backstage || !onCanvas(canvas)) return {};
  if (focused !== false) {
    await drawsCaret(control, canvas);
    return { reads: true };
  }
  const inCard = (balloon ?? null) !== null;
  if (inCard && writing) return {};
  const scale = drawn[0] / canvas.getBoundingClientRect().width;
  await Promise.all([
    control.request("ui.focus", { label: documentIn(effective) }),
    !inCard && press && caretBeforeCell(control, { x: press.x * scale, y: press.y * scale }, chosen),
  ]);
  await hasKeys(canvas, control);
  return { chosen: inCard ? chosen : null };
}

/**
 * Has the engine starting on `canvas` keep the keys, however the person presses about its document, and when one comes to
 * its canvas. Called before what keeps the keys in their order (keys-held.js), which has them wait meanwhile. `control`
 * answers the engine's own control calls, once it is ready.
 */
export function keysAfterPresses(app, canvas, control) {
  if (app !== "wordcraft") return;
  // The press its keys are given back after; that being done, and them being on their way; what asks the engine meanwhile, and what it last told.
  let began = null, pressed = {}, giving = null, coming = null, engine = null, seen = null;
  // Whether the document had the keys when it was asked last, the browser's on its canvas.
  let reads = false;
  // How far down the page the words of a comment being written in its card are.
  let words = null;
  // What is written beside the document is written on as that is scrolled by its bar: no press to give the keys back after.
  const goesOn = writtenBeside(canvas, () => seen, (work) => control().inPlace(work));
  canvas.addEventListener("wordcraft:ready", () => queueMicrotask(() => {
    if (!control()) return;
    const { execute, request, uiInspect } = control();
    engine = { execute, request, uiInspect };
    // Whoever asks where the person is hears of it once they are in the document again: of a picture chosen, not of a box of the engine's they would be in.
    const after = async (done, ask) => {
      await done;
      return ask();
    };
    control().uiInspect = () => after(coming, async () => (seen = await uiInspect.call(control())));
    control().execute = (command, ...rest) => {
      let told;
      const ask = () => (told ??= execute.call(control(), command, ...rest));
      const drawn = withNotesDrawn(engine, command, ask);
      if (drawn) return keysWait(drawn, ask);
      return command === "document.selection" && giving ? after(giving, ask) : ask();
    };
  }), { once: true });
  const give = () => {
    if (giving || !engine || !onCanvas(canvas)) return;
    const { press, writing } = pressed;
    pressed = { writing };
    reads = false;
    const back = backToDocument(engine, canvas, { press, writing });
    coming = back.catch(() => undefined).then(() => void (coming = null));
    // By then what keeps the view (view-kept.js) is told where the caret is, which it isn't before the document has the keys.
    giving = keysWait(back.then(({ chosen, reads: its = false }) => {
      reads = its;
      return chosen && chooseCommented(control(), chosen);
    })).catch(() => undefined).then(() => void (giving = null));
  };
  // The browser's keys come to the canvas as the caret goes where it isn't drawn, by a command, a key or a press of the
  // engine's own: it is seen there at once, and not with the first letter.
  canvas.addEventListener("focus", async () => {
    for (let frames = 0; frames < settles; frames += 1) {
      await frame();
      if (document.activeElement !== canvas) return;
    }
    if (engine && !giving) giving = keysWait(drawsCaret(engine, canvas)).catch(() => undefined).then(() => void (giving = null));
  });
  window.addEventListener("pointerdown", (event) => {
    const { target, pointerType, button, clientX: x, clientY: y, shiftKey, ctrlKey, altKey, metaKey } = event;
    if (pastes.holds(event)) return;
    if (goesOn(event, control()?.onBar?.(event))) return void (began = null);
    // Pressed over the words of a comment, on its writer's name, it is written still: what is done with it is under them.
    // The box it is written through stands where they are.
    const { activeElement: box } = document;
    if ((seen?.balloon ?? null) === null || seen.focused) words = null;
    else if (box !== canvas && takenByEngine(box)) words = box.getBoundingClientRect().top;
    pressed = { writing: words !== null && y < words };
    began = takenByEngine(target) && pointerType !== "touch" ? { x, y, plain: !(button || shiftKey || ctrlKey || altKey || metaKey) } : null;
  }, true);
  window.addEventListener("mousedown", ({ detail }) => began && detail > 1 && (began.plain = false), true);
  window.addEventListener("pointerup", (event) => {
    if (!began || pastes.holds(event)) return;
    const { x, y, plain } = began, { left, top } = canvas.getBoundingClientRect();
    began = null;
    // No more than pressed, with nothing held.
    if (plain && canvas.style.cursor === "none" && Math.hypot(event.clientX - x, event.clientY - y) < 4) {
      pressed.press = { x: x - left, y: y - top };
    }
    // Once the engine has heard of it, or with the key that comes sooner.
    setTimeout(give);
  }, true);
  window.addEventListener("keydown", (event) => {
    const { isTrusted, target, key, ctrlKey, metaKey, altKey } = event;
    if (target !== canvas || modifiers.has(key) || pastes.holds(event)) return;
    if (isTrusted) give();
    // With no words to write in, letters turned its rulers off and moved the page.
    if (engine && !giving && !reads && document.activeElement === canvas && !(ctrlKey || metaKey || altKey) && key.length === 1 && key !== " ") event.stopImmediatePropagation();
  }, true);
}
