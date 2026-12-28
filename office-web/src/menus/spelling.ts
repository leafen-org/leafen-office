// A document's spelling and grammar as its card goes through them (SpellingCard.tsx): the engine finds what may be wrong
// from the caret on, round to it again, chooses each it finds and puts right the one chosen.
import type { Do } from "./types";

type Run = (command: string, params?: object) => Promise<unknown>;
type Pos = { story: unknown; path: number[]; off: number };
/** What may be wrong: where, the words as they are and what they may be instead, the likeliest first. */
export type Issue = { start: Pos; end: Pos; kind: "spelling" | "grammar"; text: string; suggestions: string[] };
/** One passed by: which of the same words in its paragraph, as what is typed before it moves it. */
type Ignored = { block: string; words: string; nth: number };

const block = ({ story, path }: Pos) => JSON.stringify([story, path]);
const words = ({ kind, text }: Issue) => `${kind} ${text}`;
const samePlace = (one: Pos, other: Pos) => one.off === other.off && block(one) === block(other);
const same = (one: Issue, other: Issue) => samePlace(one.start, other.start) && words(one) === words(other);

/**
 * Goes through a document. Each answers the one it has chosen, or null where there is none left. What is done to one is
 * done to it alone: one written over since it was shown, or gone, is passed by.
 */
export function speller(run: Run) {
  let ignored: Ignored[] = [];
  const like = (issue: Issue) => ignored.filter((one) => one.block === block(issue.start) && one.words === words(issue));
  const nthOf = async ({ start, text }: Issue) => {
    const { paragraph } = (await run("document.paragraph", { path: start.path, story: start.story })) as { paragraph: { text: string } };
    // A place is so many bytes into its paragraph.
    return new TextDecoder().decode(new TextEncoder().encode(paragraph.text).slice(0, start.off)).split(text).length - 1;
  };
  const left = async (issue: Issue) => {
    const those = like(issue);
    if (!those.length) return true;
    const nth = await nthOf(issue);
    return !those.some((one) => one.nth === nth);
  };
  const find = async (params = {}) => {
    const found = (await run("review.spelling", params)) as Issue | { done: true };
    return "done" in found ? null : found;
  };
  const next = async (): Promise<Issue | null> => {
    let first: Issue | null = null;
    for (;;) {
      const found = await find();
      if (!found || (await left(found))) return found;
      // Round again, all of them ignored: none stays chosen, which the next letter typed would be written over.
      if (first && same(first, found)) return run("caret.set", { pos: found.end }).then(() => null);
      first ??= found;
    }
  };
  /** Chooses one again, if it is still there as it was shown. */
  const still = async (issue: Issue) => {
    const found = await run("caret.set", { pos: issue.start }).then(() => find({ wrap: false })).catch(() => null);
    return Boolean(found && same(found, issue));
  };
  const doing = async (issue: Issue, act: () => Promise<unknown>) => {
    if (await still(issue)) await act();
    else await run("caret.set", { pos: issue.start }).catch(() => undefined);
    return next();
  };
  return {
    next,
    previous: async (issue: Issue | null) => {
      const all: Issue[] = [];
      for (const one of (await run("review.issues")) as Issue[]) if (await left(one)) all.push(one);
      const at = issue ? all.findIndex((one) => same(one, issue)) : -1;
      const before = all.slice(0, Math.max(0, at)).filter((one) => !samePlace(one.start, issue!.start)).at(-1) ?? all.at(-1) ?? null;
      if (before) await run("select.range", { anchor: before.start, focus: before.end });
      return before;
    },
    accept: (issue: Issue, text: string) => doing(issue, async () => {
      const after = like(issue);
      const nth = after.length ? await nthOf(issue) : 0;
      await run("review.applySuggestion", { text });
      // One fewer of the words before those after it.
      for (const one of after) if (one.nth > nth) one.nth -= 1;
    }),
    /** Undoes, and shows again what that has put back. */
    undo: async () => {
      await run("edit.undo");
      const { anchor, focus } = (await run("document.selection")) as { anchor: Pos; focus: Pos };
      // Which are which there is no longer known.
      ignored = ignored.filter((one) => one.block !== block(anchor));
      if (block(anchor) === block(focus)) await run("caret.set", { pos: anchor.off < focus.off ? anchor : focus });
      return next();
    },
    ignore: (issue: Issue) => doing(issue, async () => ignored.push({ block: block(issue.start), words: words(issue), nth: await nthOf(issue) })),
    ignoreAll: (issue: Issue) => doing(issue, () => run("review.ignoreAll")),
    learn: (issue: Issue) => doing(issue, () => run("review.addToDictionary")),
  };
}

/** Tools › Spelling and grammar check, the toolbar's button and their keys. */
export const checkSpelling: Do = ({ chips }) => chips?.window?.("spelling");
