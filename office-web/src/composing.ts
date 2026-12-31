// A letter being put together out of several keys — Korean, Japanese, Chinese
// — isn't in the document until it is done: the browser ends it, and the
// document is told (compositionend), as the keys go elsewhere on the page.
// What reads the document with no such going — a print by its keys, the app
// closing the page — would have all but the letter just written, so it has it
// ended first.

import { endsLetterIn } from "@leafen/shared-web/letterEnds";
import { held, keysWait, settled } from "./held";
import { besideDocument } from "./keysBack";

/** What a letter is being put together in, if one is. */
let box: HTMLElement | null = null;
if (typeof window !== "undefined") for (const kind of ["compositionstart", "compositionend"]) {
  window.addEventListener(kind, (event) => (box = event.type === "compositionstart" && event.target instanceof HTMLElement ? event.target : null), true);
}

/** The next picture, or a second: a browser draws none for a page not seen. */
const frame = () => new Promise((next) => (window.requestAnimationFrame(next), window.setTimeout(next, 1_000)));
/** Once an engine has drawn what it was told by now, and told what changed. */
export const drawn = async (): Promise<void> => {
  await frame();
  await frame();
};

/** Whether a letter is being put together in the document now, not in a field of the page's. */
export const letterInDocument = () => Boolean(box?.closest(".office-stage") && !box.closest(besideDocument));

/** Whether anything the person wrote isn't in the document yet: that, or what waits behind a paste (held.ts). */
export const writingInDocument = () => letterInDocument() || held();

/**
 * Whether what an engine saves meanwhile hasn't all of what is written: what waits behind a paste, or a letter being put
 * together — a document's never is in it, nor one of a presentation's notes (the package's notes-kept.js); a slide's is,
 * and a Hangul document's.
 */
export const unwritten = (kind: string, canvas: HTMLElement | null) => held() || (letterInDocument() && (kind === "docx" || Boolean(canvas?.hasAttribute("data-letter-out"))));

/** Ends the letter being put together in the document, as the page is left: an engine takes it as it next draws. */
export function endLetterAtOnce(): void {
  const typed = letterInDocument() ? box : null;
  if (typed) endsLetterIn(typed);
}

/** Till the input method has ended a letter itself, as a Mac's does with the key it passes on; two pictures, past which it isn't about to. */
const endsItself = (typed: HTMLElement) => new Promise<void>((done) => {
  const ended = () => (typed.removeEventListener("compositionend", ended), done());
  typed.addEventListener("compositionend", ended);
  void drawn().then(ended);
});

/**
 * Has the letter being put together, if there is one, in the document as it stands; the keys stay where they are.
 * Answers whether the document was given one.
 */
export async function endLetter(): Promise<boolean> {
  const typed = box;
  if (!typed) return false;
  const given = letterInDocument();
  // Ended from here while the input method was about to, it was written twice.
  await endsItself(typed);
  if (box === typed) endsLetterIn(typed);
  // An engine takes what it was told with the next picture it draws.
  await drawn();
  return given;
}

/**
 * Does what a key asks for once the letter before it has ended. In its turn (`inTurn`) what is typed next waits for it; and
 * a key that waited itself comes after the letter before it, maybe with the next one begun, which isn't broken in two.
 */
export const afterLetter = (does: () => Promise<unknown>, inTurn: boolean): Promise<unknown> => (
  inTurn ? keysWait((held() ? Promise.resolve(false) : endLetter()).then(does)) : endLetter().then(does));

/** Has all the person wrote in the document as it stands, what waits behind a paste first. Answers whether it was given anything. */
export async function endWriting(): Promise<boolean> {
  const waited = held();
  if (waited) {
    await settled();
    await drawn();
  }
  return (await endLetter()) || waited;
}
