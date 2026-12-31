// What is pressed and typed while an editor opens its file (keptKeys.ts) kept on this device as it is typed, by the
// person and their page, until the editor has it: the page said it goes in once the file is open, and a page gone
// before then — its tab closed, the browser or the Leafen app ended, the computer — would have taken it along. The
// file's next opening here by the same person has it go in first, each word where it was typed, as it would have; what
// has no place there any more waits here till the person presses one. A page still keeping its own (another tab opening
// the file now) is left to it. Kept as the person's other writing here
// is (shared-web writtenHere.ts): counted, and asked about, before they sign out, and gone with a sign-out by hand.
import { randomUUID } from "@leafen/shared-web/browserCrypto";
import { readyAtOnce, writeAtOnce, type EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { changeWritten, changeWrittenEntries, readWritten } from "@leafen/shared-web/writtenHere";
import type { Kept } from "@leafen/shared-web/keptKeys";
import { seenWithin } from "@leafen/shared-web/seenWithin";
import type { Run } from "./typedAfter";

export const NAME = "leafen-office-typed-ahead" as const;
/** Held by each page as long as it keeps its own: one not held is of a page gone. */
const heldBy = (page: string) => `${NAME}:${page}`;
/** A name for what this page keeps, held till it is let go of. */
export function onePage(): { page: string; letGo: () => void } {
  const page = randomUUID();
  let end: () => void = () => undefined, gone = false;
  void navigator.locks?.request(heldBy(page), () => (gone ? undefined : new Promise<void>((done) => (end = done)))).catch(() => undefined);
  return { page, letGo: () => ((gone = true), end()) };
}

/**
 * A place pressed as it can be kept: a paragraph of a document drawn to read by its place among them, and its words to
 * know it again by, as is a Hangul page; any other (a cell, a slide, the editor itself) as it is.
 */
type Place = { paragraphs: { at: number; text: string; letters: number; spaces: number }[] } | { hwpPage: number; text?: string; x: number; y: number } | { plain: unknown };
type Typed = string | { key: string; shiftKey: boolean } | { place: Place | null };
/**
 * A page's: the file it was typed over, and when it was last kept; or `after`, what was typed in it once it was open, and
 * `loose`, words typed in it then whose place its editor hadn't told (typedAfter.ts).
 */
type Ahead = { fileId: string; kept: Typed[]; at: number; after?: Run[]; loose?: string[] };

/** What pages gone kept of the file, oldest first. */
async function leftOf(user: string, fileId: string, page = ""): Promise<[string, Ahead][]> {
  const held = new Set((await navigator.locks?.query().catch(() => null))?.held?.map(({ name }) => name));
  return Object.entries(await readWritten<Ahead>(NAME, user))
    .filter(([other, ahead]) => other !== page && ahead?.fileId === fileId && Array.isArray(ahead.kept) && !held.has(heldBy(other)))
    .sort(([, one], [, other]) => one.at - other.at);
}
/** Of those, what was typed in the file once it was open and it isn't known to have. */
export const wordsLeft = async (user: string, fileId: string) => (await leftOf(user, fileId)).filter(([, { after, loose }]) => after?.length || loose?.length);

/** The files with something typed as they opened that waits here for their next opening. */
export const filesTypedAhead = async (user: string): Promise<string[]> => Object.values(await readWritten<Ahead>(NAME, user)).map(({ fileId }) => fileId);

/**
 * What was typed as a file made on this device opened goes in as the one it became in the drive opens; or, where what was
 * left of a file went in a copy, what was typed `after` that alone.
 */
export const typedAheadIn = (user: string, fileId: string, became: string, after = false) => changeWritten<Ahead>(NAME, user, (all) => {
  for (const [page, ahead] of Object.entries(all)) if (ahead?.fileId === fileId && (!after || ahead.after)) all[page] = { ...ahead, fileId: became };
});

/** Lets go of what was typed `after` in a file the person can no longer reach: what that made of it is in a copy of their own, or with its owner. */
export const forgetTyped = (user: string, fileId: string) => changeWritten<Ahead>(NAME, user, (all) => {
  for (const [page, ahead] of Object.entries(all)) if (ahead?.fileId === fileId && ahead.after) delete all[page];
});

/** How long a page that keeps its own is waited for, to have gone (ms). */
const freeWithin = 1_000;
/** What pages gone before this one kept of a file that opens by a password, to be kept in the page alone: here anyone could read it. */
export async function takeTyped(user: string, fileId: string, stage: HTMLElement): Promise<Kept[]> {
  const all = Object.entries(await readWritten<Ahead>(NAME, user)).filter(([, ahead]) => ahead?.fileId === fileId && Array.isArray(ahead.kept) && !ahead.after);
  // The page's own is let go of only now; another tab's, which opens the file too, is that one's.
  const free = await Promise.all(all.map(([page]) => navigator.locks?.request(heldBy(page), { signal: AbortSignal.timeout(freeWithin) }, () => true).catch(() => false) ?? true));
  const gone = all.filter((_, at) => free[at]).sort(([, one], [, other]) => one.at - other.at);
  if (gone.length) await changeWrittenEntries(NAME, user, gone.map(([page]) => page), (all) => gone.forEach(([page]) => delete all[page]));
  return gone.flatMap(([, { kept }]) => keptNow(kept, stage));
}

// The drawn file's paragraphs and pages, as what is drawn to read (the package's pressed-place.js) and the Hangul
// pages (hangulAhead.js) name them.
const PARAGRAPHS = "section.docx article p";
const LIGHT = "main.light";
const PAGES = "main.hwp-pages .hwp-page";
const squeezed = (text: string | null) => String(text ?? "").replace(/[\s\uFFFC]+/gu, "");

/** The paragraphs of a document drawn to read, each with its words: those it goes on with on the next page too, which may be cut from it elsewhere at another opening. */
function paragraphsIn(light: Element): { paragraph: Element; text: string }[] {
  const all: { paragraph: Element; text: string }[] = [];
  for (const paragraph of light.querySelectorAll<HTMLElement>(PARAGRAPHS)) {
    const text = squeezed(paragraph.textContent), { continued } = paragraph.dataset, last = all.at(-1);
    if (continued && continued !== "page" && last && !paragraph.closest("td, th")) last.text += text;
    else all.push({ paragraph, text });
  }
  return all;
}

type End = { paragraph: Element; letters: number; spaces: number };
const isDocument = (place: object): place is { light: Element; ends: End[] } => "light" in place && "ends" in place && Array.isArray(place.ends);
const isPage = (place: object): place is { page: Element; x: number; y: number } => "page" in place && place.page instanceof Element;

function keptPlace(place: object | null, stage: HTMLElement): Place | null {
  if (!place) return null;
  if (isDocument(place)) {
    const all = paragraphsIn(place.light);
    return { paragraphs: place.ends.map(({ paragraph, letters, spaces }) => {
      const at = all.findIndex((one) => one.paragraph === paragraph);
      return { at, text: all[at]?.text ?? squeezed(paragraph.textContent), letters, spaces };
    }) };
  }
  if (isPage(place)) return { hwpPage: [...stage.querySelectorAll(PAGES)].indexOf(place.page), text: squeezed(place.page.textContent), x: place.x, y: place.y };
  try {
    return { plain: JSON.parse(JSON.stringify(place)) as unknown };
  } catch {
    return null;
  }
}

/**
 * The place as the file is drawn now: a paragraph found by its words where those at its place differ, a Hangul page only
 * as it was, a place on it being where its words stood; null where it isn't to be found.
 */
function placeNow(place: Place | null, stage: HTMLElement): object | null {
  if (!place) return null;
  if ("plain" in place) return place.plain && typeof place.plain === "object" ? place.plain : null;
  if ("hwpPage" in place) {
    const page = stage.querySelectorAll(PAGES)[place.hwpPage];
    const asItWas = place.text === undefined || !page?.firstChild || squeezed(page.textContent) === place.text;
    return page && asItWas ? { page, x: place.x, y: place.y } : null;
  }
  const light = stage.querySelector(LIGHT);
  const all = light ? paragraphsIn(light) : [];
  const ends = place.paragraphs.map(({ at, text, letters, spaces }) => {
    const same = all.filter((one) => one.text === text);
    const found = all[at]?.text === text ? all[at] : same.length === 1 ? same[0] : null;
    return found && { paragraph: found.paragraph, letters, spaces };
  });
  return light && ends.every(Boolean) ? { light, ends } : null;
}

/** Whether a place is one of what is drawn to read. */
const inRead = (one: Typed) => typeof one === "object" && "place" in one && one.place !== null && !("plain" in one.place);
/** What is drawn to read is waited for this long: past it a place in it isn't known. */
const drawnMs = 10_000;

const keptOf = (kept: Kept[], stage: HTMLElement): Typed[] =>
  kept.map((one) => (typeof one === "object" && "place" in one ? { place: keptPlace(one.place, stage) } : one));
const keptNow = (typed: Typed[], stage: HTMLElement): Kept[] =>
  typed.map((one) => (typeof one === "object" && "place" in one ? { place: placeNow(one.place, stage) } : one));

export type TypedAhead = {
  /** What the page keeps now: on the device, in place of what it kept before; nothing once it is empty. */
  keep: (kept: Kept[]) => void;
  /**
   * Waits, where what pages of the file gone before this one kept has a place in what is drawn to read, till that is
   * `drawn`, to be looked for in it (earlier): an editor whose engine is here may open before it.
   */
  drawnFor: (drawn: Promise<unknown>) => Promise<void>;
  /**
   * Has what pages of the file gone before this one kept, oldest first, put before what it keeps (`put`, which answers
   * all it keeps then): theirs no more, this page's now, in one change on the device.
   */
  earlier: (put: (before: Kept[]) => Kept[]) => Promise<void>;
  /**
   * What the page keeps from now on, in place of what it kept before, to be put on the device by who asks, in one go with
   * what the rest became (inHand.ts): with a file kept whole, `without` which it stays as it was.
   */
  becomes: (kept: Kept[]) => EntryAtOnce;
  /** The editor has what the page kept: nothing of it waits here. */
  done: () => void;
  /** The page keeps no more: what it kept waits for the file's next opening. */
  stop: () => void;
};

/** `before`: what it keeps was typed before what another here keeps at that moment. */
export function typedAhead(user: string, fileId: string, stage: HTMLElement, before = false): TypedAhead {
  const { page, letGo } = onePage();
  let stopped = false;
  // What is kept now, and whether it is still being written: what comes meanwhile is written together, once that is.
  let now: Typed[] = [], writing = false, again = false;
  // The pages gone before whose own is being taken into it.
  let taking: string[] = [];
  const ahead = (): Ahead | undefined => (now.length ? { fileId, kept: now, at: Date.now() - (before ? 1 : 0) } : undefined);
  const write = (kept: Typed[] | null) => {
    now = kept ?? [];
    if (writing) return void (again = true);
    writing = true;
    void (async () => {
      do {
        again = false;
        await changeWrittenEntries<Ahead>(NAME, user, [page], (all) => {
          // As it is by then: what was put down meanwhile for it (`becomes`) is taken in before this.
          const is = ahead();
          if (is) all[page] = is;
          else delete all[page];
        });
      } while (again);
      writing = false;
      if (stopped) window.removeEventListener("pagehide", goes, true);
    })();
  };
  // The page going, what is still being written ends with it: the last letters typed were on no disk.
  const goes = () => {
    if (!writing && !taking.length) return;
    writeAtOnce(user, [...taking.map((other) => ({ name: NAME, entry: other, value: undefined })), { name: NAME, entry: page, value: ahead() }]);
  };
  readyAtOnce();
  window.addEventListener("pagehide", goes, true);
  // What was typed in it open goes in by its own places (typedAfter.ts).
  const left = async () => (await leftOf(user, fileId, page)).filter(([, { after }]) => !after);
  return {
    keep: (kept) => {
      if (!stopped) write(keptOf(kept, stage));
    },
    drawnFor: async (drawn) => {
      if (!(await left()).some(([, ahead]) => ahead.kept.some(inRead))) return;
      let there = false;
      void drawn.then(() => undefined, () => undefined).then(() => (there = true));
      await seenWithin(drawnMs, () => there, () => new Promise((done) => window.setTimeout(done, 50)));
    },
    earlier: async (put) => {
      const gone = await left();
      if (!gone.length || stopped) return;
      now = keptOf(put(gone.flatMap(([, ahead]) => keptNow(ahead.kept, stage))), stage);
      taking = gone.map(([other]) => other);
      await changeWrittenEntries<Ahead>(NAME, user, [...taking, page], (all) => {
        for (const other of taking) delete all[other];
        const is = ahead();
        if (is) all[page] = is;
      });
      taking = [];
    },
    becomes: (kept) => {
      const without = ahead();
      now = keptOf(kept, stage);
      // One being written may be of before.
      again = writing;
      return { name: NAME, entry: page, value: ahead(), without };
    },
    done: () => {
      stopped = true;
      write(null);
      letGo();
    },
    stop: () => {
      stopped = true;
      if (!writing) window.removeEventListener("pagehide", goes, true);
      letGo();
    },
  };
}
