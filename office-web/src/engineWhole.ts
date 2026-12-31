// When an editor's engine is shown whole, its own title bar and ribbon with it, and not under the page's
// bar (Editor.tsx's `cropped`): while a slideshow plays or its File screen shows. One of its own windows stands in
// the middle of its whole canvas, whose top the page's bar stands over, so one taller than what shows under the bar
// had its title, its close and its tabs there — a spreadsheet's Format Cells and Insert Function, a presentation's
// Symbol, in a laptop's window: it is shown over the page's bars (engineOver.ts), and the engine whole only where it
// doesn't say where its window is. A window the page opens one of its own in place of (menus/engineWindows.ts) is none.
import type { EngineControl, Inspected, Kind } from "./engine";
import { saysWhere, showOver } from "./engineOver";
import { whenShown } from "./engineShows";
import { isInstead } from "./menus/engineWindows";
import { noteShow, type Showing } from "./showPlaying";

/**
 * Tells `cropped` whether the engine is shown under the page's bar, as what it shows changes
 * (engineShows.ts), and keeps its ribbon folded there; a slideshow over the screen (`stage`, full
 * screen) leaves it with the show, and the show ends as the full screen is left: a
 * browser keeps the Escape that leaves it to itself, and the show went on in the page's window till another.
 * Answers what stops it.
 */
export function watchWhole(control: EngineControl, stage: () => HTMLElement | null, cropped: (now: boolean) => void, kind: Kind | null = null): () => void {
  let live = true;
  // A slideshow seen playing: the full screen goes with it once it ends. A show still starting, and the full
  // screen the person asked for alone (View › Full screen), keep it: it was taken away at once, before the show
  // had begun and as soon as View › Full screen had been pressed.
  let played = false;
  // A show goes on by itself too, by the file's own times, which nothing the person does tells of: one that plays is asked again and again.
  let watching = 0;
  const watch = (on: boolean) => {
    if (on === watching > 0) return;
    if (on) watching = window.setInterval(() => void control.uiInspect().then(told, () => undefined), 400);
    else watching = (window.clearInterval(watching), 0);
  };
  const told = (seen: Inspected) => {
    if (!live) return;
    noteShow((seen.showing ?? null) as Showing | null);
    watch(Boolean(seen.showing));
    // Word's engine lists its open dialogs (on the web, that a modal one is open) instead.
    const opened = Boolean(seen.dialog || seen.dialogs?.length) && !(kind === "xlsx" && isInstead(seen));
    const over = opened && !seen.showing && saysWhere(seen);
    const under = !(seen.showing || seen.backstage || seen.ui?.backstage || (opened && !over));
    cropped(under);
    showOver(stage(), under && over ? seen : null);
    // Its ribbon stays folded under the bar, whose rows are cut away with it: pressed open meanwhile, as shown whole, it is folded again.
    if (under && seen.ui?.ribbonCollapsed === false) void control.request("ui.set", { ribbonCollapsed: true }).catch(() => undefined);
    const shown = stage();
    if (seen.showing) played = true;
    else if (played) {
      played = false;
      if (shown && document.fullscreenElement === shown) void document.exitFullscreen().catch(() => undefined);
    }
  };
  const stop = whenShown(control, told);
  // Whether the stage has the screen, as a show over it starts there.
  let over = false;
  const turned = () => {
    const was = over;
    over = document.fullscreenElement !== null && document.fullscreenElement === stage();
    if (was && !over) void control.uiInspect().then((seen) => seen.showing && control.execute("show.end")).catch(() => undefined);
  };
  document.addEventListener("fullscreenchange", turned);
  return () => {
    live = false;
    stop();
    watch(false);
    noteShow(null);
    showOver(stage(), null);
    document.removeEventListener("fullscreenchange", turned);
  };
}

/**
 * Starts a slideshow over the screen (`stage`, full screen), or with `inWindow` over the page's window alone, as one
 * whose full screen is refused is (show-bar.css): the show once the full screen is in, or refused. Begun
 * while the screen was still going full, the show had a Mac's WebKit never get there and leave the page out of its
 * window (the Leafen app's window lost its page). Till it is seen the stage is black, as the show's own ground is: shown
 * whole, the engine had its title bar and ribbon there meanwhile, and its own bar over the show's first moment.
 */
export function showWhole(stage: HTMLElement | null, start: () => void, inWindow = false): void {
  if (stage) {
    stage.dataset.show = "coming";
    window.setTimeout(() => stage.dataset.show === "coming" && delete stage.dataset.show, longest);
  }
  const full = inWindow ? undefined : stage?.requestFullscreen?.();
  if (full) void full.then(start, start);
  else start();
}
/** A show that hasn't come by then won't: the engine refused it. */
const longest = 4_000;
