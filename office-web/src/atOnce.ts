// What an engine has of its file at this very moment, as the page is left: the browser runs nothing of the page's while it
// asks whether to leave, nor after, and what was typed in the moment before is with the engine alone, which hands a save
// over only as it draws. It is had draw at once (the package's late-keys.js), and what it hands over is made what goes to
// the drive as every save is (keep-parts.js) with no more waiting: a part it wrote as it did in the save before is what
// that became. What it wrote anew is as it wrote it. Nothing here waits for a timer, a picture or the disk: only for what
// the page itself has promised, which the browser still runs once the page has heard that it is left.
import { answeredAtOnce, watchLooks } from "./answeredAtOnce";
import type { Kind, Saved } from "./engine";

type Draws = { drawAtOnce?: () => void };
/** A part of a ZIP as its directory tells it: where its record is, and what says that two are the same. */
type Part = { name: string; method: number; sum: number; packed: number; size: number; at: number };

/** Files larger than this aren't held twice for it. */
const most = 16 << 20;
/** What says when the file was last saved, and by whom, changes with every save: what else is in it is kept so. */
const properties = "docProps/core.xml";
/** Which comments a document's file has goes by what its words have them on (the package's loose-comments.js): these are as they became only while those are as they were. */
const comments = /^word\/comments\w*\.xml$/u, commented = /^word\/(?:document|footnotes|endnotes|header\d*|footer\d*)\.xml$/u;

function partsOf(bytes: Uint8Array): Map<string, Part> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), letters = new TextDecoder();
  let end = bytes.length - 22;
  for (const least = Math.max(0, end - 0xffff); end >= least && view.getUint32(end, true) !== 0x06054b50; ) end--;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) return null;
  const parts = new Map<string, Part>();
  for (let at = view.getUint32(end + 16, true), left = view.getUint16(end + 10, true); left > 0; left--) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) return null;
    const length = view.getUint16(at + 28, true), record = view.getUint32(at + 42, true);
    if (record + 30 > bytes.length) return null;
    const name = letters.decode(bytes.subarray(at + 46, at + 46 + length));
    parts.set(name, {
      name, method: view.getUint16(at + 10, true), sum: view.getUint32(at + 16, true), packed: view.getUint32(at + 20, true), size: view.getUint32(at + 24, true),
      at: record + 30 + view.getUint16(record + 26, true) + view.getUint16(record + 28, true),
    });
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return parts;
}

const fields = (length: number, values: [at: number, value: number, bytes: 2 | 4][]) => {
  const view = new DataView(new ArrayBuffer(length));
  for (const [at, value, bytes] of values) bytes === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true);
  return new Uint8Array(view.buffer);
};

/** `now`, each part the engine wrote as it did in `before` as it is in `kept`, what that save became; null where one can't be read. */
export function keptAs(now: Uint8Array, before: Uint8Array, kept: Uint8Array): Uint8Array | null {
  const [is, was, became] = [partsOf(now), partsOf(before), partsOf(kept)];
  if (!is || !was || !became) return null;
  const same = (one?: Part, other?: Part) => Boolean(one && other && one.sum === other.sum && one.size === other.size);
  const words = [...is.values()].every((part) => !commented.test(part.name) || same(part, was.get(part.name)));
  const chosen: [Uint8Array, Part][] = [...is.values()].map((part) => {
    const then = became.get(part.name), stays = same(part, was.get(part.name)) && (words || !comments.test(part.name));
    return then && (part.name === properties || stays) ? [kept, then] : [now, part];
  });
  // What the engine never writes, put back as it was.
  for (const part of became.values()) if (!is.has(part.name) && !was.has(part.name)) chosen.push([kept, part]);
  const pieces: Uint8Array[] = [], directory: Uint8Array[] = [];
  let at = 0;
  for (const [from, { name, method, sum, packed, size, at: held }] of chosen) {
    const title = new TextEncoder().encode(name);
    const record = fields(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, method, 2], [14, sum, 4], [18, packed, 4], [22, size, 4], [26, title.length, 2]]);
    pieces.push(record, title, from.subarray(held, held + packed));
    directory.push(fields(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, method, 2], [16, sum, 4], [20, packed, 4], [24, size, 4], [28, title.length, 2], [42, at, 4]]), title);
    at += record.length + title.length + packed;
  }
  const listed = directory.reduce((all, { length }) => all + length, 0);
  const ends = fields(22, [[0, 0x06054b50, 4], [8, chosen.length, 2], [10, chosen.length, 2], [12, listed, 4], [16, at, 4]]);
  const made = new Uint8Array(at + listed + ends.length);
  let put = 0;
  for (const piece of [...pieces, ...directory, ends]) (made.set(piece, put), (put += piece.length));
  return made;
}

export type AtOnce = {
  /** Whether what the engine hands over was asked for so. */
  takes: (saved: Saved) => boolean;
  /** Whether the engine's file has changed since its last save, each time it says so; answers the same. */
  dirty: (now: boolean) => boolean;
  /** A save the engine handed over of itself: till it is kept (`became`), a workbook's page may be left with it on no disk. */
  came: (saved: Saved) => void;
  /** A save the engine handed over, and what it became as it was kept: the next is made as it was. */
  became: (handed: Uint8Array, kept: Uint8Array) => void;
  /**
   * The same of the file as it was `opened`, what a save of that is asked of `keep`: an engine writes its own parts, which
   * the file's own don't fit among. A slow computer takes seconds over it, and till then what the engine writes as it did
   * is as the file has it, but in a workbook, whose cells tell their words and looks by their places in other parts.
   * Nothing where something was saved meanwhile.
   */
  began: (handed: Uint8Array, opened: Uint8Array, keep: (asOpened: Uint8Array) => Promise<{ bytes: Uint8Array; judged: boolean }>) => void;
  /**
   * Gives `give` the file as it is, as it goes to the drive, before the browser goes on, and whether the engine says it
   * hasn't changed since its last save, which it is then; null where nothing was saved since it was opened either, or
   * the engine couldn't be had draw it in time. Not asked, unless it is known to have changed (`sure`), where the engine
   * says it hasn't. A workbook is given once the engine has taken what was typed and told of the cell being typed in,
   * which stays as it is and is kept apart (enteredCells.ts); with `ends`, whatever is open to be typed in goes in it
   * first, a text box too, and is open no more. `late` is told where a slow computer is long over it, after each drawing
   * from then on, and before the workbook is handed over whole.
   */
  now: (sure: boolean, give: (bytes: Uint8Array | null, clean: boolean) => void, how?: { ends?: boolean; late?: () => void }) => void;
};

