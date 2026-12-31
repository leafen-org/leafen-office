// One thing the page does in a presentation, one undo, as in the documents and the sheets (oneUndo.ts). The
// presentations' engine tells no more of its undo list than the name of what was done last, not how long it is: a
// thing's steps are counted by how the deck stands between its commands, all of them read in the one frame they are
// done in. Undone, the deck is looked at first: as it stood when the thing was done — the same step last, the same
// slides, the slide shown the same to the last of its shapes — it all goes at once, and comes back at once where the
// deck stands as it did once undone. Anything else is undone a step at a time, as is what is done in the theme builder:
// the engine tells of the slides then too, and not of the layout being edited. Nor does it tell of a slide how its
// tables' cells are filled and lined: a command that does so is a step whatever it tells, and those tables are read too.
import { oneStep, together, type Call, type Control } from "./engineCalls";
import type { OneUndo } from "./oneUndo";

type Stand = { undo: string | null; slide: unknown; told: string; done: string; undone: string };
/** Steps done as one thing: how many, the tables whose cells they changed the look of, and how the deck stood with them and, undone once, without them. */
type Thing = { count: number; tables: number[]; told: string; done: string; undone: string | null };

/** How many things are remembered. */
const most = 50;
const read: Call[] = [["document.inspect"], ["slide.inspect"]];
const reading = (tables: number[]): Call[] => [...read, ...tables.map((id): Call => ["shape.inspect", { id }])];
/** The table a command changes the look of the cells of, by its own word for it; null for any other command. */
const lookOf = (command: string, parameters?: object) => (/^table\.(?:cellFill|borders)$/u.test(command) ? (parameters as { id?: number } | undefined)?.id ?? null : null);

function standing([deck, shown, ...tables]: unknown[]): Stand | null {
  if (!deck || !shown) return null;
  const { undo = null, redo = null, slides, selection } = deck as { undo?: string | null; redo?: string | null; slides?: unknown; selection?: { target?: { kind?: string } } };
  if ((selection?.target?.kind ?? "slides") !== "slides") return null;
  const told = JSON.stringify([undo, slides, shown]), done = tables.length ? `${told}\n${JSON.stringify(tables)}` : told;
  return { undo, slide: (shown as { id?: unknown }).id, told, done, undone: `${redo}\n${done}` };
}
/** Whether a command between the two made a step: the last step's name is another, or the same slide is not the same. */
const stepped = (was: Stand, is: Stand) => was.undo !== is.undo || (was.slide === is.slide && was.told !== is.told);

export function deckUndo(control: Control): OneUndo {
  let things: Thing[] = [];
  const told = new Set<Promise<unknown>>();
  // A table no longer there is as if it had been told of as nothing.
  const quiet: Control = { execute: (command, parameters) => (command === "shape.inspect" ? control.execute(command, parameters).catch(() => null) : control.execute(command, parameters)) };
  const stands = (tables: number[] = []) => together(quiet, reading(tables)).then(standing, () => null);

  const one = (): Control => {
    /** How the deck stood before each command of this moment, and whether the command changed the look of a table's cells. */
    type Told = { stand: Promise<Stand | null>; look: Promise<boolean> };
    let moment: { told: Told[]; tables: Set<number> } | null = null;
    let last: Thing | null = null;
    let line: Promise<unknown> = Promise.resolve();
    const add = (seen: (Stand | null)[], looks: boolean[], tables: number[]) => {
      if (seen.some((stand) => !stand)) return void (last = null);
      const all = seen as Stand[];
      const made = all.filter((stand, at) => at > 0 && (looks[at - 1] || stepped(all[at - 1], stand))).length;
      if (!made) return;
      if (last?.told === all[0].told) last.count += made;
      else things = [...things, (last = { count: made, tables: [], told: "", done: "", undone: null })].slice(-most);
      last.tables = [...new Set([...last.tables, ...tables])];
      ({ told: last.told, done: last.done } = all[all.length - 1]);
    };
    return {
      execute: (command, parameters) => {
        const before = stands();
        const answer = control.execute(command, parameters ?? {});
        const table = lookOf(command, parameters);
        const mine: Told = { stand: before, look: table === null ? Promise.resolve(false) : answer.then(() => true, () => false) };
        if (moment) moment.told.push(mine);
        else {
          const { told: sent, tables } = (moment = { told: [mine], tables: new Set<number>(last?.tables) });
          // Once all that is sent at this moment has been.
          const after = Promise.resolve().then(() => ((moment = null), stands([...tables])));
          line = line.then(async () => add([...(await Promise.all(sent.map(({ stand }) => stand))), await after], await Promise.all(sent.map(({ look }) => look)), [...tables]));
          const adding = line;
          told.add(adding);
          void adding.finally(() => told.delete(adding));
        }
        if (table !== null) moment.tables.add(table);
        return answer;
      },
    };
  };

  const step = async (way: "undo" | "redo") => {
    await Promise.all(told);
    let thing: Thing | undefined;
    if (things.some(({ count }) => count > 1)) {
      // The last thing it stands as it did after, be that one step: lines drawn round another table's cells are called the same.
      const seen = new Map<string, Promise<Stand | null>>();
      const now = (tables: number[]) => seen.get(`${tables}`) ?? seen.set(`${tables}`, stands(tables)).get(`${tables}`)!;
      const all = await Promise.all(things.map(async (one) => ({ one, now: await now(one.tables) })));
      thing = all.filter(({ one, now }) => now && (way === "undo" ? one.done === now.done : one.undone === now.undone)).at(-1)?.one;
    }
    if (!thing || thing.count < 2) return oneStep(control, way);
    const { count, tables } = thing;
    const answers = await together(quiet, [...Array.from({ length: count }, (): Call => [`edit.${way}`, { steps: 1 }]), ...reading(tables)]);
    if (way === "undo") thing.undone = standing(answers.slice(count))?.undone ?? null;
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
