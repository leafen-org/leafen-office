// What someone else said in a file, kept in the engine's own lists and cards of its comments. They have a Delete at each
// for whoever edits the file, and the word processor's lets any be written anew, and no command of the page's stands
// between: so once the engine says that such a thing was done, the step is taken back and done again, in one frame where
// it can be, to see what became of which, and where another's went or was written anew, it stays taken back. A thread is of
// who began it. What goes with its words, its slide or its cells is no more than writing in the file, and goes; so does a
// workbook's note, which is of nobody's own.

import { threadsIn } from "./comment-writers.js";

/** The last cell of a sheet: with it alone chosen, the engine looks for comments in all the cells in use; and cells to look in besides. */
const lastCell = "XFD1048576", near = "A1:ZZ1000";
/** How many are asked of the engine in one frame, of the few it lets wait. */
const perFrame = 48;

const numberOf = (letters) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
const lettersOf = (column) => (column > 0 ? lettersOf(Math.floor((column - 1) / 26)) + String.fromCharCode(65 + ((column - 1) % 26)) : "");
/** Each cell of a range as the engine writes it: "B4,C5:C7". */
export function cellsIn(range = "") {
  return range.split(",").flatMap((area) => {
    const [, left, top, right = left, bottom = top] = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/u.exec(area) ?? [];
    if (!left) return [];
    const rows = Array.from({ length: Number(bottom) - Number(top) + 1 }, (_, n) => Number(top) + n);
    return rows.flatMap((row) => Array.from({ length: numberOf(right) - numberOf(left) + 1 }, (_, n) => `${lettersOf(numberOf(left) + n)}${row}`));
  });
}

/** The comments as an engine tells them, each by a key of its own: `under` is the one that began its thread, of an answer. */
const listed = {
  docx: (all) => new Map((all ?? []).map(({ id, parent, author, date, text }) => [String(id), { author, date, text, under: parent === null || parent === undefined ? null : String(parent) }])),
  pptx: (all) => new Map((all ?? []).flatMap((one) => {
    const key = ({ author, date, text }) => `${author}|${date}|${text}`;
    return [[key(one), { ...one, under: null }], ...one.replies.map((reply) => [`${key(one)}>${key(reply)}`, { ...reply, under: key(one) }])];
  })),
};
/** Of what was said `before` what went since, but with its thread, or says something else. */
const lost = (before, after) => [...before].flatMap(([key, comment]) => {
  const now = after.get(key);
  return (now ? now.text !== comment.text : !comment.under || after.has(comment.under)) ? [comment] : [];
});

/**
 * For each kind of file: what is `asked` as its engine shows something else, and what that tells (`state`) — the `last`
 * step done, what tells it from the one before (`at`), and what is `said`, where the step's name tells no more than that
 * something went —; the names of the `steps` that take a comment away or write it anew; and what was said before and
 * after the last one.
 */
