// Whether a person who reads what is drawn of a file while its editor comes went on reading after they last did something
// in it: what they read stays in view then, and otherwise the place they pressed or typed at does.
export type ScrolledOn = {
  /** How often it was scrolled by now. */
  times: () => number;
  /** Whether it was, and nothing was pressed since, nor a key. */
  last: () => boolean;
  stop: () => void;
};

export function scrolledOn(root: () => HTMLElement | null): ScrolledOn {
  let times = 0, last = false;
  const stop = new AbortController();
  const on = (type: string, heard: (event: Event) => void) => window.addEventListener(type, heard, { capture: true, passive: true, signal: stop.signal });
  on("scroll", ({ target }) => {
    if (!(target instanceof Node) || !root()?.contains(target)) return;
    times += 1;
    last = true;
  });
  for (const type of ["pointerdown", "keydown"]) on(type, ({ isTrusted }) => isTrusted && (last = false));
  return { times: () => times, last: () => last, stop: () => stop.abort() };
}
