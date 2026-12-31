// The keys a presentation's slideshow starts by, beside ⌘Enter, which is a line of the menus: ⌘⇧Enter from the first
// slide, F5 from the first and, with Shift, from the one shown. All of them start it as the button in the head does, over
// the whole screen. F5 was the engine's, which began the show in the page's window with the head over it; and with
// something typed not kept yet it read the page again (aboutToLeave.ts), a show asked for before an audience.
import { pressed } from "./menus/keys";
import { whoseKey } from "./menus/whoseKeys";
import { showPlaying } from "./showPlaying";

/** How a slideshow starts: from the slide shown, or from the first. */
export type Started = "shown" | "start";

let editing = false;
/** Whether F5 is the show's, whichever keys are held with it: where a presentation is edited. Elsewhere it is the browser's, and in a window or a field of the page's. */
export const playsByF5 = (event: KeyboardEvent): boolean => editing && event.key === "F5" && whoseKey(event) !== "away";

/** Has the keys `start` a show; F5 only where the presentation is edited (`edited`). Answers what stops it. */
export function startByKeys(start: (from: Started) => void, edited: boolean): () => void {
  editing = edited;
  const press = (event: KeyboardEvent) => {
    const f5 = playsByF5(event);
    if (!f5 && !(pressed("Mod+Shift+Enter", event) && whoseKey(event) !== "away")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // In a show F5 does nothing: one is on.
    if (!event.repeat && !(f5 && showPlaying())) start(f5 && event.shiftKey ? "shown" : "start");
  };
  window.addEventListener("keydown", press, true);
  return () => {
    editing = false;
    window.removeEventListener("keydown", press, true);
  };
}
