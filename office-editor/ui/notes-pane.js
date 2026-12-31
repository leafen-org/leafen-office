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
import { shapeOf } from "./slide-words.js";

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
    if (under === "text" || !["", "default"].includes(under) || foot >= below) return null;
    // Where a slow computer has the hand come there and press in one, the first drawing shows what it was over before.
    if (shows(foot) !== "text" && shows(foot) !== "text") return null;
    while (below - foot > near) {
      const half = (foot + below) / 2;
      if (shows(half) === "text") foot = half;
      else below = half;
    }
    return foot;
  };
  // And told as its file opens and as anything may have changed what it shows (engine-shows.js, which comes after this): a
  // finger, or a mouse that was there before the file, presses with no move before it.
  queueMicrotask(() => control.shows?.((now) => ([seen, seenAt] = [now, performance.now()], told(now))));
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

/**
 * Has the engine drawn on `canvas` take its box, `field`, for having the keys, wherever on the page they are, till the
 * answer is called: with a menu of the page's open over it, it answers no copy and hears no key. They stay where they are.
 */
export function asHavingKeys(canvas, field) {
  const { activeElement: on } = document;
  if (on === canvas || on === field) return () => undefined;
  const names = [canvas, field].flatMap((one) => ["blur", "focus"].map((name) => [one, name, Object.getOwnPropertyDescriptor(one, name)]));
  for (const [one, name] of names) one[name] = () => undefined;
  Object.defineProperty(document, "activeElement", { configurable: true, get: () => field });
  // It looks whether it has them as it hears of one of these.
  tell(canvas, new FocusEvent("focus"));
  return () => {
    for (const [one, name, own] of names) own ? Object.defineProperty(one, name, own) : Reflect.deleteProperty(one, name);
    Reflect.deleteProperty(document, "activeElement");
    tell(canvas, new FocusEvent("blur"));
  };
}

/** The words chosen in the box the engine writes in beside its `canvas`, `field` what it types through: none where nothing is. */
export function chosenWords(canvas, field) {
  if (!field) return "";
  let words = "";
  const hears = async (text) => void (words = String(text));
  // A browser has no clipboard on a page that came over plain HTTP: the engine is shown one for as long as it is asked.
  const { clipboard } = navigator, [on, name, value] = clipboard ? [clipboard, "writeText", hears] : [navigator, "clipboard", { writeText: hears }];
  const own = Object.getOwnPropertyDescriptor(on, name);
  Object.defineProperty(on, name, { configurable: true, value });
  const letGo = asHavingKeys(canvas, field);
  try {
    // The page's own copying leaves this one alone (office-web's clipboardKeys.ts).
    tell(field, Object.assign(clipboardEvent("copy", new DataTransfer()), { onlyAsked: true }));
  } finally {
    letGo();
    if (own) Object.defineProperty(on, name, own);
    else Reflect.deleteProperty(on, name);
  }
  return words;
}

/**
 * Whether the box the engine types through stands over the one shape chosen on the slide, in its middle or as near as the
 * window goes, and not over a pane: the middle of a table longer than the slide is under it, where the notes are written.
 * It is asked `ask`, with what it told of its page.
 */
export async function overChosen(canvas, field, ask, { slideRect, canvasScale, window: drawn }) {
  const { selection: { slide, shapes, text } } = await ask("document.inspect", {});
  if (!field || text || shapes?.length !== 1 || !slideRect || !drawn?.[0]) return false;
  const [x, y, w, h] = shapeOf((await ask("slide.inspect", { index: slide })).shapes, shapes[0])?.box ?? [];
  const on = canvas.getBoundingClientRect(), { x: left, y: top } = field.getBoundingClientRect(), scale = on.width / drawn[0];
  const stands = [(left - on.x) / scale, (top - on.y) / scale], middle = [slideRect[0] + (x + w / 2) * canvasScale, slideRect[1] + (y + h / 2) * canvasScale];
  return middle.every((at, n) => Math.abs(Math.min(Math.max(at, 0), drawn[n]) - stands[n]) < 2);
}

/** What the page asks of the box its engine has the keys in, and has it do: written there as by the person (notes-kept.js and name-fields.js hear it). */
export function boxControl(canvas) {
  const field = () => canvas.parentElement?.querySelector(":scope > input") ?? null;
  const mac = /Mac|iP(?:hone|ad|od)/u.test(navigator.platform);
  const press = (key, code, held = {}) => {
    for (const kind of ["keydown", "keyup"]) tellNow(canvas, new KeyboardEvent(kind, { key, code, ...held, bubbles: true, cancelable: true }));
  };
  return {
    words: () => chosenWords(canvas, field()),
    all: () => press("a", "KeyA", { metaKey: mac, ctrlKey: !mac }),
    remove: () => press("Backspace", "Backspace"),
    write: (words) => {
      const on = field(), said = { data: words, inputType: "insertText", bubbles: true };
      if (!on) return;
      tellNow(on, new InputEvent("beforeinput", { ...said, cancelable: true }));
      on.value += words;
      tellNow(on, new InputEvent("input", said));
    },
    paste: (words) => {
      const data = new DataTransfer();
      data.setData("text/plain", words);
      tellNow(field() ?? canvas, clipboardEvent("paste", data));
    },
  };
}

