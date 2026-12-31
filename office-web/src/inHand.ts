// What was typed as a file opened, on its way into the file. The keys give the editor what they kept a piece at a time
// (shared-web keptKeys.js), and a piece given was kept on this device no more: a page left before the engine had it, which
// takes a slow computer seconds, left the words in neither, or without the place pressed for them, and they went in at the
// file's start as it was next opened. So a piece stays on this device as it was till what it became is there: words a
// document's or a presentation's engine was given are put down as all that is typed in one is (typedLooks.ts), and go from
// here in that same go; a workbook's once their cells are kept (enteredCells.ts); and with a file kept whole as its page is
// left, what it has goes too. Nothing goes in twice so, whenever the page goes.
import type { Kept, KeptAhead, Pressed, Taken } from "@leafen/shared-web/keptKeys";
import { seenWithin } from "@leafen/shared-web/seenWithin";
import type { EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { holdDraft } from "./drafts";
import type { TypedAhead } from "./typedAhead";
import { isUnsaved } from "./unsaved";

/** How long an engine may take to say that what it was given changed its file: one that refused it says nothing. */
const saysWithin = 10_000;
const pause = () => new Promise((done) => window.setTimeout(done, 50));

export type InHand = {
  /** Has the editor take what is kept (`take`), each piece known to be on its way as it is taken out; `went` is told as the next is, and once none is left. */
  through: (kept: Pressed[], take: (pieces: Pressed[]) => Promise<Taken>, went?: (all: boolean) => void) => Promise<Taken>;
  /** Whether any of what it took out is kept here still. */
  keeps: () => boolean;
  /** The engine was just given the piece taken out last. */
  gave: () => void;
  /** What the engine was given is told of elsewhere on this device, or the drive has it: what is to be put there with that. */
  told: () => EntryAtOnce[];
  /** The same as the file is kept whole with it, the page left. */
  beside: () => EntryAtOnce[];
};

/** Who hears what an engine is given: what is typed in its file is on this device by it. */
export type Hears = {
  takes: (hand: InHand) => void;
  /** Answers once it is known where the next piece goes, or that can't be told. */
  knows?: () => Promise<void>;
  /** Words are given by a command, which nothing else tells of. */
  puts?: (words: string) => void;
  /** A piece was put in, or `all`. */
  went: (all: boolean) => void;
};

const noPlace: Kept = { place: null };
export const isPlace = (one: Pressed | undefined): one is { place: object | null } => typeof one === "object" && "place" in one;
const isNone = (one: Pressed | undefined) => isPlace(one) && !one.place;

/** What the keys are kept by (`ahead`), and what is on its way from them; with none, kept nowhere, the browser asks before the page goes with any of it. */
export function inHand(ahead: TypedAhead | null): { ahead: KeptAhead; hand: InHand } {
  // Taken out, in their order: whether the engine was given it, and whether it is told of elsewhere.
  let pieces: { one: Kept; gave: boolean; gone: boolean }[] = [], rest: Kept[] = [];
  let ending = 0;
  const who = {};
  /** What is still to be kept. What goes on from words that aren't here any more has no place of its own: the person is asked for one. */
  const lasts = (given = false): Kept[] => {
    if (!pieces.length) return rest;
    const all: Kept[] = [];
    let place: Kept | null = null, parted = false;
    for (const { one, gone } of [...pieces.map((piece) => ({ one: piece.one, gone: piece.gone || (given && piece.gave) })), ...rest.map((one) => ({ one, gone: false }))]) {
      if (isPlace(one)) [place, parted] = [one, false];
      else if (gone) parted = true;
      else {
        if (parted) all.push(noPlace);
        else if (place) all.push(place);
        [place, parted] = [null, false];
        all.push(one);
      }
    }
    return place && !parted ? [...all, place] : all;
  };
  const waits = () => pieces.some(({ one, gone }) => !gone && !isPlace(one));
  const ends = () => {
    if (!ending) return;
    window.clearTimeout(ending);
    ending = 0;
    ahead?.done();
    ahead?.stop();
  };
  // Changed and not saved yet, it is in a save to come, which tells of it.
  const late = () => void (isUnsaved() ? (ending = window.setTimeout(late, saysWithin)) : ends());
  const given = () => pieces.some(({ gave, gone }) => gave && !gone);
  return {
    ahead: {
      keep: (kept) => {
        rest = kept;
        ahead?.keep(lasts());
      },
      ...(ahead && { drawnFor: ahead.drawnFor, earlier: (put) => ahead.earlier((before) => ((rest = put(before)), lasts())) }),
      done: () => {
        if (ahead && waits()) ending = window.setTimeout(late, saysWithin);
        else ahead?.done();
      },
      stop: () => {
        if (!ending) ahead?.stop();
      },
    },
    hand: {
      through: async (kept, take, went) => {
        if (!waits()) pieces = [];
        // Those that waited for a place have the one just pressed, which they are kept without.
        if (isNone(rest[0]) && !isPlace(kept[0])) pieces.push({ one: noPlace, gave: false, gone: false });
        const out = new Proxy(kept, {
          get: (all, at) => at === "shift" ? () => {
            went?.(false);
            const one = all.shift();
            if (one !== undefined && !(typeof one === "object" && "command" in one)) pieces.push({ one, gave: false, gone: false });
            if (!ahead && waits()) holdDraft(who, true);
            return one;
          } : at === "unshift" ? (...back: Pressed[]) => {
            pieces = pieces.filter(({ one }) => !back.includes(one));
            return all.unshift(...back);
          } : (Reflect.get(all, at) as unknown),
        });
        let left: Pressed[] = [];
        try {
          const taken = await take(out);
          left = taken.left;
          return taken;
        } finally {
          // What found no place is with the keys again; all else is in, as far as one that broke off took it.
          for (const one of [...left].reverse()) {
            const at = pieces.map((piece) => piece.one).lastIndexOf(one as Kept);
            if (at >= 0) pieces.splice(at, 1);
          }
          for (const piece of pieces) piece.gave = true;
          went?.(true);
          if (!ahead) void seenWithin(saysWithin, isUnsaved, pause).finally(() => holdDraft(who, false));
        }
      },
      keeps: waits,
      gave: () => {
        const last = pieces.at(-1);
        if (last && !isPlace(last.one)) last.gave = true;
      },
      told: () => {
        if (!given()) return [];
        for (const piece of pieces) piece.gone ||= piece.gave;
        const now = ahead?.becomes(lasts());
        if (!waits()) queueMicrotask(ends);
        return now ? [{ name: now.name, entry: now.entry, value: now.value }] : [];
      },
      beside: () => (ahead && given() ? [ahead.becomes(lasts(true))] : []),
    },
  };
}
