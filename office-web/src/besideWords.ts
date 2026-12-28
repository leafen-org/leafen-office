// What is put in a document beside the words chosen, not in their place: a footnote and an endnote, which are of the
// words before them, and a text box and a word art, which stand over the page. The engine puts each where a letter would
// go, in the place of what is chosen, and the words the person wanted to say more of were gone. So the caret goes after
// the last of them first, and they stay — not after the spaces a word was chosen with, nor in the paragraph after one
// chosen whole with its end. It is done on the one way the page asks its engine anything (pageEngine.ts), so that the
// menus, the keys and the menus' search have it alike. A picture, a symbol, a date, a table do take the words' place.
import { cellsBetween, several, type Chosen, type Spot } from "./chosenCells";
import type { Control } from "./engineCalls";
import { keysWait } from "./held";

const beside = new Set(["references.footnote", "references.endnote", "insert.textBox", "insert.wordArt"]);
type Read = { paragraph?: { text?: string } } | null;

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
/** Whether a place comes before another of the same story. */
function earlier(one: Spot, other: Spot): boolean {
  const at = one.path.findIndex((step, n) => step !== other.path[n]);
  return at < 0 ? one.path.length < other.path.length || one.off < other.off : one.path[at] < (other.path[at] ?? -1);
}

/** The end of the last words chosen; null where nothing is. */
async function lastWords(control: Control): Promise<Spot | null> {
  const chosen = (await control.execute("document.selection")) as Chosen | null;
  if (!chosen || same(chosen.anchor, chosen.focus)) return null;
  const { anchor, focus } = chosen;
  const [start, last] = earlier(anchor, focus) ? [anchor, focus] : [focus, anchor];
  // Cells are chosen whole, told by where the first and the last begin: the words are all of the last one's.
  const cells = cellsBetween(chosen), whole = cells !== null && several(cells);
  for (let end: Spot = whole ? { ...last, off: Infinity } : last; ; ) {
    const from = same(end.path, start.path) ? start.off : 0;
    const read = (await control.execute("document.paragraph", { path: end.path, story: end.story })) as Read;
    const words = new TextDecoder().decode(new TextEncoder().encode(read?.paragraph?.text ?? "").slice(from, end.off));
    const kept = new TextEncoder().encode(words.trimEnd()).length;
    if (kept || whole || same(end.path, start.path)) return { ...end, off: from + kept };
    end = { ...end, path: [...end.path.slice(0, -1), end.path[end.path.length - 1] - 1], off: Infinity };
  }
}

/** The engine with those put in after the words chosen, and what is typed at once after them. */
export const besideWords = (control: Control): Control => ({
  execute: (command, parameters) => (!beside.has(command) ? control.execute(command, parameters) : keysWait((async () => {
    // Where that can't be told, after all that is chosen.
    const at = await lastWords(control).catch(() => undefined);
    // Sent together: nothing comes between them.
    const [, answer] = await Promise.all([
      at === null ? null : at ? control.execute("caret.set", { pos: at }) : control.execute("select.collapse", { end: true }), control.execute(command, parameters),
    ]);
    return answer;
  })())),
});
