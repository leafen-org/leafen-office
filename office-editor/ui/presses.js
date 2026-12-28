// What is shared by those that do something of their own with a press of an engine (chosen-by-press.js, press-on-words.js,
// korean-words.js). They hear a press after this, and before whatever keeps it waiting does (keys-held.js keepKeysInOrder).
import { drawAtOnce, takenByEngine } from "./late-keys.js";

/** Presses as near and as soon after one another as this are counted together, as the engines count them or sooner. */
const near = 8, soon = 500;
let last = { count: 0 };
/** How many times in a row the person's last press was made at one place, by when they pressed and not by when one that waited is given to the engine: 0 for one with another button or with Shift. */
export const presses = () => last.count;

export const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);
let work = null, first = null;
/** Has the keys that come next, and what is written or pasted, wait till `doing` is done. A press doesn't: it is counted by when it comes. */
export function keysAfter({ pastes }, doing) {
  const now = { pastes, doing };
  work = now;
  void doing.catch(() => undefined).then(() => { if (work === now) work = null; });
}

/** What the keys wait for after a press, if they do; and whether an event is the first of them: it is held by now, and is heard as it comes by whoever has more to do before it is given. */
export const pressWork = () => work?.doing.catch(() => undefined);
export const startsWait = (event) => event === first;

/** Till the engine has drawn what it was told: asked before that, it answers as if it hadn't been pressed. */
export const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

/** Has the engine take what it was told, with no picture waited for: a command is with it a few promises after it is given (keys-held.js now). */
export async function taken() {
  for (let promises = 0; promises < 16; promises++) await null;
  drawAtOnce();
}

/** When the person let go of what they pressed last, null while they hold it: heard before anyone keeps it from an engine. */
let upAt = 0;
export const letGoAt = () => upAt;

if (globalThis.window) {
  for (const kind of ["pointerdown", "pointerup", "pointercancel"]) {
    window.addEventListener(kind, ({ isTrusted }) => { if (isTrusted) upAt = kind === "pointerdown" ? null : performance.now(); }, true);
  }
  window.addEventListener("pointerdown", ({ isTrusted, button, shiftKey, clientX: x, clientY: y, timeStamp: at }) => {
    if (!isTrusted) return;
    const again = last.count && at - last.at < soon && Math.hypot(x - last.x, y - last.y) < near;
    last = { x, y, at, count: button || shiftKey ? 0 : again ? last.count + 1 : 1 };
  }, true);
  for (const kind of ["keydown", "beforeinput", "compositionstart", "copy", "cut", "paste"]) {
    window.addEventListener(kind, (event) => {
      if (work && takenByEngine(event.target) && !modifiers.has(event.key) && !work.pastes.holds(event)) {
        first = event;
        void work.pastes.wait(work.doing);
      }
    }, true);
  }
}
