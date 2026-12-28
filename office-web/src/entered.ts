// An Enter that is the person's: one pressed while letters are being put
// together (Korean, Japanese, Chinese) only settles them, and the browser
// sends the Enter itself after it. Every field that acts on Enter asks here.
import type { KeyboardEvent } from "react";
import { endLetter } from "./composing";

export { fieldEnter as entered } from "@leafen/shared-web/fieldKeyBoundary";

let sending: Promise<void> | null = null;
/**
 * ⌘Enter, or Ctrl+Enter: what a box of several lines is sent by, as its button sends it, where Enter alone breaks a line.
 * `send` is asked once the letter being put together in it, if one is, is written there. Answers whether it was that.
 */
export function sentByKeys(event: KeyboardEvent, send: () => void): boolean {
  if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.altKey) return false;
  event.preventDefault();
  event.stopPropagation();
  // Pressed with a letter being put together, it comes a second time once the input method has ended that.
  if (!event.repeat && !sending) sending = endLetter().then(send).finally(() => (sending = null));
  return true;
}
