// A finger's press, given to the engines once.
//
// The browser tells of a finger twice, as a pointer and as a touch, and an engine took each for a press of its own. Where
// they came to it in one drawing — a quick press, or any while the page is busy — it counted the two for a double press:
// on a slide the word under the finger was chosen, and what was typed next, the caret thought to be there, took its place.
// Two presses were four: they chose a document's paragraph and not the word, and most of the time opened no cell. So it
// hears of a finger's press as the touch alone, by which it knows too that a finger is held, for its menu, and that a
// second one came, for the zoom. That the finger is off it hears by both, and draws what came before each: in one drawing
// with the press, or with one another, they would be counted twice as well.
//
// The touch it takes with the keys it believes are held, and a Shift whose end it wasn't told of had the press add what is
// under it to what is chosen: it is told of the finger's place and the keys held there first, as the pointer has them.
//
// One that is kept from it as a pointer — a slide's second in the list, by which it would begin a show — is kept as a touch too.
//
// And it hears of it only once it is a press, and no finger that goes over the page (finger-scrolls.js).
//
// A pen comes as a finger does on a tablet and as the mouse does elsewhere, which only its first press tells: that one
// the engine has as a pointer's, and the pen's next as the others here.
import { keepsFinger } from "./finger-scrolls.js";
import { tellNow } from "./keys-held.js";
import { drawAtOnce } from "./late-keys.js";

/** Has a finger's press on `canvas`, which the engine is drawn on, come to it once. */
export function fingersPressOnce(canvas) {
  const stage = canvas.parentElement, fingers = "ontouchstart" in window;
  // Whether a pen's presses come as touches too; and whether the engine has the one now made already, or is to have it as a touch, and that is a finger's.
  let pens = false, had = false, due = false, finger = false;
  const asTouch = ({ pointerType }) => (pointerType === "touch" && fingers) || (pointerType === "pen" && pens);
  // On the way to the canvas: whoever hears the presses from the window has had them by then. One the page makes itself is as it is.
  stage.addEventListener("pointerdown", (event) => {
    if (!event.isTrusted || event.target !== canvas) return;
    had = event.pointerType === "pen" && !pens;
    due = asTouch(event);
    finger = event.pointerType === "touch";
    if (!due) return;
    event.stopPropagation();
    const { isPrimary, clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey } = event;
    if (isPrimary) tellNow(canvas, new MouseEvent("mousemove", { clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey, bubbles: true, cancelable: true, view: window }));
  }, true);
  stage.addEventListener("touchstart", (event) => {
    if (!event.isTrusted || event.target !== canvas) return;
    pens ||= had;
    if (!due || (finger && keepsFinger(event))) event.stopPropagation();
    had = due = false;
  }, { capture: true, passive: false });
  // One let go of later than the finger was (press-on-words.js) may come in the press's own drawing too.
  document.addEventListener("pointerup", (event) => event.target === canvas && asTouch(event) && drawAtOnce(), true);
  document.addEventListener("touchend", ({ target }) => target === canvas && drawAtOnce(), { capture: true, passive: true });
}
