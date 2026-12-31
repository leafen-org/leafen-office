// What a person types or presses while a paste, a copy or a cut is on its way comes after it, where the engine's package
// has it wait (its keys-held.js). Till then it isn't in the document: whoever takes the document as it is, or leaves it,
// waits for that here.
import type { DrawUnseen, PastMark, Pastes } from "./engine";

let pastes: Pastes | undefined;
let unseen: DrawUnseen | undefined;
let past: PastMark | undefined;
let toldTyped: () => void = () => undefined;
/** The engine open now has them so. */
export const pastesOf = (control: { pastes?: Pastes; drawUnseen?: DrawUnseen; pastMark?: PastMark } | null): void => {
  pastes = control?.pastes;
  unseen = control?.drawUnseen;
  past = control?.pastMark;
  pastes?.typedTo?.(toldTyped);
};

/**
 * Does `work` with the engine drawing all the while, its page seen or not, and answers it. An engine takes what was typed,
 * and the Enter that ends a cell, only as it draws, and draws nothing for a page not seen: a tab the app has closed, or
 * one that lies behind another.
 */
export const drawing: DrawUnseen = (work) => (unseen ? unseen(work) : work());

/** Has what is typed from now on come after `work`, and answers it. `put` does it as far as it goes with no answer waited for, where the page is left before: never once it is done. */
export const keysWait = <T>(work: Promise<T>, put?: () => void): Promise<T> => pastes?.wait(work, put) ?? work;
/** Hands a paste to the engine now, whatever waits. */
export const tellPaste = (target: EventTarget | null | undefined, paste: Event): void => {
  if (target) pastes ? pastes.tell(target, paste) : target.dispatchEvent(paste);
};
/** The keys the page had and gave back. */
const back = new WeakSet<Event>();
/** Gives the engine a key the page had taken for its own, as if it were pressed now: the page doesn't take it again. */
export const giveBack = (target: EventTarget | null | undefined, key: KeyboardEventInit): void => {
  for (const kind of ["keydown", "keyup"]) {
    const again = new KeyboardEvent(kind, { ...key, bubbles: true, cancelable: true });
    back.add(again);
    tellPaste(target, again);
  }
};
export const givenBack = (event: Event): boolean => back.has(event);
/** Has the words the page is about to write in an engine's box wait as those typed there do: of its own the browser tells no `beforeinput`. */
export const writtenIn = (box: EventTarget): void => void box.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "", bubbles: true, cancelable: true }));
/** Does `act` in the turn of an event that waits; false where it doesn't wait. */
export const inItsTurn = (event: Event, act: () => void): boolean => {
  if (!pastes?.holds(event)) return false;
  pastes.keep(act);
  return true;
};

/** Makes a comment, or a bookmark, in a document, with what is typed at once after it: where the caret is once it is made, its marks counted. */
export const pastMark = <T>(making: Promise<T>, made: (answer: T) => Parameters<PastMark>[0] | undefined): Promise<unknown> =>
  keysWait(making.then((answer) => {
    const mark = made(answer);
    return mark && past?.(mark);
  }));

/** Whether anything waits. */
export const held = (): boolean => pastes?.waiting() ?? false;
/** What waits as it was typed, in its order: words, a key as it was pressed, null for anything else. */
export const heldTyped = (): (string | KeyboardEvent | null)[] => pastes?.typed?.() ?? [];
/** Has `tell` told of each that comes to wait, instead of who was: of an engine open now, or the next. */
export const heldTypedTo = (tell: () => void): void => {
  toldTyped = tell;
  pastes?.typedTo?.(tell);
};
/** Till the engine has been given all that waited. */
export const settled = (): Promise<void> => pastes?.settled() ?? Promise.resolve();
/** When the document was last given any of it, or a paste: it has changed then, whether the engine has said so or not. */
export const gaveAt = (): number => pastes?.gaveAt?.() ?? 0;
/** Has it given that now, as the page is left: by promises alone. */
export const giveHeld = async (): Promise<void> => pastes?.now();
