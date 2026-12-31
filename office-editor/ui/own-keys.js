// An engine does what a shortcut says and leaves it to the browser all the same, which goes back a page by ⌘[ and gives the
// keys to the address by ⌘L. Both pages that start an engine (craft-host.js startEngine) have the browser kept from those of
// its list: the office's own, whose menus have keys of theirs besides (office-web menus/keptFromBrowser.ts), and a page's file
// opened in this package (app.js). One rule says for all which are the browser's to keep (shared-web editorsKeys.js).
import { editorsAlone, keptByBrowser, pressedOnce } from "./editorsKeys.js";
import { engineKeys } from "./engine-keys.js";
import { takenByEngine } from "./late-keys.js";

let watching = false;

/** Has the shortcuts of the engine started in the page be its alone from now on. */
export function keepKeysFromBrowser(app) {
  if (watching) return;
  watching = true;
  const own = engineKeys[app].filter((keys) => !keptByBrowser(keys));
  editorsAlone((event) => takenByEngine(event.target) && own.some((keys) => pressedOnce(keys, event)));
}
