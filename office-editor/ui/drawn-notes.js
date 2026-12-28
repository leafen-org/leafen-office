// A document's notes, headers and footers are drawn on its pages as they are printed, and in no other of the word
// processor's views. It puts the caret in them there all the same: in a footnote just put in, in a header begun. Neither
// the words nor the caret were seen then, and with no caret there is no box for the browser to write in: a Korean letter
// came to pieces, and what was typed was let go of. So the print layout is turned on where the caret is in words that
// aren't drawn, whatever took it there; and as it is turned off, the caret goes from them to the body first.

/** The views that draw the body's words, and the boxes over them, alone: each by its name, and what turns to it. */
const bodyAlone = { web: "view.webLayout", draft: "view.draft", outline: "view.outline" };
const turnsToBody = new Set(Object.values(bodyAlone));
/** What begins a note, a header or a footer, the caret in it. */
const begins = /^(?:references\.(?:footnote|endnote)|insert\.(?:edit|create)?(?:header|footer))$/iu;

const partOf = ({ focus }) => focus.story?.part;

/** Has the view draw the words the caret is in, where it doesn't; answers whether it had to be turned. */
export async function drawAroundCaret(control) {
  const chosen = await control.execute("document.selection", {});
  if (partOf(chosen) === undefined) return false;
  const [{ caret }, { mode }] = await Promise.all([control.execute("document.layout", {}), control.execute("view.state", {})]);
  if (caret || mode === "print") return false;
  await control.execute("view.printLayout", {});
  return true;
}

/** What takes the caret out of a note, a header or a footer: to where it was in the body, or for a note, as near it as its page has the body's words. */
async function wayOut(control) {
  const part = partOf(await control.execute("document.selection", {}));
  if (part === undefined) return [];
  const [{ caret, pages }, notes] = await Promise.all([control.execute("document.layout", {}), control.execute("references.notes", {})]);
  const note = notes.some(({ id }) => id === part);
  if (!note && !pages.some(({ header, footer }) => header === part || footer === part)) return [];
  return [["insert.closeHeader", {}], ...(note && caret ? [["caret.set", { page: caret.page, x: caret.x, y: caret.y }]] : [])];
}

/** Has the caret out of what the view `turned` to doesn't draw. */
async function outOfNotes(control, turned) {
  for (const [command, given] of await wayOut(control).catch(() => [])) void control.execute(command, given).catch(() => undefined);
  return turned();
}

/** Has what is `begun` drawn from the first on: the box it is written through is there all the while, and a letter begun in it whole. */
async function drawnAsBegun(control, begun) {
  const { mode } = await control.execute("view.state", {}).catch(() => ({})), before = bodyAlone[mode];
  if (before) void control.execute("view.printLayout", {}).catch(() => undefined);
  return begun().catch((refused) => {
    if (before) void control.execute(before, {}).catch(() => undefined);
    throw refused;
  });
}

/** How a command (`does`) that takes the caret into such words or their view away from them is done, all of it in one drawing; null for any other. */
export const withNotesDrawn = (control, command, does) => (turnsToBody.has(command) ? outOfNotes(control, does) : begins.test(command) ? drawnAsBegun(control, does) : null);
