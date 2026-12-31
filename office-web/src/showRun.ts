// A slideshow that goes on by itself: every so many seconds to the next press or slide, and with `repeats` from the last
// back to the first. A slide with a time of its own in the file goes on by that time, which the engine keeps, as it keeps
// the file's own repeating; nothing here is written into the file.
import type { ShowSet } from "./deckSlides";
import { onShow, shownNow, type Showing } from "./showPlaying";

export type ShowControl = {
  execute: (command: string, params?: object) => Promise<unknown>;
  request?: (method: string, params?: object) => Promise<unknown>;
  uiInspect?: () => Promise<unknown>;
};
/** How long a slide may be had to stay, in seconds; the second stands until another is picked. */
export const everySeconds = [1, 2, 3, 5, 10, 15, 20, 30, 60];

type Pace = { seconds: number; repeats: boolean };
/** What the person does in a show. */
const doings = ["keydown", "pointerdown", "fullscreenchange"];

type Slide = { hidden?: boolean };
type Animation = { start?: string; trigger?: unknown };
const slidesOf = async (control: ShowControl): Promise<Slide[]> => ((await control.execute("document.inspect")) as { slides?: Slide[] }).slides ?? [];

/**
 * Starts the show from the first slide it has, one hidden in the file passed over — the first of all where every one is —,
 * where it is `still` wanted once that is known. Answers whether it did.
 */
export async function showFromFirst(control: ShowControl, still: () => boolean = () => true): Promise<boolean> {
  const from = Math.max(0, (await slidesOf(control)).findIndex((one) => !one.hidden));
  if (!still()) return false;
  await control.execute("show.start", { from });
  return true;
}
/** What the slide on has left: a time of its own, which goes on by itself; nothing, with no press left on it and none after it that a show has; or more. */
async function left(control: ShowControl, { slide, step }: Showing, { timings }: ShowSet): Promise<"timed" | "nothing" | "more"> {
  const [slides, { animations = [], transition }] = await Promise.all([slidesOf(control),
    control.execute("slide.inspect", { index: slide }) as Promise<{ animations?: Animation[]; transition?: { advanceAfterMs?: number | null } | null }>]);
  if (timings && typeof transition?.advanceAfterMs === "number") return "timed";
  if (slides.some((one, at) => at > slide && !one.hidden)) return "more";
  return step >= animations.filter(({ start, trigger }) => start === "onClick" && !trigger).length ? "nothing" : "more";
}

/** Goes on by itself until stopped, or until its end: begun `again` there with `repeats`, else `stopped`. Answers what stops it. */
export function runShow(control: ShowControl, set: ShowSet, { seconds, repeats }: Pace, again: (still: () => boolean) => Promise<unknown>, stopped: () => void): () => void {
  let live = true;
  let timer = 0;
  // Where the wait began: gone on from there by hand, or by a time of its own, the slide has all of its wait again.
  const place = (now: Showing | null) => (now ? `${now.slide} ${now.step} ${Boolean(now.ended)}` : "");
  let at = place(shownNow());
  /** The wait, what the engine took to answer of it told off, so that the slides change by the clock. */
  const wait = (since = performance.now()) => {
    window.clearTimeout(timer);
    if (live) timer = window.setTimeout(() => void go().catch(stopped), Math.max(0, since + seconds * 1000 - performance.now()));
  };
  // What the person does while the engine is asked where the show is comes first: it may have ended the show, which begun
  // again would be back over the screen, or gone on in it by hand.
  let done = 0;
  const does = () => void (done += 1);
  for (const one of doings) window.addEventListener(one, does, true);
  const look = async () => (((await control.uiInspect?.()) as { showing?: Showing | null } | null)?.showing ?? null);
  const go = async () => {
    const begun = performance.now(), before = done;
    const still = () => live && done === before;
    const now = await look();
    if (!live || !now) return;
    // A screen left black, all the slides at once, a zoom, a number being typed: it goes on once back at the slide.
    if (now.blank || now.grid || now.zoom || now.zoomArm || now.goto) return wait();
    const more = now.ended ? "nothing" : await left(control, now, set);
    if (!live) return;
    if (!still()) return wait();
    if (more === "nothing" && !repeats) return stopped();
    if (more === "nothing") await again(still);
    else if (more === "more") await control.request?.("ui.key", { key: "PageDown" });
    at = place(await look());
    wait(begun);
  };
  wait();
  const deaf = onShow((now) => {
    if (place(now) === at) return;
    at = place(now);
    wait();
  });
  return () => {
    live = false;
    window.clearTimeout(timer);
    for (const one of doings) window.removeEventListener(one, does, true);
    deaf();
  };
}
