// The room the engine has for a slideshow. Along its canvas's start edge, at the foot, it draws a bar of its own and the
// number of a slide being typed, over all the slides at once a heading, and after the last slide a line — in English
// whatever the screen speaks. The page has a bar of its own for them (ShowBar.tsx), and gives the engine a canvas larger
// than the stage, whose edges, where the engine draws those, are past the stage's: above and under a slide as wide as the
// stage, at both sides of one as high as it, so that the slide is as large and stands where it did (show-bar.css).
import type { Showing } from "./showPlaying";

/** Which of the canvas's edges are past the stage's, as the style sheet names them. */
export type Room = "tall" | "wide" | "slides" | "ended";

/** The room for what the show shows, of a slide `slideShape` times as wide as high in a stage `stageShape` times. */
export function roomFor(showing: Showing, slideShape: number, stageShape: number): Room {
  if (showing.ended) return "ended";
  if (showing.grid) return "slides";
  return stageShape <= slideShape ? "tall" : "wide";
}
