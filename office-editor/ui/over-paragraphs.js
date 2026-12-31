// What is written over several paragraphs of a presentation goes on in the look of the first letter of them, as it does
// over the words of one. Its engine keeps that look only within a paragraph: with paragraphs chosen from the beginning
// of the first one on, their letters go and the look with them, and what is written in their place, pasted, or typed once
// they are deleted or cut, was 18 points and black whatever they were. So all but the first of them is taken away before,
// and the engine has the words of one paragraph to write over. It is one undo with what comes in its place (typed-together.js).
//
// Whether there are several is asked of the engine as something is to be put in or taken away, and only where they may be
// chosen since it was last known: the key waits for that with what follows it (keys-held.js).
import { asks, writes, writesNothing } from "./chosen-by-press.js";
import { clipboardEvent } from "./clipboardEvent.js";
import { beforeKeys, sinceLeft } from "./keys-held.js";
import { takenByEngine, toldByPage } from "./late-keys.js";
import { toldInPane } from "./notes-pane.js";
import { drawn, modifiers, presses, startsWait } from "./presses.js";
import { wordsIn } from "./slide-words.js";
import { placeIn } from "./typed-together.js";

let engine = null;
/** Whether more than one paragraph may be chosen. */
let may = false;

/** Has only the first paragraph of those chosen be left, chosen, for something to take its place, or for it to be taken away (`takes`). Answers whether it did. */
async function firstAlone({ ask, control }, takes) {
  const left = sinceLeft(), [deck, slide] = await Promise.all([ask("document.inspect", {}), ask("slide.inspect", {})]);
  const { place, ends: [start, end] } = (deck.selection?.text && placeIn({ deck, slide })) || { ends: [[0, 0], [0, 0]] };
  // Paragraphs taken away with their ends leave nothing that would go on in their look; and one with nothing in it keeps its own.
  if (start[0] === end[0] || start[1] > 0 || (takes && end[1] === 0)) return false;
  const first = [start[0], wordsIn(slide, place)[start[0]].length];
  if (!first[1] || left()) return false;
  const { anchor, caret } = place;
  control.typing.over({ deck, slide }, [["text.select", { anchor, caret }]]);
  // In one drawing, before whatever comes to the engine from then on.
  await Promise.all([["text.select", { anchor: first, caret: end }], ["edit.delete", {}], ["text.select", { anchor: start, caret: first }]].map((one) => ask(...one)));
  return true;
}
/** That, once. */
const makesWay = (takes) => {
  may = false;
  return firstAlone(engine, takes).catch(() => false);
};

/** What a key does with what is chosen: puts something in its place, takes it away, or neither. */
const does = (event) => (writes(event) || event.key === "Enter" ? "puts" : ["Backspace", "Delete"].includes(event.key) ? "takes" : null);
/** Whether a key may choose more, or bring back what was chosen. */
const mayChoose = ({ code, key, shiftKey, ctrlKey, metaKey }) => (shiftKey && /^(?:Arrow|Page|Home|End)/u.test(key)) || ((ctrlKey || metaKey) && ["KeyA", "KeyZ", "KeyY"].includes(code));

let from = null;
/** Heard before whatever keeps the keys waiting does, as chosen-by-press.js, which has what it does done first: it is read before an engine starts. */
function hear() {
  // The keys that put the caret back where it was in a slide's notes after a save choose nothing (notes-pane.js), nor does
  // a letter begin that was held aside for a moment (late-keys.js).
  const its = (event) => engine && takenByEngine(event.target) && !toldInPane(event) && !(event.type.startsWith("composition") && toldByPage(event));
  const on = (kind, heard, root = window) => root.addEventListener(kind, (event) => its(event) && heard(event), true);
  on("pointerdown", ({ shiftKey, clientX, clientY }) => {
    from = { x: clientX, y: clientY };
    may ||= shiftKey;
  });
  window.addEventListener("pointerup", ({ clientX, clientY }) => {
    if (from && (presses() > 1 || Math.hypot(clientX - from.x, clientY - from.y) > 3)) may = true;
    from = null;
  }, true);
  // The notes are a box of the engine's own: what is chosen, written or cut there is none of the slide's.
  const maybe = () => may && !engine.control.inNotes?.();
  const waits = (event, how) => how && event.target instanceof HTMLInputElement && maybe() && !startsWait(event) && !engine.control.pastes?.holds(event)
    && engine.control.pastes?.wait(makesWay(how === "takes"));
  on("keydown", (event) => {
    if (modifiers.has(event.key)) return;
    if (mayChoose(event)) may = true;
    else waits(event, does(event));
  });
  on("beforeinput", (event) => event.inputType.startsWith("insert") && waits(event, "puts"));
  on("compositionstart", (event) => waits(event, "puts"));
  // Cut where no page around has a Cut of its own, which is heard on the window and asks for `edit.cut` (below): all of it
  // is copied, and then it goes. Such a page asks the engine first what is chosen: taken away meanwhile, it was in no copy.
  on("cut", (event) => {
    if (!maybe() || !engine.control.pastes || engine.control.pastes.holds(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { control: { execute, pastes } } = engine, { target } = event;
    may = false;
    void pastes.wait((async () => {
      pastes.tell(target, clipboardEvent("copy", new DataTransfer()));
      await drawn();
      may = true;
      await execute.call(engine.control, "edit.delete", {});
    })());
  }, document);
  beforeKeys(({ words, key }) => {
    const how = engine && maybe() && (key ? does(key) : words && "puts");
    return how ? makesWay(how === "takes") : null;
  });
}
if (globalThis.window) hear();

const puts = new Set(["edit.paste", "edit.pasteText", "text.insert"]);
/** Has what is put in the place of several paragraphs of a presentation go on in the look of the first; to be called before typed-together.js counts and chosen-by-press.js leaves out ends. */
export function writesInFirstLook(control, ext) {
  engine = null;
  may = false;
  if (ext !== "pptx") return;
  const { execute } = control, ask = (command, params) => execute.call(control, command, params);
  engine = { control, ask };
  /** Till what waits for all but the first of them to go has gone to the engine. */
  let going = null;
  const waits = (work) => {
    const now = work.then(() => undefined, () => undefined).then(() => void (going === now && (going = null)));
    going = now;
    return control.pastes?.wait(work) ?? work;
  };
  const taken = async (command, params, takes) => {
    if (!(await makesWay(takes))) return ask(command, params);
    const answer = await ask(command, params);
    control.typing.took();
    return answer;
  };
  const told = (command, params, ...rest) => {
    // The page sends what follows one another at once, words chosen, written over and given their look: what comes after
    // one that waits here waits too, and is no part of what that one puts in.
    if (going && !asks.test(command)) {
      return going.then(() => {
        if (!writesNothing.test(command)) void control.typing.ends();
        return told(command, params, ...rest);
      });
    }
    if (may && puts.has(command) && (params?.text || params?.html)) return waits(taken(command, params, false));
    if (may && command === "edit.delete") return waits(taken(command, params, true));
    // What is cut is all of it, and then goes as if deleted.
    if (may && command === "edit.cut") return waits(ask("edit.copy", {}).then((copied) => taken("edit.delete", {}, true).then(() => copied)));
    if (command === "edit.selectAll" || command === "edit.undo" || command === "edit.redo") may = true;
    // Chosen by a command, it is known how many there are.
    else if (command === "text.select" && params?.anchor && params.caret) may = params.anchor[0] !== params.caret[0];
    return execute.call(control, command, params, ...rest);
  };
  control.execute = told;
}
