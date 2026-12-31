// What a person reads in a document or a workbook while its editor comes, shown in the editor as that takes the place of
// what was drawn to read: the file stood at its beginning again, however far down they had read. Only the view goes
// there (the package's read-place.js); what they pressed and typed has its own place (firstLook.ts), and what they went
// on to read after that is shown again once it is there. A file they didn't scroll is as its editor opens it.
import { readPlace, type Kind, type Looks } from "./engine";
import { scrolledOn } from "./scrolledOn";

/** How long the editor is waited for to show it, which takes some twenty of its drawings, each long on a slow computer: in a tab no one looks at it may draw nothing, and the file opens all the same. */
const most = 10_000, mostBehind = 3_000;
/** How often it is shown anew where the person reads on meanwhile. */
const times = 5;

export type SeenThrough = {
  /** Has the editor, drawn under what is read, show the same. */
  shows: (control: Looks) => Promise<void>;
  /** Has it show that again after what was pressed and typed before it is in its place, `rested` where the file's tab had left the person. */
  again: (rested: Promise<void> | null) => Promise<void>;
  stop: () => void;
};

export function seenThrough(base: string, kind: Kind, root: () => HTMLElement | null, tabs: () => HTMLElement | null): SeenThrough {
  const part = readPlace(base), on = scrolledOn(root);
  let shown: ((signal: AbortSignal) => Promise<unknown>) | null = null;
  // Past that it is scrolled no further: the person may scroll it themselves by then.
  const within = async (shows: (signal: AbortSignal) => Promise<unknown>) => {
    const end = new AbortController();
    await Promise.race([shows(end.signal).catch(() => undefined), new Promise((done) => window.setTimeout(done, document.hidden ? mostBehind : most))]);
    end.abort();
  };
  return {
    shows: async (control) => {
      const read = await part, at = root(), under = tabs(), canvas = at?.parentElement?.querySelector("canvas");
      if (!read || !at || !under || !canvas) return;
      for (let time = 0; time < times; time += 1) {
        const from = on.times();
        const place = read.lookedAt(kind, at, under, shown !== null);
        if (!place) return;
        shown = (signal) => read.lookAt(kind, control, canvas, place, signal);
        await within(shown);
        if (from === on.times()) return;
      }
    },
    again: async (rested) => {
      on.stop();
      if (!shown || !on.last()) return;
      await rested;
      await within(shown);
    },
    stop: on.stop,
  };
}
