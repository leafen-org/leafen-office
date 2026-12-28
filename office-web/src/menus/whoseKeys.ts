// Whose a key pressed on an editor's page is. The page's shortcuts are the file's: with the keys in a window of the page's
// over it, or in a field beside it — a comment being written, the file's name — they acted on the file behind all the
// same, and ⌘Enter, which sends a comment, started a presentation's show. There they are that window's or field's, but
// for what shows something of the page's own or prints the file, which the browser would do something else for.
import { windowOver } from "../keysBack";
import { showPlaying } from "../showPlaying";
import { pressed } from "./keys";

/** Prints the file, whatever is over it. */
const inWindow = ["Mod+P"];
/** Beside it: finding in it, the menus' search and the list of shortcuts, and opening another file, too. */
const inField = [...inWindow, "Mod+F", "Mod+Shift+H", "Alt+/", "Mod+/", "Mod+O"];

const fields = "input:not([type=checkbox], [type=radio], [type=button]), textarea, select, [contenteditable]:not([contenteditable=false])";
/** Whether the keys are in a field of the page's, and not in the document, whose engine reads them by a field of its own in the stage. */
const inOwnField = (target: EventTarget | null): boolean =>
  target instanceof Element && Boolean(target.closest(fields)) && !target.matches(".office-stage > input, .office-stage > textarea");

/** The file's; or nobody's here: a window's or a field's own ("away"), or a slideshow's, which none of the page's shortcuts changes the file under ("show"). */
export function whoseKey(event: KeyboardEvent): "file" | "away" | "show" {
  const but = (keys: string[]) => keys.some((one) => pressed(one, event));
  if (windowOver()) return but(inWindow) ? "file" : "away";
  if (inOwnField(event.target)) return but(inField) ? "file" : "away";
  return showPlaying() && !but(inWindow) ? "show" : "file";
}
