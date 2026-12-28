// The list of slides down a presentation's side, pressed twice: a slide in it is chosen, as by one press, and no more.
// The engine starts a slideshow there, over all the screen, at a second press soon after another and at its place. So
// that one is kept from it: the slide is chosen already. One that goes on to drag the slide is given to it as it begins
// to move; what moves is no press it counts.
import { showPlaying } from "../showPlaying";

/** How soon after a press, in milliseconds, and how near it another is its second: the engine's 300 and 6, and more for where it draws slowly. */
const soon = 500, near = 8;
/** How far the pointer moves till it drags. */
const drags = 4;
const apart = (one: MouseEvent, other: MouseEvent) => Math.hypot(one.clientX - other.clientX, one.clientY - other.clientY);

/** `inList` says whether a press on the engine's canvas is in the list. Answers what stops it. */
export function pressedOnce(inList: (press: PointerEvent) => boolean): () => void {
  let last: PointerEvent | null = null;
  let kept: PointerEvent | null = null;
  const down = (event: PointerEvent) => {
    // One of the page's own, or a kept one given: it is as it should be.
    if (!event.isTrusted) return;
    kept = null;
    const listed = event.button === 0 && event.target instanceof HTMLCanvasElement && !showPlaying() && inList(event);
    if (!listed || !last || event.timeStamp - last.timeStamp > soon || apart(event, last) > near) return void (last = listed ? event : null);
    kept = event;
    event.stopImmediatePropagation();
  };
  const move = (event: PointerEvent) => {
    if (!kept || event.pointerId !== kept.pointerId || apart(event, kept) < drags) return;
    const press = kept;
    kept = last = null;
    press.target?.dispatchEvent(new PointerEvent("pointerdown", press));
  };
  const up = (event: PointerEvent) => {
    if (!kept || event.pointerId !== kept.pointerId) return;
    kept = null;
    event.stopImmediatePropagation();
  };
  const hears = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up]] as const;
  for (const [kind, hear] of hears) window.addEventListener(kind, hear, true);
  return () => {
    for (const [kind, hear] of hears) window.removeEventListener(kind, hear, true);
  };
}
