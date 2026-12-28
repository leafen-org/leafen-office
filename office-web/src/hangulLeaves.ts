// What the Hangul studio has of its file as its page is left, put on this device at that moment as the other editors'
// is (atOnce.ts): the studio's frame tells it, asked by the browser whether it may be left (hangul-leaves.js). Nothing
// can be waited for then but what is promised already. The frame is told which changes are kept by now, and writes the
// file out only where there are others. A small file it tells at each change, and the page has it already as it goes.
import type { Studio } from "./hangul";
import { withPreviewAtOnce } from "./hangulPreview";

/** How a save writes the file now: as HWPX, else as HWP where that has all of it; shut by its password. */
type As = { hwpx: boolean; password?: string };
/** The file as it is, or how many changes were counted by a `mark`; `goes`, the page may be gone next. */
type Told = { leafenLeaves?: "left" | "mark"; bytes?: Uint8Array; goes?: boolean; mark?: number; count?: number };

/** How long the frame may take to say how many changes it has counted: past it nothing is told to be kept. */
const answersIn = 2_000;
/** A file up to this, with no password to be shut by, is told at each change, as long as the frame writes it out in a moment (hangul-leaves.js). */
const small = 128 << 10;

export type HangulLeaves = {
  /** The changes the file has by now, asked before it is written out: what `kept` is told of it. */
  mark: () => Promise<number | null>;
  /** What was written out after `mark` is on this device, or in the drive. */
  kept: (mark: number | null) => void;
  /** The file is let go of: what the studio has of it is no one's any more. */
  stop: () => void;
};

/** Hears what the studio has as its page is left, from now on, with nothing in it, a file of `size`, changed yet: `left` keeps it. */
export function hangulLeaves(studio: Studio, size: number, as: () => As, left: (bytes: Uint8Array) => void): HangulLeaves {
  const say = (told: object) => studio.element.contentWindow?.postMessage({ leafenLeaves: told }, "*");
  const asked = new Map<number, (count: number | null) => void>();
  let marks = 0;
  // The file as the frame last told it, and the changes in what is kept by now.
  let last: { bytes: Uint8Array; count: number } | null = null, keptTo = 0;
  const keeps = (bytes: Uint8Array, count: number) => {
    if (count <= keptTo) return;
    keptTo = count;
    void withPreviewAtOnce(bytes, as().password !== undefined).then((made) => made && left(made));
  };
  const goes = () => last && keeps(last.bytes, last.count);
  const heard = ({ source, data }: MessageEvent<Told | null>) => {
    if (source !== studio.element.contentWindow || !data?.leafenLeaves) return;
    if (data.leafenLeaves === "mark") return asked.get(data.mark ?? 0)?.(data.count ?? null);
    const { bytes, count = 0 } = data;
    if (!(bytes instanceof Uint8Array)) return;
    last = { bytes, count };
    if (data.goes) goes();
  };
  window.addEventListener("message", heard);
  for (const kind of ["beforeunload", "pagehide"]) window.addEventListener(kind, goes);
  say({ start: true, as: as(), small: size <= small && as().password === undefined });
  return {
    mark: () => new Promise((resolve) => {
      const mark = (marks += 1);
      const answer = (count: number | null) => (window.clearTimeout(timer), asked.delete(mark), resolve(count));
      const timer = window.setTimeout(answer, answersIn, null);
      asked.set(mark, answer);
      say({ mark });
    }),
    kept: (mark) => {
      if (mark === null) return;
      keptTo = Math.max(keptTo, mark);
      say({ kept: mark, as: as() });
    },
    stop: () => {
      window.removeEventListener("message", heard);
      for (const kind of ["beforeunload", "pagehide"]) window.removeEventListener(kind, goes);
      say({ as: null });
    },
  };
}
