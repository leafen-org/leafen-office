// An engine answers what it is asked as it draws, and looks whether it has by a timer of its own, every few milliseconds.
// To a page being left no timer comes any more: however often it is had draw, its answers stayed with it, and the last
// letters of a cell being typed in were not kept. While something is asked of it by drawings and promises alone
// (atOnce.ts), each such look is done as soon as it has drawn: those it was waiting to do before too, as on a slow
// computer all that was asked with the last few keys is still unanswered, and the cell they were typed in isn't known.

/** The longest an engine waits before it looks. */
const looksWithin = 50;
/** A look asked for longer ago than this (ms) was given up: it isn't kept. */
const keptFor = 5_000;
/** Whether it is the engine's: what its WebAssembly waits by is no function of a script. */
const isEngines = (then: TimerHandler): then is (...rest: unknown[]) => void => typeof then === "function" && /\[native code\]/u.test(Function.prototype.toString.call(then));

/** The looks to come, in the order they were asked for, each with when that was. */
const looks = new Map<() => void, number>();
let watched = false;

/**
 * Has the looks of the engine that starts in this page be known. Every timer is set as it is asked for; a look done
 * sooner isn't done again by it, where the page stays.
 */
export function watchLooks(): void {
  if (watched) return;
  watched = true;
  const timer = window.setTimeout;
  window.setTimeout = ((then: TimerHandler, after?: number, ...rest: unknown[]) => {
    if ((after ?? 0) > looksWithin || !isEngines(then)) return timer.call(window, then, after, ...rest);
    const now = performance.now();
    for (const [old, at] of looks) if (now - at > keptFor) looks.delete(old);
    let looked = false;
    const look = () => {
      looks.delete(look);
      if (looked) return;
      looked = true;
      then(...rest);
    };
    looks.set(look, now);
    return timer.call(window, look, after);
  }) as typeof window.setTimeout;
}

/** Does `work`, which waits for promises alone, with what the engine is asked in it answered as it draws: `draws` has it draw, by `draw`, and look. */
export async function answeredAtOnce(draw: (() => void) | undefined, work: (draws: () => void) => Promise<void>): Promise<void> {
  await work(() => {
    draw?.();
    for (const look of [...looks.keys()]) look();
  });
}
