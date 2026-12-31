// The engine's own last copy in a workbook, for a paste of it done again as the file is next opened (bookSteps.ts): the
// computer's clipboard has the cells as they show, and what the engine pastes, with its formulas and its looks, is in this
// opening alone. Copied again from where it was copied, it is the same copy, as long as nothing was done to the workbook
// since but pasting it elsewhere.
import { isCopy, takesCopied } from "./bookSteps";
import type { Call } from "./engineCalls";
import { areaOf, markIn, printOf } from "./menus/carriedCells";

type Copied = { html?: string; text?: string };
type Copy = { call: Call; sheet: string; cells: string; marks: string[]; words: string[]; cut: boolean; /** How much had been done to the workbook by then. */ changes: number };
type Taking = Copied & { at?: string };

export type OwnCopy = {
  /** Cells are being copied or cut, `changes` to come: answers what is to be told the engine's answer. */
  takes: (call: Call, changes: Promise<number>) => (answer: Promise<unknown>) => void;
  /** It has another workbook's now. */
  gone: () => void;
  isOwn: (html: string, text: string) => boolean;
  /** The commands as they do the same in another opening, `changes` having been done; null where they can't. */
  again: (calls: Call[], changes: number) => Call[] | null;
  /** They were done, `changes` with them, on these cells. */
  pasted: (calls: Call[], changes: number, on: { sheet: string; range: string } | null) => void;
};

/** Whether two places of a sheet have a cell in common, or it can't be told. */
function meets(one: string, other: string): boolean {
  const [a, b] = [areaOf(one), areaOf(other)];
  return !a || !b || (a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom);
}

export function ownCopy(): OwnCopy {
  let last: Copy | null = null;
  const isOwn = (html: string, text: string) => Boolean(last && (markIn(html) ? last.marks.includes(markIn(html)) : text && last.words.includes(printOf(text))));
  return {
    isOwn,
    gone: () => (last = null),
    takes: ([command, given], changes) => {
      // The page copies cells by the name of their sheet and their own: `'Sheet 1'!B2:C3`.
      const { range = "" } = given as { range?: string }, [, quoted, plain, cells = ""] = /^(?:'((?:[^']|'')*)'|([^'!]+))!(.+)$/u.exec(range) ?? [];
      const before = last?.cells === cells ? last : null;
      const mine: Copy | null = !cells ? null : {
        call: [command, { range }], sheet: quoted?.replaceAll("''", "'") ?? plain, cells, marks: before?.marks ?? [], words: before?.words ?? [],
        cut: command === "edit.cut", changes: -1,
      };
      last = mine;
      void changes.then((now) => void (mine && (mine.changes = now)), () => undefined);
      return (answer) => void answer.then((made) => {
        const { html, text } = (made ?? {}) as Copied;
        if (!mine) return;
        mine.marks = [...mine.marks, markIn(html)].filter(Boolean);
        mine.words = [...mine.words, ...(text ? [printOf(text)] : [])];
      }, () => void (last === mine && (last = null)));
    },
    again: (calls, changes) => {
      const made: Call[] = [];
      // One copied among them is there again as they are done.
      let among = false;
      for (const call of calls) {
        const [command, given] = call, { html = "", text = "", at } = (given ?? {}) as Taking;
        among ||= isCopy(command);
        // Words of another program are in the command itself.
        if (among || !takesCopied(command) || ((html || text) && !isOwn(html, text))) made.push(call);
        else if (last?.changes !== changes) return null;
        else made.push(last.call, command === "edit.paste" ? [command, at ? { at } : {}] : call, ["edit.clearClipboard", {}]);
      }
      return made;
    },
    pasted: (calls, changes, on) => {
      if (!last || !calls.includes(last.call)) return;
      // What was cut is no more there. What was pasted over what was copied isn't as it was, though the engine has it still.
      if (last.cut) last = null;
      else last.changes = !on || calls.some(([command]) => command === "home.insertCopiedCells") || (on.sheet === last.sheet && meets(on.range, last.cells)) ? -1 : changes;
    },
  };
}
