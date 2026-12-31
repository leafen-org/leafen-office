// What is done in a workbook since its undo list was last looked at: cells entered, other looks given them, steps done to
// it (bookSteps.ts), or something else, for who keeps the first three on this device (enteredCells.ts). What the page has
// the engine do is told of as it is sent (pageEngine.ts `sends`): the engine is asked what the workbook is right before the
// commands and right after them, all of it answered in one drawing, so what they did, and to what, is known whatever is
// pressed meanwhile. What the engine does by itself, by a key or a paste, is told by what its list has more of, and by the
// cells chosen, where nothing since may have chosen others.
import { chooses, doesAgain, isCopy, isPlace, isRead, keysBy, type Step } from "./bookSteps";
import { mayDo, stepsBack } from "./cellKeys";
import { lookMade, looksBy, type Look, type Shown, type Styled } from "./cellLooks";
import type { EngineControl } from "./engine";
import type { Call } from "./engineCalls";
import { bookBeside, carriedOf } from "./menus/carriedCells";
import { ownCopy } from "./ownCopy";

/**
 * What was done since `before`, newest first, of the engine's undo list as it is `now` (newest first, and as long as
 * it keeps, which drops the oldest); null where that can't be told — an undo, or more than it keeps.
 */
export function doneSince(before: string[], now: string[]): string[] | null {
  for (let fresh = 0; fresh <= now.length; fresh++) {
    const older = now.slice(fresh);
    const whole = older.length === before.length || (now.length === before.length && fresh < now.length);
    if (whole && older.every((label, at) => label === before[at])) return now.slice(0, fresh);
  }
  return null;
}

export type CellSteps = {
  /** Asks the engine what was done by now, and tells of it. */
  done: () => Promise<void>;
  /** A key or a press comes, before the engine has it, or a key is let go of. */
  turns: (event: Event) => void;
  /** Something is pasted, before the engine has it. */
  pastes: (event: ClipboardEvent) => void;
  /** What was done by now is none to be told of. */
  again: () => Promise<void>;
  /** Answers once what was done by now is told of. */
  told: () => Promise<void>;
};

/** Commands of the page's being sent, as who keeps what is done is told of them. */
export type Sent = {
  /** What was done before them, and couldn't be told of till the engine answered, is told of now. */
  before: () => Promise<void>;
  /**
   * All of them are sent: the step they are to be, by the cells chosen as the engine last said; null where that isn't known,
   * or they can't be done again. A slow computer is a while over its next drawing, and its page may be gone by then.
   */
  meant: (step: Step | null) => void;
  /** The step they were; null where they changed nothing, or (`changed`) what is told of otherwise. */
  made: (step: Step | null, changed: boolean) => void;
};
export type Tells = {
  /** Cells look other by now, those the keys are at among them. */
  looked: (look: Look, at: string | undefined, clean: boolean) => void;
  /** The engine did a step by itself. */
  stepped: (step: Step, clean: boolean) => void;
  /** Commands are sent, the first of them this moment, with the engine still to be asked what it is before them. */
  sends: () => Sent;
  /** Anything else was done: whether the engine says all is as it was last saved, and whether something was taken back, or more was done than its list keeps. */
  spoil: (clean: boolean, undone: boolean) => void;
};

/** How many pictures more an editor may take over a key for looks before its engine has it (the package's pane-keys.js). */
const takesMost = 5;
/** How long after a paste the engine may take to have done it (ms). */
const pastesWithin = 5_000;

type Book = Shown & { undo?: string[]; dirty?: boolean; activeCell?: string } | null;
type Place = Pick<Step, "sheet" | "range" | "active">;
const placeOf = (book: Book): Place | null => {
  const sheet = book?.sheets?.[book.activeSheet ?? 0]?.name;
  return sheet !== undefined && book?.selection ? { sheet, range: book.selection, active: book.activeCell } : null;
};

