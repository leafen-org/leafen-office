// A comment being written on words of a document: asked for by the menus, the toolbar and the keys alike, it is written
// in a card beside the page (EditorMargin.tsx), and nothing of it is in the document till it is sent — the word
// processor's own way puts a comment without words in first, which stayed in the file of who thought better of it.
import type { Chosen, Spot } from "./chosenCells";
import { samePlace, toThread, without } from "./documentMarks";
import type { EngineControl } from "./engine";
import { elsewhere, together, type Call, type Control } from "./engineCalls";
import { keysWait, pastMark } from "./held";
import { asOne } from "./pageEngine";

const wanted = new EventTarget();
/** Opens the card a comment on the words chosen is written in. */
export const writeComment = (): void => void wanted.dispatchEvent(new Event("write"));
/** Has `open` called as one is asked for; answers how to stop. */
export function commentsAsked(open: () => void): () => void {
  wanted.addEventListener("write", open);
  return () => wanted.removeEventListener("write", open);
}

type Read = { paragraph?: { text?: string } } | null;
/** The words a comment is on, as they were chosen: where, and what their first paragraph said then. */
export type On = { chosen: Chosen; text: string };

const first = ({ anchor, focus }: Chosen): Spot => {
  const [from, to] = [[...anchor.path, anchor.off], [...focus.path, focus.off]];
  const apart = from.findIndex((step, n) => step !== to[n]);
  return apart < 0 || from[apart] < (to[apart] ?? -1) ? anchor : focus;
};
const read = (control: Control, { path, story }: Pick<Spot, "path" | "story">): Promise<string | null> =>
  control.execute("document.paragraph", { path, story }).then((found) => (found as Read)?.paragraph?.text ?? null, () => null);

export async function chosenNow(control: Control): Promise<On & { at: Spot }> {
  const chosen = (await control.execute("document.selection")) as Chosen;
  const at = first(chosen);
  return { chosen: { anchor: chosen.anchor, focus: chosen.focus }, text: (await read(control, at)) ?? "", at };
}

/** How far from where it was a paragraph is looked for, written above since. */
const farthest = 40;
const encoder = new TextEncoder();
/** Where the words are now, the document written in since they were chosen: in their paragraph, wherever it went; as near as can be told where it was written in too. */
async function whereNow(control: Control, { chosen, text }: On): Promise<Chosen> {
  const { path, story } = first(chosen);
  if ((await read(control, { path, story })) === text) return chosen;
  const [ahead, last] = [path.slice(0, -1), path.at(-1)!];
  const steps = Array.from({ length: farthest }, (_, n) => [n + 1, -n - 1]).flat().filter((step) => last + step >= 0);
  const beside = await Promise.all(steps.map((step) => read(control, { path: [...ahead, last + step], story })));
  const moved = steps[beside.indexOf(text)];
  const along = (spot: Spot, by: number): Spot => ({ ...spot, path: spot.path.length === path.length ? [...spot.path.slice(0, -1), spot.path.at(-1)! + by] : spot.path });
  if (moved !== undefined) return { anchor: along(chosen.anchor, moved), focus: along(chosen.focus, moved) };
  // Written in itself: the same words of it, found by themselves.
  const [from, to] = [chosen.anchor.off, chosen.focus.off].sort((one, other) => one - other);
  const words = JSON.stringify(chosen.anchor.path) === JSON.stringify(chosen.focus.path) ? new TextDecoder().decode(encoder.encode(text).slice(from, to)) : "";
  for (const [step, now] of [[0, await read(control, { path, story })] as const, ...steps.map((step, n) => [step, beside[n]] as const)]) {
    const found = words ? now?.indexOf(words) ?? -1 : -1;
    if (found < 0) continue;
    const off = encoder.encode(now!.slice(0, found)).length;
    const spot = { story, path: [...ahead, last + step] };
    return { anchor: { ...spot, off }, focus: { ...spot, off: off + (to - from) } };
  }
  return chosen;
}

/**
 * What puts a comment in the document, with none of the engine's own list of them opened for it: it opens that where it
 * draws no cards of its own (pageRow.ts), and the page then stood under the sidebar. It is to draw them for that one
 * frame, of which nothing is seen.
 */
export const putsComment = (comment: object): Call[] => [
  ["review.trackingOptions", { balloons: "commentsAndFormatting", comments: true }], ["review.newComment", comment], ["review.trackingOptions", { balloons: "inline" }],
];

/**
 * Puts a comment on the words it was written on, by one undo, the caret past it for what is typed next, from now on. With
 * no words chosen it is on the word the caret is in, and the caret stays where it is in that.
 */
export async function sendComment(control: Control, on: On, text: string): Promise<void> {
  const one = asOne(control);
  let stood: Spot | undefined;
  const put = async () => {
    const chosen = await whereNow(control, on);
    if (samePlace(chosen.anchor, chosen.focus)) stood = chosen.focus;
    return together(one, [["select.range", chosen], ...putsComment({ text })]);
  };
  await pastMark(put(), (answers) => {
    const made = answers[2] as { id: number } | undefined;
    return made && { ...made, at: stood };
  });
}

/** What the word processor's undo list calls a comment put in. */
const putIn = "New Comment";
/**
 * Takes out a comment with no words, which the engine's own list of the comments puts in before any are written, once the
 * person has gone on from it: by its own undo where nothing was done since, and there is nothing of it left to undo.
 * Answers whether it is out: not while the keys are in the list.
 */
export const takeOutEmpty = (control: EngineControl, id: number): Promise<boolean> => keysWait((async () => {
  const [{ focused }] = await Promise.all([control.uiInspect() as Promise<{ focused?: boolean }>, control.execute("document.selection", {})]);
  if (focused === false) return false;
  // An engine answers before it takes the keys that came by then: asked again it has taken them, and what comes since waits.
  const [history, now] = (await Promise.all([control.execute("edit.undoHistory", {}), control.execute("document.selection", {})])) as [{ undo?: string[] } | null, Chosen];
  if (history?.undo?.[0] !== putIn) return toThread(control, ["review.deleteComment", { id }]).then(() => true);
  const chosen = { anchor: await without(control, id, now.anchor), focus: await without(control, id, now.focus) };
  // The engine leaves what was chosen where it was by its count before the marks came, and an undo has it so again.
  const [, before] = (await elsewhere(control, [["edit.undo"], ["document.selection"]])) as [unknown, Chosen];
  if (!samePlace(before.anchor, now.anchor) || !samePlace(before.focus, now.focus)) await elsewhere(control, [["select.range", chosen]]);
  return true;
})());
