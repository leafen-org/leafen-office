// Alt in an engine's document. Let go of with no key pressed since, it has the engines wait for the letters of a
// ribbon's key tips, as a desktop program does, a Mac's ⌥ too: the next letters typed were taken for commands, not
// written, where a page in a browser leaves Alt to the browser. On Windows and Linux they make a character of Alt held
// with a number, whichever numbers were pressed, where Alt+1 goes to the first tab in the app's window. So neither goes
// to the engine — whether it is held each other key says itself —, but the character codes typed on the number pad,
// which are what it is for. Both pages that start an engine (craft-host.js startEngine) have it: the office's own and a
// page's file opened in this package (app.js). A Mac has arrows of its own besides (mac-arrows.js).
import { takenByEngine } from "./late-keys.js";
import { keepMacArrows } from "./mac-arrows.js";

const mac = /Mac|iP(?:hone|ad|od)/u.test(navigator.platform);
const modifiers = new Set(["Shift", "Control", "Meta"]);
let watching = false;

/** Keeps them from any engine started in the page from now on. */
export function keepAltFromEngines() {
  if (watching) return;
  watching = true;
  if (mac) keepMacArrows();
  // The keys the engine was told are pressed: one it wasn't, as one the app's window took, isn't let go of either.
  const told = new Set();
  // A character code has begun, which ends as Alt is let go of.
  let coding = false;
  const key = (event) => {
    if (!takenByEngine(event.target)) return;
    // Nor the others as ⌥ is held, which say that it is: after an arrow given as another key, that is as good as ⌥ pressed anew.
    if (mac) return void ((event.key === "Alt" || (event.altKey && modifiers.has(event.key))) && event.stopImmediatePropagation());
    if (event.type === "keyup") {
      const ends = event.key === "Alt" && coding;
      if (ends) coding = false;
      else if (!told.delete(event.code)) event.stopImmediatePropagation();
      return;
    }
    const numbered = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && /^\d$/u.test(event.key);
    const code = numbered && event.code.startsWith("Numpad");
    if (event.key === "Alt") coding = false;
    if (event.key === "Alt" || (numbered && !code)) return event.stopImmediatePropagation();
    coding ||= code;
    told.add(event.code);
  };
  addEventListener("keydown", key, true);
  addEventListener("keyup", key, true);
}
