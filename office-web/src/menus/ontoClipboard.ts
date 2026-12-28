// What is copied in an engine's document put on the computer's clipboard, one copy at a time and by the page alone. The
// engine's web build puts its plain words there by itself as well, at each copy and cut, and a browser takes two at once
// for one: whichever ends last leaves the words without their formatting, or the formatting alone, which pastes as
// nothing where only words go in — and what was copied before is gone.
//
// A paste that comes before a copy is there is of that copy, not of what the clipboard still has: it waits till the
// engine has said what it copied, however slowly it draws, and goes on with it.
import { aloneOnClipboard, copyParts } from "@leafen/shared-web/copyParts";
import { clipboardEvent } from "@leafen/shared-web/clipboardEvent";
import { frame } from "@leafen/shared-web/seenWithin";
import { inItsTurn, keysWait, tellPaste } from "../held";
import type { CopiedCells } from "./carriedCells";
import { tableOf, wordless } from "./clipboardKeys";
import { broughtBy } from "./clipboardTarget";

/** The copy being put there, or the last one. */
let last: Promise<unknown> = Promise.resolve();
/** What it puts there, till it is there: null where there is nothing to copy, nor in one before it still going on. */
let coming: Promise<{ text: string; html: string } | null> | null = null;

/** What is being copied where the clipboard hasn't it yet, as a paste brings it: once the engine has said it, and a cut has taken it out. Null with no copy going on, or, answered, with nothing in it. */
export const copiedSoon = (): Promise<DataTransfer | null> | null => coming && coming.then((made) => made && dataOf(made.text, made.html));

function dataOf(text: string, html: string): DataTransfer {
  const data = new DataTransfer();
  if (text) data.setData("text/plain", text);
  if (html) data.setData("text/html", html);
  return data;
}

let handed: Event | null = null;
// A paste by the keys, brought by the browser with what the clipboard has at the press. Heard from the first, before the
// engine's own (the Office Editor's pasting.js) and the page's others, which have it once it is what is to be pasted.
window.addEventListener("paste", (event) => {
  const { target, clipboardData } = event;
  const soon = event === handed || !clipboardData || !isTheEngines(target) ? null : copiedSoon();
  if (!soon || !clipboardData) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const brought = broughtBy(clipboardData);
  const paste = (copied: Promise<DataTransfer | null>) =>
    void keysWait(copied.then((made) => tellPaste(target, (handed = clipboardEvent("paste", made ?? brought)))));
  // One pressed while another is on its way comes after it, and is of a copy pressed between the two, if one was.
  if (!inItsTurn(event, () => paste(copiedSoon() ?? soon))) paste(soon);
}, true);
const isTheEngines = (target: EventTarget | null) => target === document.body || (target instanceof Element && target.matches(".office-stage canvas, .office-stage > input"));

/**
 * Puts `copying` there, every app's one way, begun with the press before the engine has answered, as a browser asks —:
 * "put", "refused" by the browser, or "nothing" to copy, which leaves the clipboard as it is. An `object` without words
 * (asked where there are none) is put as the mark its engine's own copy is known by. `cut` takes it out of the file, once
 * it is there and only then.
 */
export async function ontoClipboard(copying: Promise<CopiedCells>, object: () => Promise<boolean>, cut?: () => Promise<unknown>): Promise<"put" | "refused" | "nothing"> {
  const before = last;
  // Several objects without words are as many empty lines to the engine.
  const words = copying.then(async ({ text = "" }) => (/^\n*$/u.test(text) && (await object()) ? wordless : text || Promise.reject(new Error("nothing"))));
  const rich = Promise.all([copying, words]).then(([{ html }, text]) => html || (text === wordless ? "" : tableOf(text)), () => "");
  const after = <T>(made: Promise<T>) => before.then(() => made);
  const putting = copyParts({ "text/plain": after(words), "text/html": after(rich) });
  const work = async () => {
    const put = await putting;
    if (put && cut) await cut();
    // The engine puts its own there as it draws, after it has answered.
    await frame();
    return put;
  };
  // The engine puts there what it answered the copy with, and for objects without words nothing, empty lines or their
  // mark, which would take what was copied before off the clipboard. Another's words, a link copied beside the document
  // meanwhile, go on it after this one.
  const goes = async (text: string) => {
    const [there, made] = await Promise.all([putting, copying.catch(() => null)]);
    return Boolean(text.trim()) && text !== wordless && !(there && text === made?.text);
  };
  const done = before.then(() => aloneOnClipboard(work, goes));
  const earlier = coming;
  const made = Promise.all([words, rich]).then(async ([text, html]) => {
    if (cut) await done.catch(() => undefined);
    return { text, html };
  }, () => earlier);
  coming = made;
  last = done.catch(() => undefined).then(() => {
    if (coming === made) coming = null;
  });
  if (await done) return "put";
  return (await words.catch(() => "")) ? "refused" : "nothing";
}