function ways(control, ext) {
  const run = (command, given = {}) => control.execute(command, given);
  const inOne = (calls) => Promise.all(calls.map(([command, given]) => run(command, given).catch(() => null)));
  if (ext === "docx") {
    return {
      steps: /^(?:Delete(?: Comment| All Comments)?|Edit Comment)$/u,
      asked: () => inOne([["edit.undoHistory"], ["review.comments"]]),
      state: ([history, comments]) => history && comments && { last: history.undo?.[0], at: history.depth ?? history.undo?.length, said: comments.map(({ id, text }) => `${id}|${text}`) },
      async around() {
        const [, before, words, , after, wordsLeft] = await inOne([["edit.undo"], ["review.comments"], ["document.text"], ["edit.redo"], ["review.comments"], ["document.text"]]);
        const same = JSON.stringify(words) === JSON.stringify(wordsLeft);
        // Its words written over or taken out, a comment goes with them.
        return { before: listed.docx(before), after: listed.docx(same ? after : before) };
      },
    };
  }
  if (ext === "pptx") {
    return {
      steps: /^Delete (?:All )?Comments?$/u,
      asked: () => inOne([["document.inspect"], ["comment.list"]]),
      state: ([deck, comments]) => deck && comments && { last: deck.undo, at: deck.redo, said: [...listed.pptx(comments).keys()] },
      async around() {
        const [, before, , after] = await inOne([["edit.undo", { steps: 1 }], ["comment.list"], ["edit.redo", { steps: 1 }], ["comment.list"]]);
        return { before: listed.pptx(before), after: listed.pptx(after) };
      },
    };
  }
  /**
   * The comments of the sheet shown that begin a thread, by their cells, once `step` is done; null where not all are found:
   * the engine looks no further than the cells with something in them, or in as many as it lets be chosen.
   */
  const saidAfter = async (step, { selection, activeCell }) => {
    const find = [lastCell, near].flatMap((range) => [["selection.set", { range }], ["edit.goToSpecial", { kind: "comments" }]]);
    const [, book, , inUse, , close] = await inOne([[step], ["document.inspect"], ...find, ["selection.set", { range: selection, active: activeCell }]]);
    const cells = [...new Set([inUse, close].flatMap((found) => cellsIn(found?.selection)))];
    if (!book || cells.length !== (book.sheets?.[book.activeSheet]?.comments ?? 0)) return null;
    const read = [];
    for (let from = 0; from < cells.length; from += perFrame) read.push(...await inOne(cells.slice(from, from + perFrame).map((cell) => ["cell.get", { cell }])));
    return new Map(read.flatMap((one, n) => (one?.comment?.threaded ? [[cells[n], { author: one.comment.author ?? "", date: one.comment.dates?.[0] ?? "", text: one.comment.text ?? "" }]] : [])));
  };
  /** The same of the whole workbook, by the file made of it: a large one takes as long as a save does. */
  const saidInFile = async () => {
    const { base64 = "" } = (await run("file.saveBytes", { format: "xlsx" })) ?? {};
    return threadsIn(Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)));
  };
  return {
    steps: /^Delete Comment$/u,
    asked: () => inOne([["history.list"], ["document.inspect"]]),
    state: ([history, book]) => history && book && { last: history.undo[0], at: [history.undo.length, history.redo.length, book.sheets?.map(({ comments }) => comments)] },
    async around() {
      const book = await run("document.inspect");
      const before = await saidAfter("edit.undo", book), after = await saidAfter("edit.redo", book);
      if (before && after) return { before, after };
      // Not all of them were found: both are told by the file then.
      const left = await saidInFile();
      await run("edit.undo");
      const had = await saidInFile();
      await run("edit.redo");
      return { before: had, after: left };
    },
  };
}

/**
 * Keeps them from here on, in a file of the kind `ext`. `whose` answers whose a comment is by its author, the time it was
 * written and its words (comment-writers.js); `kept` is told, by its author's name, that one was put back.
 */
export function keepTheirs(control, ext, { whose, kept }) {
  const { steps, asked, state, around } = ways(control, ext);
  const look = async () => {
    const { before, after } = await around();
    const theirs = lost(before, after).find(({ author = "", date = "", text = "" }) => whose({ author, date, text }) === "theirs");
    if (!theirs) return;
    await control.execute("edit.undo", {});
    kept(theirs.author ?? "");
  };

  // How it was last, by what tells one such step from the one before it; and since when what is answered of it is not of a
  // step taken back and done again here.
  let was = { said: [] }, since = 0;
  return control.shows((_, __, at, answer) => void answer?.then((told) => {
    const now = at < since ? null : state(told);
    if (!now) return;
    const before = was, is = JSON.stringify(now);
    if (is === before.is) return;
    was = { ...now, is };
    if (!steps.test(now.last ?? "") || (now.said && before.said.every((one) => now.said.includes(one)))) return;
    since = Infinity;
    const looked = look().catch(() => undefined).finally(() => (since = performance.now()));
    // What is typed or pressed meanwhile comes after it.
    void (control.pastes?.wait(looked) ?? looked);
  }), asked);
}
