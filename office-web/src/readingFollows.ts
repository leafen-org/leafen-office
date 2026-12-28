// A file read and not edited, followed: as the drive has a newer version of it — the person editing it, another of the
// reader's own windows or an agent saved one —, it is read again and drawn in the place of what was, the person left where
// they were in it (readingPlace.ts). What tells of it is the drive's word of the file, which the page's bands hear too
// (fileStands.tsx): a file read under a band that is of now is the file as it is now. One for every kind of editor.
import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { hangulShut } from "@leafen/shared-web/hangulShut";
import { isBroken } from "./brokenHere";
import type { Kind } from "./engine";
import { heldReading, type HeldReading } from "./heldReading";
import { drawPages, hangulFile, readInLight, readPages } from "./read";
import { drawAgain } from "./readingPlace";
import { Refusal } from "./refusals";
import { askFor, openedBy, type Asked, type Opened as Unshut } from "./sealed";
import { host, openForEditing, type Content, type DriveFacts, type Opened } from "./wopi";

/** The least between two readings, and as many times as long as the last took: a large file someone types in isn't read without end. */
const apartLeast = 2_000;
const apartTimes = 2;
const apartMost = 60_000;
/** How long after one that didn't come it is asked for again. */
const againAfter = 5_000;

/** How a page reads its file again. */
export type ReadAgain = {
  /** The version drawn, as it was read; null where that isn't known: the first told of is taken for it. */
  shown: string | null;
  /** The page still reads it. */
  live: () => boolean;
  /** Reads it as it is now and draws it, `drawn` called once it is, before it shows; answers the version, where that is known. Fails where it doesn't come. */
  again: (drawn: () => void) => Promise<string | void>;
};

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

/** What each way of reading a file again is given of the page that reads it. */
type Read = {
  fileId: string; /** As it was opened first. */ opened: Opened; base: string; language: string; root: () => HTMLElement | null; live: () => boolean;
  /** What the page holds of the file, for what else is done with its bytes. */ latest: { current: Content | null };
  /** The box asking for the password that keeps the file shut now. */ asked: (asked: Asked | null) => void;
};

/** The file as the drive has it now, by the ticket it was opened with, or by a new one where that is over. */
async function newestOf({ fileId, opened }: Read): Promise<{ file: ReturnType<typeof host>; content: Content }> {
  const file = host(opened);
  try {
    if (opened.wopiSrc) return { file, content: await file.content() };
  } catch (error) {
    if (!(error instanceof Refusal) || error.status !== 401) throw error;
  }
  const anew = host(await openForEditing(fileId));
  return { file: anew, content: await anew.content() };
}

/** Draws a version that came: one that can't be drawn leaves what was drawn till there is a newer one. Answers which it was. */
const orAsItWas = (content: Content, draw: () => Promise<void>): Promise<string> => draw().then(() => content.version, () => content.version);

/** A Word, Excel or PowerPoint file read in the light view (firstLook.ts): `open` holds it opened, and `broken` hears that some of it, or all (`none`), can't be read any more, or can again. */
export function lightAgain({ kind, name, tabs, open, hurt, none, broken, ...of }: Read & {
  kind: Kind; name: string; tabs: () => HTMLElement | null; open: { current: Unshut | null }; hurt: boolean;
  none: (bytes: Uint8Array) => boolean; broken: (now: boolean, file: ReturnType<typeof host>) => void;
}): ReadAgain {
  const { base, language, live, latest } = of;
  let was = hurt;
  return {
    shown: latest.current?.version || null, live,
    again: async (drawn) => {
      const { file, content } = await newestOf(of);
      return orAsItWas(content, async () => {
        const opened = await openedBy(base, kind, content.bytes, (now) => live() && of.asked(now));
        const now = (await isBroken(opened.bytes)) || none(opened.bytes);
        const [root, under] = [of.root(), tabs()];
        if (!live() || !root || !under) return;
        if (now !== was) broken((was = now), file);
        await drawAgain(root, under, () => readInLight(base, kind, opened.bytes, name, language, root, under, { changes: true }), () => ([latest.current, open.current] = [content, opened], drawn()));
      });
    },
  };
}

/** A Hangul file, its pages drawn by rhwp: `held` hears how it is held now, where it isn't one to be changed (heldReading.ts). */
export function hangulAgain({ facts, held, ...of }: Read & { facts: DriveFacts; held: (now: HeldReading | null) => void }): ReadAgain {
  const { base, language, live, latest } = of;
  return {
    shown: latest.current?.version || null, live,
    again: async (drawn) => {
      const { file, content } = await newestOf(of);
      return orAsItWas(content, async () => {
        const { bytes } = content;
        const doc = (await hangulShut(bytes)) ? await hangulFile(base, bytes).catch(async () => (await askFor(base, bytes, (now) => live() && of.asked(now))).doc) : null;
        const now = await heldReading(base, bytes, file, facts, language);
        const root = of.root();
        if (!live() || !root) return;
        held(now);
        await drawAgain(root, null, async () => (doc ? drawPages(doc, root).all : readPages(base, bytes, root)), () => ((latest.current = content), drawn()));
      });
    },
  };
}

/** Hears of each newest version of the file: one reading at a time, the last told of read last. */
function follower({ shown, live, again }: ReadAgain, drawn: () => void): (head: string) => void {
  let [now, wanted, reading] = [shown, shown, false];
  const read = async () => {
    while (live() && now !== wanted) {
      const told = wanted, from = performance.now();
      let failed = false;
      try {
        const version = await again(drawn);
        now = told;
        // Newer already than was told of: that is told of yet, and is what shows.
        if (version && wanted === told) now = wanted = version;
      } catch (error) {
        // No longer theirs to read: the page says what became of it (fileFate.tsx), over what they read.
        if (error instanceof Refusal && (error.status === 403 || error.status === 404)) return;
        failed = true;
      }
      const took = performance.now() - from;
      await pause(failed ? againAfter : Math.min(apartMost, Math.max(apartLeast, took * apartTimes)));
    }
  };
  return (head) => {
    now ??= head;
    wanted = head;
    if (reading) return;
    reading = true;
    void read().finally(() => (reading = false));
  };
}

/**
 * The page's following of the file it reads: `follow` takes how it is read again once it is drawn, `heard` each word of its
 * newest version, and `times` counts how often it was drawn anew, for what reads the file's bytes beside it.
 */
export function useReadAgain(): { times: number; heard: (head: string | undefined) => void; follow: (how: ReadAgain) => void } {
  const [times, setTimes] = useState(0);
  const last = useRef<string | undefined>(undefined);
  const told = useRef<((head: string) => void) | null>(null);
  const heard = useCallback((head: string | undefined) => {
    if (!head) return;
    last.current = head;
    told.current?.(head);
  }, []);
  const follow = useCallback((how: ReadAgain) => {
    // At once, for what stands beside it to be of the version drawn as that shows.
    told.current = follower(how, () => flushSync(() => setTimes((now) => now + 1)));
    // Told of while it was drawn first.
    if (last.current) told.current(last.current);
  }, []);
  return { times, heard, follow };
}
