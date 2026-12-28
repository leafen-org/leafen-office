// What someone said on a cell stays theirs in the spreadsheet's own windows too. Its New Comment and New Note open over a
// cell that has a comment with the comment's words in them, chosen, and what is written there took their place: under the
// name of whoever had said them, or, as a note, with all the replies. The engine tells nothing of it and no command stands
// between, so where such a window opens over a comment what the cell has is read, and once the window is gone and that is
// changed, the window's step is undone and its words are put under what was said as a reply, by who writes them. One's own
// comment may be written anew there, as a note may be in the note's window.
//
// The drive's office screens have a window of their own for a comment, which does as this does (office-web's
// cellComments.ts).
import { keysWait } from "./keys-held.js";
import { takenByEngine } from "./late-keys.js";

/** The windows that write on a cell, by the engine's names for them, and what its undo list calls what each did. */
const steps = { comment: "New Comment", note: "New Note" };
/** How long after a press or F2 a window of the engine's is looked for, on a quick computer and on a slow one; and how often whether it is gone. */
const opensIn = [80, 400];
const goneIn = 100;

/** `person` is the name the engine records what is written under. */
export function keepSaid(control, person) {
  let over = null, looking = false;

  const put = async ({ name, cell, had }) => {
    const { comment: now } = await control.execute("cell.get", { cell });
    if (now && now.text === had.text && now.threaded === had.threaded) return;
    if (now && now.threaded === had.threaded && (!had.threaded || had.author === person)) return;
    const { undo } = await control.execute("history.list", {});
    if (undo[0] !== steps[name]) return;
    // Sent together, they are done in one frame.
    await Promise.all([
      ["edit.undo", {}],
      ...(had.threaded ? [] : [["review.newComment", { cell, text: had.text, author: had.author ?? "" }]]),
      ...(had.resolved ? [["review.resolveComment", { cell, resolved: false }]] : []),
      ...(now?.text?.trim() ? [["review.replyComment", { cell, text: now.text }]] : []),
    ].map(([command, given]) => control.execute(command, given)));
  };

  const look = async () => {
    if (looking) return;
    looking = true;
    try {
      const { dialog } = await control.uiInspect();
      const name = steps[dialog?.name] ? dialog.name : null;
      if (name && !over) {
        const { cell, comment } = await control.execute("cell.get", {});
        over = { name, cell, had: comment };
      } else if (!name && over) {
        const left = over;
        over = null;
        // What is typed on at once comes after it.
        if (left.had?.text) await keysWait(put(left));
      }
    } finally {
      looking = false;
      if (over) setTimeout(() => void look().catch(() => undefined), goneIn);
    }
  };
  const soon = (event) => {
    if (!over && takenByEngine(event.target)) for (const wait of opensIn) setTimeout(() => void look().catch(() => undefined), wait);
  };
  window.addEventListener("pointerup", soon, true);
  window.addEventListener("keydown", (event) => event.key === "F2" && soon(event), true);
}
