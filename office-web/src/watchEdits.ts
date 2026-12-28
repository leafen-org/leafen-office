// What an editor hears of the person's own hands, for what is to be saved (saves.ts): that they are at it, that they
// press the keys that save, and that something was changed which the engine says nothing of.
import { endLetter } from "./composing";
import { pressed } from "./menus/keys";
import type { Saves } from "./saves";

/** Tells of the person's presses and typing anywhere on the page, and of letters being put together (Korean, Japanese, Chinese); answers how to stop. */
export function watchHands(touched: () => void, composing: (now: boolean) => void): () => void {
  const composes = (event: Event) => {
    composing(event.type !== "compositionend");
    touched();
  };
  const hands = ["keydown", "pointerdown", "input"];
  const letters = ["compositionstart", "compositionend"];
  for (const kind of hands) window.addEventListener(kind, touched, true);
  for (const kind of letters) window.addEventListener(kind, composes, true);
  return () => {
    for (const kind of hands) window.removeEventListener(kind, touched, true);
    for (const kind of letters) window.removeEventListener(kind, composes, true);
  };
}

/**
 * ⌘S, wherever on the page the keys are, and before the editor or the browser hears it: `save` has what isn't saved go
 * to the drive now, a version of its own, the letter being put together in it. With nothing changed there is nothing
 * to save, nor a version to make. Answers how to stop.
 */
export function watchSaveKeys(save: () => Promise<unknown>): () => void {
  const press = (event: KeyboardEvent) => {
    if (!pressed("Mod+S", event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void endLetter().then(save).catch(() => undefined);
  };
  window.addEventListener("keydown", press, true);
  return () => window.removeEventListener("keydown", press, true);
}

/**
 * Has a file open in an editor saved as it is worked on, and by the keys that save (watchSaveKeys). A change the engine
 * says nothing of — a comment's words written in its card, say — is found by asking it (`changed`), a moment after a hand
 * was last on the page, whether its file has changed since it was saved: `after` it, as soon as that is no work for it. Nothing is
 * while something is only tried in the file (`trying`). Answers what stops it.
 */
export function watchEdits(saves: Saves, { trying, changed, writing, composing, save, after }: {
  trying: () => boolean; changed: () => Promise<boolean>; writing: () => Promise<boolean>; composing: (now: boolean) => void; save: () => Promise<unknown>; after: number;
}): () => void {
  let later = 0;
  let stopped = false;
  const unwatch = watchHands(() => {
    if (trying()) return;
    saves.touched();
    window.clearTimeout(later);
    later = window.setTimeout(() => void changed().then((now) => now && !stopped && !trying() && saves.changed(), () => undefined), after);
  }, composing);
  saves.askedBy(async () => !trying() && changed());
  const unwatchKeys = watchSaveKeys(async () => {
    if (!trying() && (saves.now() !== "saved" || (await changed()) || (await writing()))) await save();
  });
  return () => {
    stopped = true;
    window.clearTimeout(later);
    unwatchKeys();
    unwatch();
  };
}
