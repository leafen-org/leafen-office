// One save of an editor's, from the bytes its engine handed over to where they go: what the engine doesn't write back
// kept, and, where the save would still lose something, the person asked first — in a copy, over the file, or not at
// all. A person is asked once of each cell, and once of a save that couldn't be judged, however many saves come after.
// What is kept on this device meanwhile says what they are yet to be asked (`ToAsk`): it goes over the file from there
// only once nothing is (leftSaves.ts), and they are asked as the file opens again with it.
import type { Keeping } from "./EditorDialogs";
import type { Kept, LostCell } from "./engine";

/** What a save would lose of the file that its person is to be asked about first: those cells' formatting, or, not `judged`, any of what the engine doesn't write back. */
export type ToAsk = Pick<Kept, "lost" | "judged">;

/** Where a save goes, `Locale` what is said with it of the workbook's locale, worked out as it was handed over. */
type Ways<Locale> = {
  keep: (handed: Uint8Array) => Promise<Kept>;
  ask: (lost: LostCell[]) => Promise<Keeping>;
  /** On this device, before it goes to the drive or where that isn't reached, with what is to be asked of it. */
  here: (kept: Uint8Array, byItself: boolean, locale: Locale, asks: ToAsk | null) => Promise<boolean>;
  /** In a copy beside the file, the editor going on with it; false where it can't. */
  copy: (kept: Uint8Array, locale: Locale) => Promise<boolean>;
  /** Over the file, as its new version. */
  over: (kept: Uint8Array, byItself: boolean, locale: Locale) => Promise<void>;
  /** One that couldn't be saved: throws again what isn't for it to settle. */
  failed: (kept: Uint8Array, error: unknown) => Promise<void>;
  saved: () => void;
};

export type Asked<Locale> = {
  /** Saves an editor's bytes; it answers whether they are saved, or were settled another way. */
  goesOut: (bytes: Uint8Array, locale: Locale, byItself: boolean, here: boolean) => Promise<boolean>;
  /**
   * What is to be asked of the file as it is kept at once, its page being left: null where nothing is; undefined where it
   * wasn't looked at, and may lose something.
   */
  asks: (kept: Uint8Array) => ToAsk | null | undefined;
};

/**
 * `left`: what the content the editor opened, left on this device before it was asked about, is still to be asked;
 * `mayLose`: whether the file has anything a save may lose, taken for so till that is known.
 */
export function savesAsked<Locale>(ways: Ways<Locale>, { left, mayLose }: { left?: ToAsk; mayLose: false | Promise<boolean> }): Asked<Locale> {
  let loses = mayLose !== false;
  if (mayLose) void mayLose.then((now) => (loses = now));
  // The cells asked about whose save went through: asked about again only when another cell formatted in part is changed.
  const answered = new Set<string>();
  const named = ({ sheet, ref, was }: LostCell) => was ?? `${sheet}!${ref}`;
  // Whether the person was asked about a save that couldn't be judged, and it went through.
  let unjudged = false;
  // What the person said may be lost of the file edited here, in the drive by now or not.
  const agreed = new Set<string>();
  let agreedUnjudged = false, owed = left;
  const agree = (kept: Kept) => {
    owed = undefined;
    for (const cell of kept.lost) agreed.add(named(cell));
    agreedUnjudged ||= !kept.judged;
  };
  // What each save was found to lose, by the bytes it became.
  const looked = new WeakMap<Uint8Array, ToAsk>();
  const toAsk = (of: ToAsk): ToAsk | null => {
    const lost = [...(owed?.lost ?? []), ...of.lost.filter((cell) => !agreed.has(named(cell)))];
    const judged = owed?.judged !== false && (of.judged || agreedUnjudged);
    return lost.length || !judged ? { lost, judged } : null;
  };
  return {
    asks: (kept) => {
      const known = looked.get(kept);
      return known || !loses ? toAsk(known ?? { lost: [], judged: true }) : undefined;
    },
    goesOut: async (bytes, locale, byItself, here) => {
      const kept = await ways.keep(bytes);
      looked.set(kept.bytes, kept);
      if (here) return ways.here(kept.bytes, byItself, locale, toAsk(kept));
      let how: Keeping = "original";
      const fresh = [...(owed?.lost ?? []), ...kept.lost.filter((cell) => !answered.has(named(cell)))];
      if (fresh.length || owed?.judged === false || (!kept.judged && !unjudged)) {
        how = await ways.ask(fresh);
        if (how === "cancel") return false;
      }
      if (how !== "copy") agree(kept);
      try {
        if (how !== "copy") await ways.over(kept.bytes, byItself, locale);
        else if (!(await ways.copy(kept.bytes, locale))) return false;
      } catch (error: unknown) {
        await ways.failed(kept.bytes, error);
        return true;
      }
      ways.saved();
      agree(kept);
      for (const cell of kept.lost) answered.add(named(cell));
      if (!kept.judged) unjudged = true;
      return true;
    },
  };
}
