// One thing the page does in a presentation, one undo, as in the documents and the sheets (oneUndo.ts). The
// presentations' engine tells no more of its undo list than the name of what was done last, not how long it is: a
// thing's steps are counted by how the deck stands between its commands, all of them read in the one frame they are
// done in. Undone, the deck is looked at first: as it stood when the thing was done — the same step last, the same
// slides, the slide shown the same to the last of its shapes — it all goes at once, and comes back at once where the
// deck stands as it did once undone. Anything else is undone a step at a time, as is what is done in the theme builder:
// the engine tells of the slides then too, and not of the layout being edited.
import { oneStep, perFrame, together, type Call, type Control } from "./engineCalls";
import type { OneUndo } from "./oneUndo";

type Stand = { undo: string | null; slide: unknown; done: string; undone: string };
/** Steps done as one thing: how many, and how the deck stood with them and, undone once, without them. */
type Thing = { count: number; done: string; undone: string | null };

/** How many things are remembered. */
const most = 50;
const read: Call[] = [["document.inspect"], ["slide.inspect"]];

function standing(deck: unknown, shown: unknown): Stand | null {
  if (!deck || !shown) return null;
  const { undo = null, redo = null, slides, selection } = deck as { undo?: string | null; redo?: string | null; slides?: unknown; selection?: { target?: { kind?: string } } };
  if ((selection?.target?.kind ?? "slides") !== "slides") return null;
  const done = JSON.stringify([undo, slides, shown]);
  return { undo, slide: (shown as { id?: unknown }).id, done, undone: `${redo}\n${done}` };
}
/** Whether a command between the two made a step: the last step's name is another, or the same slide is not the same. */
const stepped = (was: Stand, is: Stand) => was.undo !== is.undo || (was.slide === is.slide && was.done !== is.done);

export function deckUndo(control: Control): OneUndo {
  let things: Thing[] = [];
  const told = new Set<Promise<unknown>>();
  const stands = () => together(control, read).then(([deck, shown]) => standing(deck, shown), () => null);

  const one = (): Control => {
    let moment: Promise<Stand | null>[] | null = null;
    let last: Thing | null = null;
    let line: Promise<unknown> = Promise.resolve();
    const add = (seen: (Stand | null)[]) => {
      if (seen.some((stand) => !stand)) return void (last = null);
      const all = seen as Stand[];
      const made = all.filter((stand, at) => at > 0 && stepped(all[at - 1], stand)).length;
      if (!made) return;
      if (last?.done === all[0].done) last.count += made;
      else things = [...things, (last = { count: made, done: "", undone: null })].slice(-most);
      last.done = all[all.length - 1].done;
    };
    return {
      execute: (command, parameters) => {
        if (moment) moment.push(stands());
        else {
          const mine = (moment = [stands()]);
          // Once all that is sent at this moment has been.
          const after = Promise.resolve().then(() => ((moment = null), stands()));
          line = line.then(async () => add([...(await Promise.all(mine)), await after]));
          const adding = line;
          told.add(adding);
          void adding.finally(() => told.delete(adding));
        }
        return control.execute(command, parameters ?? {});
      },
    };
  };

  const step = async (way: "undo" | "redo") => {
    await Promise.all(told);
    const now = things.some(({ count }) => count > 1) ? await stands() : null;
    const thing = now && things.filter((one) => one.count > 1 && (way === "undo" ? one.done === now.done : one.undone === now.undone)).at(-1);
    if (!thing) return oneStep(control, way);
    const count = Math.min(thing.count, perFrame - read.length);
    const answers = await together(control, [...Array.from({ length: count }, (): Call => [`edit.${way}`]), ...read]);
    if (way === "undo") thing.undone = standing(answers.at(-2), answers.at(-1))?.undone ?? null;
    return undefined;
  };
  let turn: Promise<unknown> = Promise.resolve();
  return {
    one,
    // One after another, however fast the keys come: each finds the deck as the one before it left it.
    step: (way) => {
      const mine = turn.then(() => step(way));
      turn = mine.catch(() => undefined);
      return mine;
    },
    holds: () => things.some(({ count }) => count > 1),
  };
}
