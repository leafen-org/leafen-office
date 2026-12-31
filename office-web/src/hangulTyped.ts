// What is typed in the Hangul studio, on this device from the key it was typed by (typedAfter.ts): its frame tells the page
// of each (hangul-typed.js), what was typed since the file was last kept; and what a page of the file gone before had
// typed so is put in again by the studio's own hands, once it has the file.
import type { Studio } from "./hangul";
import { putAgain, typedAfter, type Run, type Step, type TypedAfter } from "./typedAfter";

/** How long the frame may take over one thing asked of it. */
const answersIn = 10_000;

export type HangulTyped = {
  /** Puts in what a page gone before typed and the file hasn't; whether anything went in. */
  again: () => Promise<boolean>;
  /** The file is kept, with what was put in again. */
  kept: () => void;
  /** What is put with the file as its page is left (typedAfter.ts), the file having so many of its changes: nothing where more was typed since. */
  beside: (count: number) => ReturnType<TypedAfter["beside"]>;
  /** The file is let go of, or what was typed is in a copy (`all`). */
  stop: (all?: boolean) => void;
};

export function hangulTyped(studio: Studio, user: string, file: () => string): HangulTyped {
  const after = typedAfter(user, file), asked = new Map<number, (answer: unknown) => void>();
  // `to`: the change of the file's that what was told of last goes up to.
  let asks = 0, to = 0;
  const heard = ({ source, data }: MessageEvent<{ leafenTyped?: { runs?: Run[]; to?: number; id?: number; answer?: unknown } } | null>) => {
    const told = source === studio.element.contentWindow ? data?.leafenTyped : null;
    if (Array.isArray(told?.runs)) (to = told.to ?? 0), after.now(told.runs);
    else if (told?.id) asked.get(told.id)?.(told.answer);
  };
  window.addEventListener("message", heard);
  const ask = (what: object) => new Promise<unknown>((resolve) => {
    const id = (asks += 1);
    const answer = (made: unknown) => (window.clearTimeout(timer), asked.delete(id), resolve(made));
    const timer = window.setTimeout(answer, answersIn, null);
    asked.set(id, answer);
    studio.element.contentWindow?.postMessage({ leafenTyped: { ...what, id } }, "*");
  });
  return {
    again: () => putAgain(user, file(),
      async (at: unknown, size: number) => ((read) => (typeof read === "string" ? read : null))(await ask({ reads: at, size })),
      async (at: unknown, size: number, step: Step) => (await ask({ puts: at, size, step })) === true),
    kept: after.kept,
    beside: (count) => (to > count ? [] : after.beside()),
    stop: (all) => {
      window.removeEventListener("message", heard);
      after.stop(all);
    },
  };
}