/** Follows it from now on, but what is only being tried. Entering cells is told of by who watches the keys. */
export async function cellSteps(control: EngineControl, trying: () => boolean, tells: Tells): Promise<CellSteps> {
  type Told = [Book, Styled];
  // Sent as they are asked, and told of in that order, one after another.
  const asks = () => Promise.all(["document.inspect", "cell.get"].map((asked) => control.request(asked, {}).catch(() => null))) as Promise<Told>;
  let line: Promise<unknown> = Promise.resolve();
  const inTurn = <Made>(work: () => Promise<Made>): Promise<Made> => {
    const mine = line.then(work);
    line = mine.catch(() => undefined);
    return mine;
  };
  const commands = (await control.request("engine.commands", {}).catch(() => null)) as { id?: string; label?: string }[] | { commands?: { id?: string; label?: string }[] } | null;
  const all = Array.isArray(commands) ? commands : commands?.commands ?? [], byLook = looksBy(all), byKey = keysBy(all);
  const labelOf = (id: string, unknown: string) => all.find((command) => command.id === id)?.label ?? unknown, entering = labelOf("cell.set", "Enter Cell"), pasting = labelOf("edit.paste", "Paste");
  // The undo list as last answered, the cell the keys were at, and the cells chosen; and how many times something was done.
  let past: string[] | null = null, before: Styled = null, chosen: Place | null = null, changes = 0;
  // What is done by a key is told by the cells chosen. Counted are the keys and presses that may choose others, and how
  // many there were as the engine was last asked: where there was another since, which cells it was done to isn't known.
  let moves = 0, askedAt = -1;
  // Whether something that may have given looks is still to be told of.
  let due = false;
  const copy = ownCopy();
  let pasted: { given: { text?: string; html?: string }; at: number } | null = null;
  const sees = (book: Book, cell: Styled, at: number) => void ([past, before, chosen, askedAt] = [book?.undo ?? null, cell, placeOf(book), at]);

  /** What the engine did by itself, by what its list says it did to the cells chosen before it and after. */
  const byItself = (did: string[], now: Place | null): Step | null => {
    if (!did.length || !chosen || !now) return null;
    if (did.length === 1 && did[0] === pasting) {
      const calls = pasted && Date.now() - pasted.at < pastesWithin ? copy.again([["edit.paste", pasted.given]], changes) : null;
      pasted = null;
      if (!calls || !doesAgain(calls)) return null;
      copy.pasted(calls, changes + 1, now);
      return { ...chosen, calls };
    }
    const done = did.map((label) => byKey.get(label)).reverse();
    return chosen.sheet === now.sheet && chosen.range === now.range && done.every((one) => one !== undefined) ? { ...now, calls: done.map((one): Call => [one!, {}]) } : null;
  };
  /** Whether the engine could be asked: too much asked of it at once, it can't. */
  const judge = ([book, cell]: Told, at: number): boolean => {
    if (!book?.undo) return false;
    const since = past && doneSince(past, book.undo), others = since?.filter((label) => label !== entering) ?? null, known = others !== null && at === askedAt;
    const look = known ? lookMade(others, byLook, book, cell, before) : null, step = known && !look ? byItself(others, placeOf(book)) : null;
    if (since?.length !== 0) changes += 1;
    sees(book, cell, at);
    if (others?.length === 0) return true;
    due = false;
    if (look) tells.looked(look, cell?.cell, book.dirty === false);
    else if (step) tells.stepped(step, book.dirty === false);
    else tells.spoil(book.dirty === false, !others);
    return true;
  };
  const [opened, first] = await asks();
  if (opened?.undo) sees(opened, first, 0);

  // The page's commands sent at this moment, and once they are told of.
  let sending: { calls: Call[]; over: Promise<void> } | null = null;
  const begins = () => {
    const calls: Call[] = [], sent = tells.sends(), at = moves, was = asks(), known = inTurn(async () => judge(await was, at));
    // Once all that is sent at this moment has been.
    const over = Promise.resolve().then(() => {
      sending = null;
      const is = asks(), moved = moves, meant = chosen && at === askedAt ? copy.again(calls, changes) : null;
      sent.meant(meant && doesAgain(meant) ? { ...chosen!, calls: meant } : null);
      return inTurn(async () => {
        const [told, now] = [await known.catch(() => false), await is], [book, cell] = now, from = chosen;
        await sent.before().catch(() => undefined);
        if (!told || !book?.undo) return (sent.made(null, true), void judge(now, moved));
        const did = past && doneSince(past, book.undo);
        if (did?.length === 0) return (sees(book, cell, moved), sent.made(null, false));
        // What was told which cells to do it to may have done it to others than those chosen.
        const toChosen = calls.every(([, given]) => !["range", "cell", "sheet", "rows", "cols"].some((one) => one in (given ?? {})));
        const look = did && toChosen ? lookMade(did, byLook, book, cell, before) : null, same = did && !look && from ? copy.again(calls, changes) : null;
        changes += 1;
        if (same) copy.pasted(same, changes, placeOf(book));
        sees(book, cell, moved);
        due = false;
        if (same && doesAgain(same)) return sent.made({ ...from!, calls: same }, true);
        sent.made(null, true);
        if (look) tells.looked(look, cell?.cell, book.dirty === false);
        else tells.spoil(book.dirty === false, !did);
      });
    });
    return { calls, over };
  };
  control.sends((command, parameters) => {
    if (trying()) return undefined;
    // Another workbook stands in front of the person's within this moment (menus/carriedCells.ts).
    if (bookBeside()) return void (command === "edit.copy" && copy.gone());
    const call: Call = [command, parameters];
    if (isCopy(command)) {
      if (sending) return (copy.gone(), void sending.calls.push(call));
      const at = moves, was = asks();
      return copy.takes(call, inTurn(async () => (judge(await was, at), changes)));
    }
    if (chooses(command)) moves += 1;
    if (isRead(command)) return void (isPlace(command) && sending?.calls.push(call));
    const { calls } = (sending ??= begins());
    calls.push(call);
    // One the engine wouldn't do is none of what was done.
    return (answer) => void answer.catch(() => calls.splice(calls.indexOf(call), 1));
  });

  const done = async () => {
    // What is tried is its window's steps, the person's none (the window covers the sheet): not judged, the cells entered
    // before it having been judged as it began.
    if (trying()) return;
    if (sending) return sending.over;
    const at = moves, now = asks();
    await inTurn(async () => judge(await now, at));
  };
  const drawn = () => new Promise((then) => requestAnimationFrame(() => window.setTimeout(then)));
  // One asking after another till it is told of, however many keys come: each is a part of a drawing.
  let asking: Promise<void> | null = null, more = 0;
  const soon = () => {
    [due, more] = [true, takesMost];
    asking ??= (async () => {
      for (; due && more > 0; more -= 1) (await drawn(), await done());
      due = false;
    })().finally(() => (asking = null));
  };
  return {
    done,
    turns: (event) => {
      const may = mayDo(event);
      if (!may) return;
      // Asked before the engine hears it: it answers as it was. A key given it by the page waited for what is done by now.
      if (may === "looks" || due || !event.isTrusted) void done();
      // Where others were chosen the cell is looked at a moment after the last key or press, by who watches them.
      if (may === "others") return void (moves += 1);
      // What is taken back or done once more is done where it was, whatever is chosen.
      if (stepsBack(event)) moves += 1;
      soon();
    },
    pastes: ({ clipboardData: data }) => {
      const [text = "", html = ""] = ["text/plain", "text/html"].map((kind) => data?.getData(kind));
      // Cells copied in another workbook here go in by the page's own way.
      const carried = !copy.isOwn(html, text) && carriedOf(html, text) !== null;
      pasted = (text || html) && !carried ? { given: { ...(text && { text }), ...(html && { html }) }, at: Date.now() } : null;
    },
    again: async () => {
      const at = moves, now = asks();
      await inTurn(async () => {
        const [book, cell] = await now;
        changes += 1;
        if (book?.undo) sees(book, cell, at);
      });
    },
    told: async () => {
      await asking;
      await done();
    },
  };
}
