// What of a presentation is asked in the page's own windows, where the engine's ask in inches whatever the screen's
// language and know no date in words: its size, what stands at the foot of its slides, and a date at the caret.
import { dayForms } from "./dayForms";
import type { Do } from "./types";

export const slideSize: Do = ({ chips }) => chips?.window?.("slideSize");
export const deckFooter: Do = ({ chips }) => chips?.window?.("footer");

/** Today put in where words are being written, in the way chosen; with none being written, at the slides' foot. */
export const dateHere: Do = async (doing) => {
  // Asked of the engine: the menus are drawn with where the person was a moment before.
  const deck = (await doing.run("document.inspect")) as { selection?: { text?: object | null } } | undefined;
  if (!deck?.selection?.text) return deckFooter(doing);
  const choices = dayForms().map((words) => ({ value: words, label: words }));
  doing.ask({ title: "foot.date", fields: [{ name: "date", label: "foot.form", kind: "choice", choices, value: choices[0].value }], press: "ask.insert", then: ({ date }) => doing.run("text.insert", { text: date }) });
};
