// What the hand and the keys do in a presentation's notes pane, where its engine leaves something out.
//
// The field in the pane is as tall as its words, two lines at the least, and what is under it takes no press: one on the
// empty paper there went nowhere, and the keys stayed where they were — on the slide, it may be, whose words Select all
// and Backspace then took. Such a press is given to the engine at the field's foot, which puts the caret at the words' end.
//
// And the engine tells nobody what is chosen in the pane, nor takes a word of what to choose there: it is had copy it,
// to here and not to the clipboard, and what was chosen is chosen again by the arrows, as a hand would.
import { clipboardEvent } from "./clipboardEvent.js";
import { drawAtOnce } from "./late-keys.js";
import { tellNow } from "./keys-held.js";

/** What is given to the engine by this file, which nobody did in the page. */
const ours = new WeakSet();
/** Whether the event is one of this file's own. */
export const toldInPane = (event) => ours.has(event);
const tell = (target, event) => {
  ours.add(event);
  tellNow(target, event);
};

/** How far under the pane's top its first line surely is, in the engine's points; and how near the field's foot is found. */
const firstLine = 14;
const near = 2;
/** How old what the engine told of its page may be while the hand is over it. */
const fresh = 300;

/** What a press says of itself, for one like it a little higher. */
const saysOf = ({ pointerId, pointerType, isPrimary, button, buttons, detail, clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey }) => ({
  pointerId, pointerType, isPrimary, button, buttons, detail, clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey,
  bubbles: true, cancelable: true, composed: true, view: window,
});

/** Has a press on the empty paper of the notes pane go into the notes; `canvas` is what the engine is drawn on, and `told` hears what it shows as it is asked. */
export function pressNotesWhole(canvas, control, told) {
  let seen = null, seenAt = 0, looking = false;
  const look = () => {
    if (looking || performance.now() - seenAt < fresh) return;
    looking = true;
    void control.uiInspect().then((now) => ([seen, seenAt] = [now, performance.now()], told(now)), () => undefined).finally(() => (looking = false));
  };
  /** Where the field's foot is over a press on the pane under it; null for a press anywhere else. */
  const footOver = (event) => {
    if (!seen?.ui?.notes || !seen.canvasRect || !seen.window?.[0] || seen.dialog || seen.showing || seen.backstage) return null;
    const page = canvas.getBoundingClientRect(), scale = page.width / seen.window[0];
    const [left, top, width, height] = seen.canvasRect.map((points) => points * scale);
    const x = event.clientX - page.left, over = page.top + top + height;
    if (x < left || x > left + width || event.clientY <= over || event.clientY > over + (seen.ui.notesHeight ?? 0) * scale + 1) return null;
    // The engine shows the hand what is under it: over the field, that it writes there.
    const shows = (clientY) => {
      tell(canvas, new MouseEvent("mousemove", { ...saysOf(event), button: 0, buttons: 0, clientY }));
      drawAtOnce();
      return canvas.style.cursor;
    };
    let under = shows(event.clientY);
    // In the drawing that lets go of the press before it is still over what that one was on.
    if (under === "text") under = shows(event.clientY);
    let foot = over + firstLine * scale, below = event.clientY;
    // On the field itself, or on the line the pane is made taller by, or where there is no field: the engine's own.
    if (under === "text" || !["", "default"].includes(under) || foot >= below || shows(foot) !== "text") return null;
    while (below - foot > near) {
      const half = (foot + below) / 2;
      if (shows(half) === "text") foot = half;
      else below = half;
    }
    return foot;
  };
  look();
  window.addEventListener("pointermove", (event) => event.target === canvas && !ours.has(event) && look(), { capture: true, passive: true });
  for (const kind of ["pointerup", "resize"]) window.addEventListener(kind, () => setTimeout(look, fresh), true);
  window.addEventListener("pointerdown", (event) => {
    if (event.target !== canvas || event.button !== 0 || ours.has(event)) return;
    const foot = footOver(event);
    if (foot === null) return;
    event.stopImmediatePropagation();
    finger = event.pointerType === "touch";
    tell(canvas, new PointerEvent("pointerdown", { ...saysOf(event), clientY: foot }));
  }, true);
  // A finger's press comes to the engine as a touch too, and it takes the two for a double press, which chooses a word.
  let finger = false;
  for (const kind of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    window.addEventListener(kind, (event) => {
      if (!finger) return;
      event.stopImmediatePropagation();
      if (event.touches.length === 0) finger = false;
    }, { capture: true, passive: true });
  }
}

/** The words chosen in the engine's box that has the keys, `field` what it types through: none where nothing is, or where the browser has no clipboard for it. */
export function chosenWords(field) {
  const { clipboard } = navigator;
  if (!clipboard || !field) return "";
  let words = "";
  const own = Object.getOwnPropertyDescriptor(clipboard, "writeText");
  Object.defineProperty(clipboard, "writeText", { configurable: true, value: async (text) => void (words = String(text)) });
  try {
    // The page's own copying leaves this one alone (office-web's clipboardKeys.ts).
    tell(field, Object.assign(clipboardEvent("copy", new DataTransfer()), { onlyAsked: true }));
  } finally {
    if (own) Object.defineProperty(clipboard, "writeText", own);
    else delete clipboard.writeText;
  }
  return words;
}

/** What the page asks of the box its engine has the keys in, and has it do: written there as by the person (notes-kept.js hears it). */
export function boxControl(canvas) {
  const field = () => canvas.parentElement?.querySelector(":scope > input") ?? null;
  const mac = /Mac|iP(?:hone|ad|od)/u.test(navigator.platform);
  const press = (key, code, held = {}) => {
    for (const kind of ["keydown", "keyup"]) tellNow(canvas, new KeyboardEvent(kind, { key, code, ...held, bubbles: true, cancelable: true }));
  };
  return {
    words: () => chosenWords(field()),
    all: () => press("a", "KeyA", { metaKey: mac, ctrlKey: !mac }),
    remove: () => press("Backspace", "Backspace"),
    paste: (words) => {
      const data = new DataTransfer();
      data.setData("text/plain", words);
      tellNow(field() ?? canvas, clipboardEvent("paste", data));
    },
  };
}

/** Letters written from the right, among which the left arrow goes on. */
const fromRight = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u;
/** More than this is not chosen again letter by letter. */
const most = 20_000;

/**
 * Chooses `words` again in the box whose caret stands at the end of them where it stood; `leftward`, the caret is before
 * them. `drawn` has the engine take what it was told. What isn't found there leaves the caret as it is.
 */
export async function chooseAgain(canvas, field, words, leftward, drawn) {
  const letters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(words)].length;
  if (!letters || letters > most) return;
  const press = (key, times, shiftKey) => {
    for (let n = 0; n < times; n += 1) tell(canvas, new KeyboardEvent("keydown", { key, code: key, shiftKey, bubbles: true, cancelable: true }));
    tell(canvas, new KeyboardEvent("keyup", { key, code: key, bubbles: true, cancelable: true }));
  };
  const ways = [["ArrowLeft", "ArrowRight"], ["ArrowRight", "ArrowLeft"]];
  if (leftward !== fromRight.test(words)) ways.reverse();
  for (const [away, back] of ways) {
    press(away, letters, false);
    press(back, letters, true);
    await drawn();
    if (chosenWords(field) === words) return;
    // Not these: the caret goes back to where they were gone from.
    press(back, 1, false);
    await drawn();
  }
}
