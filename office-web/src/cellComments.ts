// What someone said on a cell stays theirs. The spreadsheet's engine has one comment to a cell, with its replies, and
// takes "new comment" and "clear notes" at their word: a comment put where one is wrote over what was said there, the
// new words under the name of whoever had said the old ones; one put on a note took the note's words; and notes cleared
// took the comments chosen with them. On the one way the page asks its engine anything (pageEngine.ts) what is said on
// a cell goes under what was said there, as a reply by who says it — a note first made the comment it is said under, in
// its writer's name, and a thread resolved opened again —, and clearing notes leaves every comment.
import { together, type Call, type Control } from "./engineCalls";
import type { Room } from "./engineRoom";
import { rangeOf, type Range } from "./menus/sheetCells";
import { letters } from "./menus/sheetPlaces";

type Comment = { author?: string; text?: string; replies?: [author: string, text: string][]; resolved?: boolean; threaded?: boolean };
type Cell = { cell: string; comment?: Comment | null };
type Book = { selection?: string; activeCell?: string; activeSheet?: number; sheets?: { merges?: string[] }[] };
export type Spoken = { who: string; text: string };

const has = ({ from, to }: Range, [column, row]: Range["from"]) => column >= from[0] && column <= to[0] && row >= from[1] && row <= to[1];
const named = ([column, row]: Range["from"]) => `${letters(column)}${row}`;

/** The cell a comment or a note is for, `at` or the one chosen, with what it has: of cells merged the first, wherever in them the person pressed. */
export async function cellFor(control: Control, at?: string): Promise<Cell> {
  const [book, cell] = (await together(control, [["document.inspect"], ["cell.get", at ? { cell: at } : {}]])) as [Book, Cell];
  const merged = book.sheets?.[book.activeSheet ?? 0]?.merges?.map(rangeOf).find((one) => has(one, rangeOf(cell.cell).from));
  const first = merged ? named(merged.from) : cell.cell;
  return first === cell.cell ? cell : ((await control.execute("cell.get", { cell: first })) as Cell);
}

/** What was said on a cell before, the first of it first: its note's words, or its comment's and their replies'. */
export function saidOn({ comment }: Cell): Spoken[] {
  const { author = "", text = "", replies = [] } = comment ?? {};
  return text.trim() || replies.length ? [{ who: author, text }, ...replies.map(([who, words]) => ({ who, text: words }))] : [];
}

/** The spreadsheet's engine, keeping what was said on its cells; `under` sends what must be done in one frame. */
export function keepingComments(control: Control, under: Room): Control {
  const say = async ({ cell: at, ...words }: { cell?: string }) => {
    const found = await cellFor(control, at);
    const { cell, comment } = found;
    if (!comment || !saidOn(found).length) return control.execute("review.newComment", { ...words, cell });
    const calls: Call[] = [["review.replyComment", { ...words, cell }]];
    if (comment.resolved) calls.unshift(["review.resolveComment", { cell, resolved: false }]);
    if (!comment.threaded) calls.unshift(["review.newComment", { cell, text: comment.text, author: comment.author ?? "" }]);
    return (await together(control, calls)).at(-1);
  };

  const clearNotes = async ({ range }: { range?: string }) => {
    const book = (await control.execute("document.inspect")) as Book;
    const chosen = range ?? book.selection ?? "A1";
    // With one cell chosen the engine looks through the whole sheet, but no further than the cells in use, and with more in
    // those alone; what the person has chosen is chosen again in the same frame.
    const look: Call = ["edit.goToSpecial", { kind: "comments" }];
    const [, inUse, , inChosen] = await under.whole([
      ["selection.set", { range: "XFD1048576" }], look, ["selection.set", { range: chosen }], look, ["selection.set", { range: book.selection, active: book.activeCell }],
    ]);
    const within = chosen.split(",").map(rangeOf);
    const found = [inUse, inChosen].flatMap(({ value }) => (value as { selection?: string } | undefined)?.selection?.split(",") ?? []).map(rangeOf).flatMap(({ from, to }) => {
      const each: string[] = [];
      for (let row = from[1]; row <= to[1]; row++) {
        for (let column = from[0]; column <= to[0]; column++) if (within.some((one) => has(one, [column, row]))) each.push(named([column, row]));
      }
      return each;
    });
    // One cell chosen where nothing is in use is found by neither: it is looked at itself.
    const cells = [...new Set([...within.filter(({ from, to }) => named(from) === named(to)).map(({ from }) => named(from)), ...found])];
    const read = (await together(control, cells.map((cell): Call => ["cell.get", { cell }]))) as Cell[];
    const notes = cells.filter((_, n) => read[n].comment && !read[n].comment!.threaded);
    return notes.length ? control.execute("edit.clearComments", { range: notes.join(",") }) : null;
  };

  return {
    execute: (command, parameters = {}) =>
      command === "review.newComment" ? say(parameters) : command === "edit.clearComments" ? clearNotes(parameters) : control.execute(command, parameters),
  };
}
