// What a slideshow playing in the editor shows, as engineWhole.ts sees it start, go on and end. The slide shown is the
// file's own, and under the show it is still the editor's: the page's shortcuts, its menu under the right button, what is
// pasted or cut worked on it behind what an audience was looking at — a slide put in, a title deleted, and saved. While
// one plays none of them does. The show's bar (ShowBar.tsx) hears each change.
export type Showing = {
  /** The slide on, from 0, and how many of its presses are done. */
  slide: number; step: number;
  /** Past the last slide: its closing screen. */
  ended?: boolean;
  /** All the slides at once, to pick one of. */
  grid?: boolean;
  blank?: string | null;
  /** Zoomed in, or waiting for the press that says where. */
  zoom?: unknown; zoomArm?: boolean;
  /** The number of a slide being typed, which Enter goes to. */
  goto?: string | null;
};
let showing: Showing | null = null;
const hearing = new Set<(now: Showing | null) => void>();
export const showPlaying = (): boolean => showing !== null;
export const shownNow = (): Showing | null => showing;
export function noteShow(now: Showing | null): void {
  if (JSON.stringify(now) === JSON.stringify(showing)) return;
  showing = now;
  for (const hear of hearing) hear(now);
}
/** Hears what the show shows as it changes, null as it ends; answers what stops it. */
export function onShow(hear: (now: Showing | null) => void): () => void {
  hearing.add(hear);
  return () => void hearing.delete(hear);
}

// Heard before the engine's package hears them (pasting.js), as this page starts before it does.
if (typeof window !== "undefined") {
  for (const kind of ["paste", "cut", "copy", "drop"] as const) {
    window.addEventListener(kind, (event) => {
      if (!showing || !(event.target instanceof Element) || !event.target.closest(".office-stage")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
}
