// What others said, kept in the word processor's own list of all the comments (View › Comments › Show all comments). It
// lets whoever edits the document write any of them anew and take any away, and no command stands between: so as the
// comments are read while it is there (EditorMargin.tsx), what was done in it to another's is undone. A comment goes with
// the words it is on, too, which is no more than writing in the document: that stays, told apart by the words of the
// paragraph it was in, which the list leaves as they are.
import type { WhoseIs } from "./commentWriters";
import { documentMarks, type DocumentMarks, type Thread } from "./documentMarks";
import type { EngineControl } from "./engine";
import { elsewhere, together, type Call } from "./engineCalls";
import { keysWait } from "./held";

/** What the engine's undo list calls what its list of comments does. */
const steps = { rewritten: "Edit Comment", all: "Delete All Comments", gone: "Delete" };
/** The most steps taken back at once: presses that came before the comments were read again. */
const most = 10;

/** The comments as they were read, with the words of the paragraph each begins in, by its key: none where the list wasn't there yet, that is known. */
export type Seen = { marks: DocumentMarks; words: Map<string, string> | null };

async function wordsBeside(control: EngineControl, threads: Thread[]): Promise<Map<string, string>> {
  const read = (await together(control, threads.map(({ anchor: { path, story } }): Call => ["document.paragraph", { path, story }]))) as ({ paragraph?: { text?: string } } | null)[];
  return new Map(threads.map(({ key }, n) => [key, (read[n]?.paragraph?.text ?? "").replace(/\uFFFC/gu, "")]));
}
export const seenAs = async (control: EngineControl, marks: DocumentMarks): Promise<Seen> => ({ marks, words: await wordsBeside(control, marks.threads) });

type Said = { id: number; author: string; date: string; text: string };
const same = (one: Said, other: Said) => one.id === other.id && one.author === other.author && one.date === other.date;

/** What became of others' comments: whether one was written anew, and the threads that are gone or have one gone — but one with its thread is of who began that. */
function lost(was: DocumentMarks, now: DocumentMarks, whose: WhoseIs): { rewritten: boolean; gone: Thread[] } {
  let rewritten = false;
  const gone = new Set<Thread>();
  for (const thread of was.threads) {
    const compare = (one: Said, left?: Said) => {
      if (whose(one) !== "theirs") return;
      if (!left) gone.add(thread);
      else rewritten ||= left.text !== one.text;
    };
    const left = now.threads.find((one) => same(one, thread));
    compare(thread, left);
    if (left) for (const reply of thread.replies) compare(reply, left.replies.find((one) => same(one, reply)));
  }
  return { rewritten, gone: [...gone] };
}

/** Undoes what was done in the list to what others said; answers the comments as they are then, or null where nothing was. */
export async function keepsTheirs(control: EngineControl, was: Seen, now: DocumentMarks, whose: WhoseIs, bytes: () => Uint8Array | null): Promise<DocumentMarks | null> {
  const first = lost(was.marks, now, whose);
  if (!first.rewritten && !first.gone.length) return null;
  if (!was.words && !((await control.execute("view.state")) as { commentsPane?: boolean } | null)?.commentsPane) return null;
  return keysWait((async () => {
    let left: DocumentMarks | null = null;
    for (let count = 0; count < most; count += 1) {
      const { rewritten, gone } = left ? lost(was.marks, left, whose) : first;
      if (!rewritten && !gone.length) break;
      const { undo: [last] = [] } = ((await control.execute("edit.undoHistory", {})) ?? {}) as { undo?: string[] };
      const inList = (rewritten && last === steps.rewritten) || (gone.length > 0 && last === steps.all), either = gone.length > 0 && last === steps.gone;
      const there = either ? await wordsBeside(control, gone) : new Map<string, string>(), alike = (words: Map<string, string>) => [...there].every(([key, one]) => one === words.get(key));
      if (!inList && !(either && (!was.words || alike(was.words)))) break;
      await elsewhere(control, [["edit.undo"]]);
      // With the words of before not known, those that are back tell: what went with its words goes with them again.
      if (either && !was.words && !alike(await wordsBeside(control, gone))) {
        await elsewhere(control, [["edit.redo"]]);
        break;
      }
      left = await documentMarks(control, bytes());
    }
    return left;
  })());
}
