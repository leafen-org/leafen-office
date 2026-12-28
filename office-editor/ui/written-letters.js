// What is written in a file while it is open, told as it is: typed or pasted
// anywhere on the page — the engine reads the keys through a hidden box of its
// own, and a window's words go in once it is done —, or handed to the engine
// by a command, as an emoji picked in a window is. A file is handed the fonts
// its own letters need before it opens (fonts.js); what is written after may
// need another.

import { fontsHanded } from "./font-files.js";

/** What makes a file of the one open: a PDF, a picture, what is printed. */
const makes = /^(?:file\.(?:export\w*|print)|app\.print)$/u;

/** The most of a command's words looked at that aren't a text by name: a picture's bytes are words too. */
const most = 10_000;

const wordsOf = (parameters) => Object.entries(parameters ?? {})
  .filter(([name, words]) => typeof words === "string" && (name === "text" || words.length < most)).map(([, words]) => words).join("\n");

/**
 * Tells `hear` the words, for as long as `control` is the engine of this page (`current`); and `soon` those the page
 * says may come (control.wordsSoon), as it opens a window to pick them in. What is made of the file waits for the fonts
 * being handed over for them.
 */
export function hearWriting(control, current, hear, soon) {
  const listening = new AbortController();
  const told = (words) => {
    if (current() !== control) listening.abort();
    else if (words) hear(words);
  };
  const heard = { capture: true, signal: listening.signal };
  window.addEventListener("input", ({ data }) => told(data), heard);
  window.addEventListener("paste", ({ clipboardData }) => told(clipboardData?.getData("text/plain")), heard);
  control.wordsSoon = soon;
  const { execute } = control;
  control.execute = function (command, parameters, ...rest) {
    told(wordsOf(parameters));
    const go = () => execute.call(this, command, parameters, ...rest), handed = makes.test(command) && fontsHanded();
    return handed ? handed.then(go) : go();
  };
}