/** Letters written from the right, among which the left arrow goes on. */
const fromRight = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u;
/** More than this is not gone over letter by letter. */
const most = 20_000;
/**
 * A key pressed so many times in the box, and let go of with all held with it: the engine goes by the last key it heard
 * of what is held, and took the press that comes after for one with Shift, which chooses all to there.
 */
function press(canvas, key, times, held) {
  if (!times) return;
  for (let n = 0; n < times; n += 1) tell(canvas, new KeyboardEvent("keydown", { key, code: key, ...held, bubbles: true, cancelable: true }));
  tell(canvas, new KeyboardEvent("keyup", { key, code: key, bubbles: true, cancelable: true }));
}

const lettersIn = (words) => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(words)].length;

/** What is chosen in the box that has the keys once all from the caret to its end, or its start, is. */
async function chosenTo(canvas, field, end, drawn) {
  press(canvas, end, 1, { ctrlKey: true, shiftKey: true });
  await drawn();
  return chosenWords(canvas, field);
}

/**
 * Where the caret stands in the words of the box that has the keys: what is `after` it, and whether there is `any` word in
 * the box. `chosen`, the words chosen there, are after it where it stands before them (`leftward`). What was chosen is let go of.
 */
export async function caretAmong(canvas, field, drawn, chosen = "", leftward = false) {
  const to = await chosenTo(canvas, field, "End", drawn);
  const after = leftward ? chosen + to : chosen && to.startsWith(chosen) ? to.slice(chosen.length) : to;
  return { after, any: Boolean(chosen || to || (await chosenTo(canvas, field, "Home", drawn))) };
}

/** An engine that has just shown its pane hears its keys within so many drawings. */
const hearsWithin = 20;
/**
 * Has the caret, put by a press where it stood, or wherever the box could be pressed, stand where it did among the words
 * (caretAmong). The place alone doesn't tell: "off", "find" and "flow" are drawn with two letters in one, and a press at
 * the end of the two put the caret between them, so that what was typed next went in before the last letter.
 */
export async function caretWith(canvas, field, { after, any }, drawn) {
  if (!any) return;
  // Among letters written from the right an arrow goes the other way, and what is chosen is let go of at its other end.
  const other = (key) => (key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft"), either = fromRight.test(after);
  let shuts = either ? "ArrowRight" : "ArrowLeft", goesOn = other(shuts), before = Infinity;
  /** What is after it now; null where the box hears no key. */
  const look = async () => {
    for (let drawings = 0; drawings < hearsWithin; drawings += 1) {
      const now = await chosenTo(canvas, field, "End", drawn);
      // Nothing, and nothing before it either: the keys aren't heard yet.
      if (!now && !(await chosenTo(canvas, field, "Home", drawn))) continue;
      // Chosen from the end to the start, it is let go of at the end by going back there.
      if (now) press(canvas, shuts, 1);
      else press(canvas, "End", 1, { ctrlKey: true, shiftKey: true });
      await drawn();
      return now;
    }
    return null;
  };
  for (let tries = 0; tries < 6; tries += 1) {
    const now = await look();
    if (now === null) return;
    const last = lettersIn(after);
    let off = lettersIn(now) - last, far = Math.abs(off);
    if (now === after) {
      if (!either || (await look()) === after) return;
      shuts = other(shuts);
      continue;
    }
    if (!off) return;
    // Nearer from their end, it goes there first, by all to there chosen and let go of at that end: an engine takes a while
    // over each letter it goes over.
    if (last < far && !either) {
      press(canvas, "End", 1, { ctrlKey: true, shiftKey: true });
      press(canvas, other(shuts), 1);
      await drawn();
      [off, far] = [-last, last];
    }
    if (far > most) return;
    if (far >= before) goesOn = other(goesOn);
    before = far;
    press(canvas, off > 0 ? goesOn : other(goesOn), far);
    await drawn();
  }
}

/**
 * Chooses `words` again in the box whose caret stands at the end of them where it stood; `leftward`, the caret is before
 * them. `drawn` has the engine take what it was told. What isn't found there leaves the caret as it is.
 */
export async function chooseAgain(canvas, field, words, leftward, drawn) {
  const letters = lettersIn(words);
  if (!letters || letters > most) return;
  const ways = [["ArrowLeft", "ArrowRight"], ["ArrowRight", "ArrowLeft"]];
  if (leftward !== fromRight.test(words)) ways.reverse();
  for (const [away, back] of ways) {
    press(canvas, away, letters);
    press(canvas, back, letters, { shiftKey: true });
    await drawn();
    if (chosenWords(canvas, field) === words) return;
    // Not these: the caret goes back to where they were gone from.
    press(canvas, back, 1);
    await drawn();
  }
}
