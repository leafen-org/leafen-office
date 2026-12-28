// The mouse's moves, for an engine that hasn't heard yet that the button was let go of.
//
// What is pressed is asked of an engine, and the end of the press waits for its answer (press-on-words.js,
// dragged-words.js, keys-held.js): moments, where the page is busy. The mouse's own moves went straight to the engine
// meanwhile, and to it the button was down still: a mouse on its way elsewhere chose all the words it came past, which the
// letter typed next took the place of — all of a slide's notes, after one press under them — or took a shape along.
//
// So a move made with the button up is kept from an engine that has the press and not its end, which comes to it where it
// was made. An end that comes to nobody — let go of outside the window, or taken over by the browser — is told to it.
import { tellNow } from "./keys-held.js";
import { letGoAt } from "./presses.js";

/** How long at most the end of a press is waited for, in milliseconds, before it is taken for lost. */
const longest = 10_000;

/** Has an engine starting on `canvas` hear that a press ended before it hears the mouse move on. */
export function movesOnceLetGo(canvas) {
  // The press the engine has, till it hears of its end.
  let press = null;
  const ends = ({ clientX, clientY }) => {
    const { pointerId, pointerType, button } = press;
    tellNow(canvas, new PointerEvent("pointerup", { pointerId, pointerType, button, clientX, clientY, isPrimary: true, bubbles: true, cancelable: true }));
  };
  // On the way to the engine: whoever keeps one of them from it has done so by then.
  canvas.parentElement.addEventListener("pointerdown", (event) => {
    if (event.target === canvas && event.pointerType !== "touch") press = event;
  }, true);
  document.addEventListener("pointerup", () => void (press = null), true);
  document.addEventListener("pointercancel", (event) => press && event.isTrusted && ends(event), true);
  document.addEventListener("mousemove", (event) => {
    if (!press || !event.isTrusted || event.buttons) return;
    const at = letGoAt();
    if (at === null || performance.now() - at > longest) return ends(event);
    event.stopPropagation();
  }, true);
}
