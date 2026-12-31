// When the bar at the foot of a slideshow is seen, over the editor's (ShowBar.tsx) and over one published to the web
// (publishedDeck.ts) alike: as the pointer moves in the lower half of the screen, till it has rested five seconds. A
// move over the upper half, by one who points at something there, neither brings it nor keeps it.

/** How long the bar stays once the pointer rests, in milliseconds. */
export const restsFor = 5_000;

/** Whether what the pointer does over `stage` has the bar seen: a move or a press in its lower half; and a press of a finger or a pen, which may move nothing before it, anywhere. */
export function bringsBar({ type, pointerType, clientY }: PointerEvent, stage: Element): boolean {
  if (type === "pointerdown" && pointerType !== "mouse") return true;
  const { top, height } = stage.getBoundingClientRect();
  return clientY >= top + height / 2;
}
