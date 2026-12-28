// What an engine shows, heard as it may have changed: its package asks it after a key, a press or a command that may
// change it (the package's engine-shows.js). An engine draws itself over for every question, so nothing here asks one
// again and again while a file only stands open.

/** From the package that tells what its engine shows: `told` hears it, and whether all of the engine is shown; it answers what stops it. */
export type Shows<Seen> = (told: (seen: Seen, all: boolean) => void) => () => void;

/** How often an engine is asked whose package doesn't tell. */
const every = 400;

/** Tells `told` what the engine of `control` says of itself, as what it shows may have changed. Answers what stops it. */
export function whenShown<Seen>(control: { uiInspect?: () => Promise<unknown>; shows?: unknown }, told: (seen: Seen) => void): () => void {
  if (control.shows) return (control.shows as Shows<Seen>)(told);
  const timer = window.setInterval(() => void control.uiInspect?.().then((seen) => seen && told(seen as Seen), () => undefined), every);
  return () => window.clearInterval(timer);
}