/** The most drawings a spreadsheet takes what was typed, and an Enter after it, over, and tells of the cell. */
const cellBy = 12;
/**
 * How long that takes at most, but on a slow computer (ms). Firefox lets a page go that hasn't said within a second
 * whether it may be left, asking no one, and cuts off what it was at: what the engine had told was on no disk then.
 */
const drawsWithin = 300;
/** Lets what is promised by now, and by that, be done. */
const promised = async (turns: number) => {
  for (let turn = 0; turn < turns; turn++) await null;
};

export function handsAtOnce(base: string, kind: Kind, engine: () => { execute: (command: string, params?: object) => Promise<unknown> }): AtOnce {
  let draw: (() => void) | undefined;
  watchLooks();
  void (import(/* @vite-ignore */ `${base}late-keys.js`) as Promise<Draws>).then(({ drawAtOnce }) => (draw = drawAtOnce), () => undefined);
  let take: ((saved: Saved) => void) | null = null;
  let last: { handed: Uint8Array; kept: Uint8Array } | null = null;
  // Whether the engine says its file has changed since it handed it over; whether it did since the file was opened, and
  // the last that isn't kept yet, a workbook's: the others are had save anew as their page is left.
  let changedNow = false, since = false, coming: Uint8Array | null = null;
  // A ZIP's end has the sum of all in it.
  const isOne = (one: Uint8Array, other: Uint8Array) => one.length === other.length && one.subarray(-1_024).every((byte, at) => byte === other[Math.max(0, one.length - 1_024) + at]);
  /** The workbook as the engine last handed it over, where it hasn't changed since; null where nothing was saved since it was opened. */
  const asHanded = () => (changedNow || !last ? null : coming ? keptAs(coming, last.handed, last.kept) : since ? last.kept : null);
  return {
    takes: (saved) => (take && !saved.export && saved.bytes ? (take(saved), true) : false),
    dirty: (now) => (changedNow = now),
    came: ({ bytes, export: made }) => void (kind === "xlsx" && bytes && !made && bytes.byteLength <= most && (coming = new Uint8Array(bytes))),
    became: (handed, kept) => {
      last = handed.length > most ? null : { handed, kept };
      since = true;
      if (coming && isOne(coming, handed)) coming = null;
    },
    began: (handed, opened, keep) => {
      if (since || handed.length > most) return;
      if (kind !== "xlsx") last = { handed, kept: opened };
      void keep(handed).then((kept) => void (!since && kept.judged && (last = { handed, kept: kept.bytes })), () => undefined);
    },
    now: (sure, give, { ends = false, late } = {}) => {
      // To end what is open there is no more to take: it was asked about as the page was asked to go.
      if (kind === "xlsx" && !ends) {
        const slowBy = performance.now() + drawsWithin;
        return void answeredAtOnce(draw, async (draws) => {
          // What is asked of it with this is answered by the first of them.
          await promised(2);
          for (let drawings = 0; drawings < cellBy; drawings++) {
            draws();
            await promised(16);
            if (performance.now() > slowBy) late?.();
          }
        }).then(() => {
          if (!changedNow || !draw || !last) return give(asHanded(), !changedNow);
          // A large workbook takes a second or more to be handed over, and Firefox and Safari let the page go before that.
          late?.();
          return ask(true, give);
        });
      }
      if (!draw || !last) return;
      // What came since it last drew first: the last letter.
      draw();
      void ask(sure, give, ends);
    },
  };
  async function ask(sure: boolean, give: (bytes: Uint8Array | null, clean: boolean) => void, ends = false): Promise<void> {
    const before = last;
    if (!draw || !before) return;
    let handed: Uint8Array | null = null, changed = Promise.resolve(true);
    const mine = (take = ({ bytes }: Saved) => ((take = null), void (handed = new Uint8Array(bytes!))));
    await answeredAtOnce(draw, async (draws) => {
      // Asked before the save, which has it say that nothing changed since.
      if (!sure) changed = engine().execute("file.info").then((file) => Boolean((file as { dirty?: boolean } | null)?.dirty), () => false);
      // A presentation's notes still being written go in first (the package's notes-kept.js), which it takes some drawings
      // over; a cell being typed in stays as it is, unless it is to end.
      const how = { pptx: [{ leaves: true }], xlsx: ends ? [] : [{ draft: "keep" }], docx: [] }[kind];
      void engine().execute("file.save", ...how).catch(() => undefined);
      // The engine is told a few promises later, and hands it over as it next draws, or the time after.
      for (let turns = 0; turns < (kind === "pptx" ? 40 : 4) && take === mine; turns++) {
        await promised(8);
        if (take === mine) draws();
      }
    });
    // Come only later, the page having stayed, it is no one's: that is asked for anew.
    if (take === mine) take = () => void (take = null);
    if (await changed) give(handed && keptAs(handed, before.handed, before.kept), false);
  }
}
