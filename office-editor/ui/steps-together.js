// Steps of the word processor's undo list that one press made: undone, they all go at once, and come back at once. What is
// taken out of a document around a comment's marks goes in stretches, a step each (comment-marks.js), and what is written
// over it comes after as a step of its own.
//
// Undone, the list is asked first whether what was done last is still that whole, by how long the list is and the names
// at its top; anything else is undone a step at a time, as ever.

/** How many names are kept of the list's top, and how many of these things are remembered. */
const named = 8, most = 100;

/** `ask` is the engine's own, to which what is done here is no news. */
export function stepsTogether(ask) {
  /** Each: how many steps, how long the list was with them, the names at its top then; whether the step after is of it too; and how many of them are undone now. */
  let things = [];
  const list = () => ask("edit.undoHistory", {}).catch(() => null);
  const same = (names, from, thing) => thing.top.every((name, n) => names[from + n] === name);
  /** How many steps to undo for a thing, if it is what was done last. */
  const toUndo = (thing, { depth, undo }) => {
    if (thing.undone) return 0;
    if (depth === thing.depth && same(undo, 0, thing)) return thing.count;
    return thing.goesOn && depth === thing.depth + 1 && same(undo, 1, thing) ? thing.count + 1 : 0;
  };
  return {
    /** Whether there is any such thing: until then the engine's own keys do. */
    holds: () => things.length > 0,
    /** The last `count` steps are one, by the list as it is after them; `goesOn`: with what is written in their place. */
    made: (count, after, goesOn) => {
      if (!after || count + Number(goesOn) < 2) return;
      const from = after.depth - count;
      things = [...things.filter(({ depth }) => depth <= from), { count, depth: after.depth, top: after.undo.slice(0, Math.max(named, count)), goesOn, undone: 0 }].slice(-most);
    },
    /** Undoes what was done last, or does it again. */
    step: async (way) => {
      // The engine answers before it takes the keys that came by then: asked again, it has taken them.
      await list();
      const now = await list();
      if (way === "undo") {
        const thing = now && things.findLast((one) => toUndo(one, now));
        if (!thing) return ask("edit.undo", {});
        thing.undone = toUndo(thing, now);
        return ask("edit.undoTo", { count: thing.undone });
      }
      const thing = now && things.findLast(({ undone, count, depth, top }) => undone && depth - count === now.depth && now.redo === top[count - 1]);
      const times = thing?.undone ?? 1;
      if (thing) thing.undone = 0;
      return (await Promise.all(Array.from({ length: times }, () => ask("edit.redo", {})))).at(-1);
    },
  };
}
