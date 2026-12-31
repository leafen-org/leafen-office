// A press and the mouse's wheel, handed to the engines as the person made them.
//
// An engine tells a double press from two presses by its own clock: when it hears of the second. Where the page was busy
// between the two — a slow computer, a large file — it heard of the second long after it was made, and took it for one
// more press: a cell pressed twice didn't open, and what was typed next was written over what it held; a word wasn't
// chosen. The browser says of each press when it was made. So the clocks an engine reads as it hears one show that time,
// though never one before it last drew or heard one. A drawing it was to do before the second press, and came to only
// after the pause, just before it heard of that press, is of the time it was meant for as well: else the press was as
// late as that drawing. Two presses made far apart are two still, however late both are heard.
//
// And an engine turns what is under the mouse where it was last told that the mouse is. A file opened under a mouse that
// rests, or come back to from its version history, had told it nothing, and the wheel did nothing till the mouse moved.
// So it is told where the mouse is before the wheel, where it doesn't know.
import { drawingsBy, takenByEngine } from "./late-keys.js";

const presses = ["pointerdown", "pointerup", "pointercancel", "touchstart", "touchend"];
let watching = false;

let showTime = () => undefined, showNow = () => undefined;
/** Does what the engine is to have before a person's press the page hears just now, as of when that was made: of when it is heard, the press after it was as late. */
export function beforePress({ timeStamp }, does) {
  showTime(timeStamp);
  does();
}
/** Gives the engine a person's press that waited, as of when that was made: of when it is given, one more made right after it came before it. */
export function asMade({ timeStamp }, gives) {
  showTime(timeStamp);
  try {
    gives();
  } finally {
    showNow();
  }
}

/** Has the page's clocks say, while an engine started in it from now on hears of a press or draws, when that was made or meant. Before all else that hears the presses. */
function clockOfPresses() {
  if (watching) return;
  watching = true;
  const now = performance.now.bind(performance), date = Date.now;
  // What they show as a press is heard, or how far behind they go on through a drawing; and the latest an engine was shown.
  let shown = null, behind = 0, last = 0;
  performance.now = () => shown ?? now() - behind;
  // The spreadsheet counts them by the time of day.
  Date.now = () => (shown === null && !behind ? date() : Math.round(date() - now() + performance.now()));
  const over = () => void (shown = null);
  const from = (at) => (last = Math.min(now(), Math.max(at, last)));
  showTime = (at) => void (shown = from(at));
  showNow = over;
  drawingsBy((at, draw) => {
    if (shown !== null) return draw();
    behind = now() - from(at);
    try {
      draw();
    } finally {
      behind = 0;
    }
  });
  for (const kind of presses) {
    window.addEventListener(kind, ({ isTrusted, timeStamp, target }) => {
      // One the page makes itself is of the time the clocks show, a person's that it comes before (beforePress) or their own.
      if (!isTrusted) return;
      over();
      // Let go of beside the engine, a press that began in it is its too.
      if (/down|start/u.test(kind) && !takenByEngine(target)) return;
      shown = from(timeStamp);
      setTimeout(over);
    }, true);
  }
  // What the browser says next of the same press comes once the engine heard of it.
  for (const kind of ["mousedown", "mouseup"]) window.addEventListener(kind, over, true);
}

/** Where the mouse is, and over what. */
let mouse = null;

/** Tells the engine on `canvas` where the mouse is as its wheel is turned, where it wasn't told since the mouse came over it. */
function placeOfWheel(canvas) {
  let told = "";
  window.addEventListener("pointermove", ({ target, clientX, clientY }) => void (mouse = { target, clientX, clientY }), { capture: true, passive: true });
  const place = ({ clientX, clientY }) => `${clientX} ${clientY}`;
  canvas.addEventListener("mousemove", (event) => void (told = place(event)), true);
  canvas.addEventListener("mouseleave", () => void (told = ""), true);
  window.addEventListener("wheel", (event) => {
    if (event.target !== canvas || place(event) === told) return;
    const { clientX, clientY, screenX, screenY, buttons, ctrlKey, shiftKey, altKey, metaKey } = event;
    canvas.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, cancelable: true, view: window, clientX, clientY, screenX, screenY, buttons, ctrlKey, shiftKey, altKey, metaKey }));
  }, { capture: true, passive: true });
}

/**
 * After a press the page made itself, by the engine's own control (`request`): the engine took the mouse to be there, and turned
 * the wheel there, over a bar of its own beside the words as well. It is told where the mouse is: told only that it had gone,
 * it turned nothing under a mouse that rested where it was.
 */
export async function mouseBack(canvas, request, { window: drawn }) {
  if (mouse?.target !== canvas) return void canvas.dispatchEvent(new MouseEvent("mouseleave"));
  const { left, top, width } = canvas.getBoundingClientRect(), scale = drawn[0] / width;
  await request("ui.move", { x: (mouse.clientX - left) * scale, y: (mouse.clientY - top) * scale });
}

/** Has the engine starting on `canvas` hear of presses and the wheel as they were made. */
export function pressesAsMade(canvas) {
  clockOfPresses();
  placeOfWheel(canvas);
}
