// What the Hangul studio has of its file as its page is left, put on this device at that moment as the other editors'
// is (atOnce.ts): the studio's frame tells it, asked by the browser whether it may be left (hangul-leaves.js). Nothing
// can be waited for then but what is promised already. The frame is told which changes are kept by now, and writes the
// file out only where there are others. Where the page hears nothing while the frame is at something, as in Safari's
// engine, it is told a small file at each change, and has it already as it goes.
import type { EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { withPreviewAtOnce } from "@leafen/shared-web/hangulPreview";
import type { Studio } from "./hangul";
import { hangulTyped } from "./hangulTyped";

/** How a save writes the file now: as HWPX, else as HWP where that has all of it; shut by its password. */
type As = { hwpx: boolean; password?: string };
/** The file as it is, or how many changes were counted by a `mark`; `goes`, the page may be gone next. */
type Told = { leafenLeaves?: "left" | "mark" | "busy" | "done"; bytes?: Uint8Array; goes?: boolean; mark?: number; count?: number; whole?: boolean; now?: number };
/**
 * The changes a file has, counted, at a moment of the frame's own (ms), and whether an HWP has all of it by the last look
 * at that: letters alone were typed since.
 */
export type Mark = { count: number; whole: boolean; now: number };

/** How long the frame may take to say how many changes it has counted: past it nothing is told to be kept. */
const answersIn = 2_000;
/**
 * Whether the frame has a process of its own is seen by its doing: it says something, is busy for `busyFor` (ms), and says
 * another. There the page hears the first at once: in Chrome, except on a phone or a computer with little memory, and in
 * no other browser. Looked at again after each of these (ms), as the page may have been busy itself.
 */
const busyFor = 8, again = [0, 150, 600, 2_000];
/**
 * Heard at once, the frame tells of what it has as the page goes alone, and writes the file out for it at no other time,
 * which the letters typed meanwhile would wait for. Elsewhere it tells of a file up to this, with no password to be shut
 * by, at each change too, as long as it writes it out in a moment (hangul-leaves.js).
 */
const small = 128 << 10;

export type HangulLeaves = {
  /** The changes the file has by now, asked before it is written out: what `kept` is told of it. */
  mark: () => Promise<Mark | null>;
  /** What `ask` has the studio do, and how long that held it (ms), the wait there for its turn not counted. */
  holding: <T>(ask: () => Promise<T>) => Promise<{ done: T; held: number }>;
  /** The file is open, and nothing typed yet: what the frame has to see of it first, it sees now. */
  opened: () => void;
  /** An HWP was seen to have all of what the file had at `mark`, or not to. */
  seen: (mark: Mark | null, whole: boolean) => void;
  /** What was written out after `mark` is on this device, or in the drive. */
  kept: (mark: Mark | null) => void;
  /** Has what a page of the file gone before typed last, which the file hasn't, go in first (hangulTyped.ts). */
  again: () => Promise<void>;
  /** The file is let go of: what the studio has of it is no one's any more, all of it in a copy where it is `copied`. */
  stop: (copied?: boolean) => void;
};

/**
 * Hears what the studio has as its page is left, from now on, with nothing in it, a file of `size`, changed yet: `left`
 * keeps it, with what is to be kept `beside` it. What is typed meanwhile is kept by itself for `whose` it is, but of a
 * file shut by a password, whose words anyone could read here.
 */
export function hangulLeaves(studio: Studio, size: number, as: () => As, left: (bytes: Uint8Array, beside?: EntryAtOnce[]) => void, whose: { user: string; file: () => string }): HangulLeaves {
  const say = (told: object, ports: MessagePort[] = []) => studio.element.contentWindow?.postMessage({ leafenLeaves: told }, "*", ports);
  const typed = as().password === undefined ? hangulTyped(studio, whose.user, whose.file) : null;
  // The changes there were once what was typed before had gone in again.
  let since = Infinity;
  const { port1: near, port2: itsOwn } = new MessageChannel();
  const asked = new Map<number, (mark: Mark | null) => void>();
  let marks = 0, lately: number[] = [];
  // The file as the frame last told it, and the changes in what is kept by now.
  let last: { bytes: Uint8Array; count: number } | null = null, keptTo = 0;
  const keeps = (bytes: Uint8Array, count: number) => {
    if (count <= keptTo) return;
    keptTo = count;
    void withPreviewAtOnce(bytes, as().password !== undefined).then((made) => made && left(made, typed?.beside(count)));
  };
  const goes = () => last && keeps(last.bytes, last.count);
  // Whether the frame is heard while it is busy, asked till it is, a few times.
  let busyAt = 0, tries = 0, trying = 0, stopped = false;
  const sees = () => void (trying = window.setTimeout(say, again[tries], { busy: busyFor }));
  const seen = () => {
    const apart = performance.now() - busyAt > busyFor / 2;
    tries += 1;
    if (apart) return say({ told: "apart" });
    if (tries === 1) say({ told: size <= small && as().password === undefined ? "each" : "going" });
    if (tries < again.length) sees();
  };
  const hears = (data: Told) => {
    if (stopped) return;
    if (data.leafenLeaves === "busy") return void (busyAt = performance.now());
    if (data.leafenLeaves === "done") return seen();
    if (data.leafenLeaves === "mark") return asked.get(data.mark ?? 0)?.({ count: data.count ?? 0, whole: Boolean(data.whole), now: data.now ?? 0 });
    const { bytes, count = 0 } = data;
    if (!(bytes instanceof Uint8Array)) return;
    last = { bytes, count };
    if (data.goes) goes();
  };
  const heard = ({ source, data }: MessageEvent<Told | null>) => void (source === studio.element.contentWindow && data?.leafenLeaves && hears(data));
  window.addEventListener("message", heard);
  near.onmessage = ({ data }: MessageEvent<Told>) => hears(data);
  for (const kind of ["beforeunload", "pagehide"]) window.addEventListener(kind, goes);
  say({ start: true, as: as() }, [itsOwn]);
  sees();
  const mark = () => new Promise<Mark | null>((resolve) => {
    const one = (marks += 1);
    const answer = (made: Mark | null) => (window.clearTimeout(timer), asked.delete(one), resolve(made));
    const timer = window.setTimeout(answer, answersIn, null);
    asked.set(one, answer);
    say({ mark: one });
  });
  return {
    mark,
    // The frame does what it is asked in turn, so it is between the two. Letters typed often come between them too: the
    // least of the last ones is without any.
    holding: async (ask) => {
      const began = performance.now();
      const [from, done, to] = await Promise.all([mark(), ask(), mark()]);
      lately = [...lately.slice(-15), from && to ? to.now - from.now : performance.now() - began];
      return { done, held: Math.min(...lately) };
    },
    opened: () => say({ opened: true }),
    seen: (made, whole) => {
      if (!whole) say({ seen: -1 });
      else if (made) say({ seen: made.count });
    },
    kept: (made) => {
      if (made === null) return;
      keptTo = Math.max(keptTo, made.count);
      say({ kept: made.count, as: as() });
      if (made.count >= since) typed?.kept();
    },
    again: async () => {
      if (await typed?.again()) since = (await mark())?.count ?? 0;
    },
    stop: (copied) => {
      stopped = true;
      typed?.stop(copied);
      window.clearTimeout(trying);
      near.close();
      window.removeEventListener("message", heard);
      for (const kind of ["beforeunload", "pagehide"]) window.removeEventListener(kind, goes);
      say({ as: null });
    },
  };
}
