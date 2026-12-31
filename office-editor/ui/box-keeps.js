// Who has the browser's keys while what is typed waits (keys-held.js): the box beside the engine's canvas that it reads
// typing from, whatever the engine asks for meanwhile.
//
// An engine gives the browser's keys to that box while something of its own takes words, and to its canvas while nothing
// does, anew with each of its drawings. Between two places that take words — a formula in a cell and the bar above the
// sheet, a shape chosen and its words — they went to the canvas and back, once or several times. Each time an input method
// lost the letter it was putting together: of a Korean syllable the half made by then was written, and the rest of it
// began anew, or it was written twice. On the canvas itself it makes none at all.
//
// So the box keeps them till the engine has been given what waited, and then has them go where it asks for them as it next
// draws. Meanwhile it asks for its canvas in each of its drawings, and for the box in none, that having them: so where it
// would have them is known (`onCanvas`) once it surely drew, being asked something (`saysAnew`). The browser's pictures say
// nothing of it: the engine passes over those it has nothing new for.

const focus = HTMLElement.prototype.focus;

/** The canvas whose box keeps them now, with the box, and whether the engine asked for them for its canvas since it was asked last; null for none. */
let kept = null;

/** Whether the engine reads no words: the browser's keys are on its canvas, or would be. */
export const onCanvas = (canvas) => document.activeElement === canvas || (kept?.canvas === canvas && kept.away);
/** Has the engine asked something by `ask`, and say anew by its answer whether it reads words, where the box keeps them; answers that, undefined where it doesn't: there the browser says. */
export function saysAnew(ask) {
  if (!kept) return undefined;
  kept.away = false;
  return ask();
}

/** The box beside the canvas of an engine that it reads typing from. */
const boxOf = (canvas) => canvas.parentElement?.querySelector(":scope > input") ?? null;

/** Has `box` keep the browser's keys, which it has, till `boxLetsGo`; not where they are kept for something else already. The engine may put a new box in the place of one that kept them. */
export function boxKeeps(box) {
  const canvas = box.parentElement?.querySelector(":scope > canvas[data-host]");
  if (kept?.box === box) return;
  boxLetsGo();
  if (!canvas || [canvas, box].some((one) => Object.hasOwn(one, "focus") || Object.hasOwn(one, "blur"))) return;
  const now = (kept = { canvas, box, away: false });
  canvas.focus = box.blur = () => void (now.away = true);
}

/** Gives the browser's keys from the canvas to its box and has it keep them, for letters to be written there; answers the box, null where it can't have them. */
export function boxTakes(canvas) {
  const box = boxOf(canvas);
  if (!box || kept || document.activeElement !== canvas) return null;
  focus.call(box, { preventScroll: true });
  if (document.activeElement !== box) return null;
  boxKeeps(box);
  if (kept) kept.away = true;
  return box;
}

/** The engine has the keys go where it asks for them again. */
export function boxLetsGo() {
  if (!kept) return;
  delete kept.canvas.focus;
  delete kept.box.blur;
  kept = null;
}
