// What an engine shows: the file under the page's bar, or all of itself — its File screen, one of its windows, a
// slideshow —, where nothing of it may be cut away. No engine tells of it, and none answers anything without drawing
// itself over, two to five times for a question: asked now and again, a file left open was drawn all day, and a computer
// that draws without a graphics processor had two of its cores at it. So it is asked after what may change what it
// shows, and not else: a key, a press, a command of the page's once it is done, the person back at the page, another
// size; soon at first, for a window that comes at once, and then ever later, for one that waits for something, a file
// read say. The one place for whoever has to know (engine-title.js, the office's engineWhole.ts), by `control.shows`.
import { modifiers } from "./keys-after-press.js";
import { takenByEngine } from "./late-keys.js";

/** Whether all of an engine is shown, as it says itself: the presentations' and the spreadsheet's windows are a `dialog`, the word processor's are listed. */
export const allShown = (seen) => Boolean(seen.showing || seen.backstage || seen.ui?.backstage || seen.dialog || seen.dialogs?.length);

/** How long after each thing that may change it the engine is asked. */
const after = [20, 60, 200, 350, 600, 1200, 3000];
/** What seldom does — a letter, which a shut cell answers with a message, the mouse over the file — has it asked as it begins, and once it has rested. */
const begins = 60, rests = 400;
/** What the page only asks, as each key comes: none of the commands that open a window is called so. */
const asks = /^document\.|\.(changes|commands|comments|get|info|inspect|list|missing|read|state|stats|undoHistory)$/;
export const onlyAsks = (command) => asks.test(command);

/**
 * Has `control` tell what its engine shows, drawn on `canvas`: `control.shows(told, also)` calls `told(seen, all, asked, answer)` as it may
 * have changed, `asked` the time it was asked at, and answers what stops it. What else has to be known of the same moment
 * `also` asks for, where it does: its answer, a promise, comes with the same drawing.
 */
export function tellShown(control, canvas) {
  const heard = new Map();
  let stop = null, timers = [], begun = 0, resting = 0;
  // Asked and not answered yet, and whether to ask once more then.
  let asking = false, again = false;
  // Whether all of it was shown last.
  let was = null;
  const look = async () => {
    // Out of sight it has nothing to show, and is asked as it is seen again.
    if (!stop || document.hidden) return;
    if (asking) return void (again = true);
    asking = true;
    const asked = performance.now();
    // By the control's own, which others hear the answers of (keys-after-press.js).
    const shows = control.uiInspect().catch(() => null), answers = new Map([...heard].map(([told, also]) => [told, also?.() ?? null]));
    for (const answer of answers.values()) answer?.catch(() => undefined);
    const seen = await shows;
    asking = false;
    if (seen && stop) {
      const all = allShown(seen);
      for (const told of [...heard.keys()]) told(seen, all, asked, answers.get(told) ?? null);
      // Shown whole or cut again it is of another size, by which what covers its bars goes.
      if (was !== null && all !== was) soon();
      was = all;
    }
    if (again) {
      again = false;
      void look();
    }
  };
  const soon = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = stop ? after.map((wait) => setTimeout(look, wait)) : [];
  };
  const seldom = () => {
    if (!resting) begun = setTimeout(look, begins);
    clearTimeout(resting);
    resting = setTimeout(() => {
      resting = 0;
      void look();
    }, rests);
  };
  // A letter being put together, Hangul's say, comes as Process.
  const letter = (name) => name.length === 1 || name === "Process";
  const key = ({ key: name, metaKey, ctrlKey, altKey }) => (modifiers.has(name) || (letter(name) && !metaKey && !ctrlKey && !altKey) ? seldom() : soon());
  const moved = ({ target }) => takenByEngine(target) && seldom();
  // Back from another window, as from the computer's own that a file is chosen in; not from a box of the page to another.
  const back = ({ target }) => (target === window || (target === document && !document.hidden)) && soon();
  const listen = () => {
    const hears = [
      [window, "keydown", key], [window, "pointerup", soon], [window, "paste", soon], [window, "drop", soon], [window, "pointermove", moved],
      [window, "focus", back], [document, "visibilitychange", back], [document, "fullscreenchange", soon],
    ];
    for (const [on, kind, hear] of hears) on.addEventListener(kind, hear, { capture: true, passive: true });
    const sized = new ResizeObserver(soon);
    sized.observe(canvas);
    return () => {
      for (const [on, kind, hear] of hears) on.removeEventListener(kind, hear, { capture: true });
      sized.disconnect();
      for (const timer of [...timers, begun, resting]) clearTimeout(timer);
      timers = [];
      resting = 0;
      was = null;
    };
  };
  for (const name of ["execute", "request"]) {
    const ask = control[name];
    control[name] = (command, ...rest) => {
      const answer = ask.call(control, command, ...rest);
      if (stop && !asks.test(command)) {
        // What is asked for together it does and answers in one drawing, in turn: a window is told of with the command that opened it.
        void look();
        // Refused too: some are with a message of the engine's.
        void Promise.resolve(answer).then(soon, soon);
      }
      return answer;
    };
  }
  control.shows = (told, also = null) => {
    heard.set(told, also);
    stop ??= listen();
    soon();
    return () => {
      heard.delete(told);
      if (heard.size) return;
      stop?.();
      stop = null;
    };
  };
}
