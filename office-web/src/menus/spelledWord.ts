// What is done to a word of a document that may be spelled wrong, and to no other: a suggestion put in its place, the
// dictionary, the word passed by. The engine does each to the word its caret is in, and where that is spelled right or
// none is there it puts the suggestion in at the caret. A word's box, or the right button's menu, may still stand over
// one written over since by what the page heard no key or press of — letters given to the engine late, a command —: what
// it offered went into the line the caret had gone to. So the word is looked for where it was, as it was shown, and the
// engine asked, with the caret where it was as the word was found, whether it finds the same; else nothing is done, and
// the caret stays where it is.
// The card that goes through them all chooses each anew the same way (spelling.ts).
import { chooseAgain, type Chosen } from "../chosenCells";
import { together, type Call } from "../engineCalls";
import type { Issue } from "./spelling";

type Run = (command: string, params?: object) => Promise<unknown>;

const found = ({ start, end, kind, text }: Issue) => JSON.stringify([start, end, kind, text]);
/** A paragraph's words from one place to another, in the bytes the engine counts in. */
const between = (text: string, from: number, to: number) => new TextDecoder().decode(new TextEncoder().encode(text).slice(from, to));

/** The words there now where the one shown was; null where its paragraph is gone. */
const thereNow = async (run: Run, { start, end }: Issue): Promise<string | null> => {
  const told = (await run("document.paragraph", { path: start.path, story: start.story }).catch(() => null)) as { paragraph?: { text?: string } } | null;
  return told?.paragraph ? between(told.paragraph.text ?? "", start.off, end.off) : null;
};

export type SpelledWord = {
  /** Whether it stands where it was shown, as it was. */
  stands: () => Promise<boolean>;
  /** Whether it does, with the caret in it still. */
  isIn: () => Promise<boolean>;
  /** Does what the engine does to the word its caret is in, to this one alone. */
  to: (run: Run, command: string, params?: object) => Promise<unknown>;
};

/** What has the caret, or what was chosen, where it was. */
const back = (at: Chosen): Call[] => (JSON.stringify(at.anchor) === JSON.stringify(at.focus) ? [["caret.set", { pos: at.focus }]] : chooseAgain(at));

/** The word an engine found (`issue`) with the caret `at`, as it is asked of now, by `ask`. */
export async function spelledWord(ask: Run, issue: Issue, at: Chosen): Promise<SpelledWord> {
  const was = await thereNow(ask, issue), stands = async () => was !== null && (await thereNow(ask, issue)) === was;
  const spot = JSON.stringify([issue.start.story, issue.start.path]);
  return {
    stands,
    isIn: async () => {
      const [{ anchor, focus }, still] = await Promise.all([ask("document.selection") as Promise<Chosen>, stands()]);
      return still && [anchor, focus].every(({ story, path, off }) => JSON.stringify([story, path]) === spot && off >= issue.start.off && off <= issue.end.off);
    },
    to: async (run, command, params) => {
      // Asked together, as each asked after another is one more picture waited for.
      const [still, had] = await Promise.all([stands(), ask("document.selection") as Promise<Chosen>]);
      if (!still) return;
      const [, now] = (await Promise.all([together({ execute: ask }, back(at)), ask("review.suggestions").catch(() => null)])) as [unknown, Issue | null];
      if (now?.start && found(now) === found(issue)) return run(command, params);
      await together({ execute: ask }, back(had));
    },
  };
}
