// What an editor still has to put in the drive, the one way both editors
// (Word, Excel, PowerPoint and Hangul) keep count of it and save it: by itself,
// once the person pauses, and at once when they press Save. A change made while
// a save is on its way stays unsaved when that save is done, and a save that
// fails leaves its changes unsaved and is tried again. What is changed is kept
// on this device meanwhile, a moment after each pause and as its page may be
// left (leftSaves.ts, aboutToLeave.ts): the drive has it seconds later, and a
// page left before then took what was typed last with it. The drive keeps
// the automatic saves of a stretch of work as one version of the file, and each
// one pressed as its own (leafen-drive/drive/v3/editor.go saveFromEditor).

import type { Edited } from "./useHolding";
import { appClosesAfter, watchLeave } from "./aboutToLeave";
import { drawn, endLetterAtOnce, endWriting, writingInDocument } from "./composing";
import { asksFirst, asksUnless, isAtWork, onceAsked, pressedNow, pressedSince } from "./askedFirst";
import { drawing, gaveAt, giveHeld, held, settled } from "./held";
import type { Along } from "./enteredCells";
import { keeps, keptHere } from "./leftSaves";
import { tellUnsaved } from "./unsaved";
import { losesTab } from "@leafen/shared-web/tabRest";
import { signInEnded } from "@leafen/shared-web/commonSignIn";

/** "saving" from the first change on; "unsaved" only where the person kept the changes back. */
export type SaveState = "saved" | "saving" | "unsaved" | "failed";

export type Saves = {
  /** The file changed in the editor since the last save was handed over. */
  changed: () => void;
  /** The person is at it: a save by itself waits for a pause. */
  touched: () => void;
  /**
   * What kept a save by itself back is over — a cell being typed in was entered: one that is due is made now, in the
   * moment before the next key, not at that key, when the next cell has begun under the person's hands.
   */
  free: () => void;
  /**
   * Takes a save the editor hands over: `put` writes it to the drive, after
   * those before it, told whether the editor saves by itself, and answers
   * whether it did — false keeps the changes back, as the person chose,
   * until they press Save. Between two tries of one that failed it is told
   * to keep them on this device alone (`here`). `what` is what it saves,
   * where the editor has that as it hands the save over.
   */
  handed: (put: (byItself: boolean, here: boolean) => Promise<boolean>, what?: Uint8Array) => Promise<void>;
  /**
   * The page may be left next, the pointer or the keys gone out of it, or a key pressed that begins a shortcut of the
   * browser's: what is changed is kept on this device now. Its own reload waits for that.
   */
  leaves: (how: "out" | "key" | "reload") => void;
  /**
   * How many bytes a save is, and how long its making held the editor (ms), where it is made only as it is put: a large
   * one, or one that takes long, is kept on this device less often.
   */
  weighs: (bytes: number, took?: number) => void;
  /**
   * What the newest save handed over with what it saves has, where the drive hasn't said it has it — on its way, waiting
   * its turn, refused, kept back or on this device alone —; null for none.
   */
  unsaved: () => Uint8Array | null;
  now: () => SaveState;
  /** Has the editor hand over what is unsaved as it is now, and waits for that alone: the drive has it after. */
  takeNow: () => Promise<void>;
  /** The same with the letter still being put together ended and in it, as `finish` has it; answers what is unsaved then. */
  takeAll: () => Promise<Uint8Array | null>;
  /**
   * Saves what is unsaved and waits for it, a save the drive doesn't answer only a while (answerMost): whether the
   * drive has it all now. The person may be writing on meanwhile.
   */
  settle: () => Promise<boolean>;
  /**
   * Has it saved now by the editor itself, no one having asked, as the drive is reached again: what the person is writing
   * is left as it is, a cell of a spreadsheet open under their hands with it, which `settle` would enter. What was
   * handed over before that goes once more as it was, where the editor has nothing newer to hand over.
   */
  soon: () => void;
  /**
   * The same as they leave the file, or press what is made of it as it is: the letter still being put together is ended
   * first, and in it. Never where they write on, whose letter it would break in two.
   */
  finish: () => Promise<boolean>;
  /** Has what the drive hasn't put on this device, waited for a while at most: whether all of it is. */
  here: () => Promise<boolean>;
  /** Till what is on its way to the drive has its answer, whichever it is. */
  sent: () => Promise<void>;
  /** Has the editor asked by `changed`, as it is left, whether its file has changed since it was saved: it may not have told of it yet. */
  askedBy: (changed: () => Promise<boolean>) => void;
  /** Saves nothing by itself any more. */
  stop: () => void;
};

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** How long an editor asked to save may take to hand its save over. */
const handOver = 60_000;
/**
 * How long the person pauses before the editor saves by itself, and the
 * longest it waits for a pause; a file that takes long to save waits by how
 * long its last save took, so saving is never most of what the page does.
 */
const quietFor = 2_000;
const quietBySave = 2;
const mostFor = 20_000;
const mostBySave = 8;
/**
 * The longest a save is reckoned to take: a drive's answer and the bytes on a slow line. One the network or the drive
 * left waiting took longer by none of the file's doing: reckoned with that, what was changed meanwhile waited minutes
 * more, "saving" said all the while and nothing on its way.
 */
const answersIn = 5_000;
const slowLine = 32 << 10;
/**
 * What is changed is kept on this device after a pause this long, and this long after it was changed where there is none:
 * longer where the editor takes long to hand it over, which holds the page a moment, and that is never more than one in
 * so many. What the drive has as soon isn't kept apart, and no more than this many bytes a second are, a file's whole
 * content each time — but as its page may be left.
 */
const keepsAfter = 120;
const keepsBy = 2;
const keepsMost = 400;
const heldOneIn = 7;
/** The making of one that is made only as it is put isn't counted up to this (ms): it holds the editor no longer than a letter's drawing does. */
const unnoticed = 50;
const keptASecond = 2 << 20;
/** After a save that failed, the next by itself: longer each time, up to a minute. */
const retryFirst = 5_000;
const retryMost = 60_000;
/** How long the page's own going waits for what is changed to be kept on this device. */
const leavesMost = 2_000;
/** How soon after a key an editor has told of what it changed. */
const heardIn = 200;
/**
 * How long whoever waits on what is unsaved (settle) waits for the drive to answer a save on its way, the longer for a
 * file whose last save took long: one the network or the drive leaves unanswered would hold them for good — the page
 * as access to the file is lost, signing out, a version restored. Past it they are told the drive hasn't it yet; the
 * save goes on, and is tried again where it fails.
 */
const answerMost = 12_000;
const answerBySave = 4;

/**
 * `ask` asks the editor for its save, told whether it saves by itself, and answers false where the editor won't save
 * by itself now — a cell under the person's hands, which `may` hadn't heard of yet; `show` is told each state it comes
 * to; `may` says whether the editor may save by itself now — not while a cell is being typed in or a letter put
 * together, which saving would end; `along` is told as each save is handed over, and once the drive has it. A state
 * of "failed" comes with what the save failed by (saveFailure.ts). `unsent` where the file opened with what a page of it
 * left on this device (leftSaves.ts): it is said to be on its way from the first, as it goes once the editor has it.
 * `mayKeep` says whether what is changed may be kept on this device now, sooner than it goes: a save that ends nothing
 * under the person's hands; `keepAtOnce` keeps it with nothing waited for, as the page is left, where the editor can:
 * told whether something is known to have changed, or only the person was at it. `unwritten` says whether
 * something is written that what is saved hasn't — a letter being put together, a cell still open, what waits behind a
 * paste —: with all else in the drive it isn't said to be saved. `openHere` has what is still open to be typed in kept
 * on this device, with all else that was done: whether it is, or null where nothing is open.
 */
export function keepSaves(ask: (byItself: boolean) => Promise<unknown>, show: (state: SaveState, why?: unknown) => void, may: () => boolean = () => true, along?: Along,
  unsent = false, mayKeep: () => boolean = may, keepAtOnce?: (sure: boolean) => () => boolean, unwritten: () => boolean = () => false,
  openHere: () => Promise<boolean | null> = async () => null): Saves {
  const self = {};
  const shown = (state: SaveState) => {
    tellUnsaved(self, state !== "saved" && !stopped);
    show(state, state === "failed" ? why : undefined);
    if (held()) letterEnds();
  };
  let pending = false;
  let last: "done" | "kept back" | "failed" = "done";
  let failures = 0;
  let why: unknown;
  // When one that failed is tried again, and whether anything was changed since the last was handed over.
  let again = 0;
  let fresh = false;
  let running = 0;
  let taken = 0;
  let asking = false;
  // Asked for and not handed over in time: come late, it is still the editor's own.
  let owed = false;
  let newest: Uint8Array | null = null;
  // The last handed over, as it was, and whether it is to go once more where the editor has nothing newer to hand over.
  let given: Parameters<Saves["handed"]> | null = null;
  let goesAgain = false;
  let line = Promise.resolve();
  let timer = 0;
  let stopped = false;
  let asks: () => Promise<boolean> = async () => false;
  let lastTouch = 0;
  let firstChange = 0;
  let took = 0;
  // Changed since the last was handed over, to the drive or to be kept here: since when. The one asked for now is to be
  // kept alone, and was asked for then; how long that took last, or the making of one made only as it is put; how large it was and when it was.
  let unkept = 0;
  let alone = false;
  let askedAt = 0;
  let cost = 0, making = 0;
  let size = 0;
  let keptAt = 0;
  let keepTimer = 0;
  // What was changed by then is on this device, or in the drive.
  let safeTo = 0;
  // Those being put on this device alone.
  let keeping = 0;
  /** The saves on their way, each saying whether it is kept here by now: what is changed after them is kept after them. */
  const going: { kept: () => boolean }[] = [];
  const goingKept = () => going.every(({ kept }) => kept());
  const now = (): SaveState => {
    if (running) return "saving";
    if (last === "failed") return "failed";
    if (!pending) return unwritten() ? "saving" : "saved";
    return last === "kept back" ? "unsaved" : "saving";
  };
  const byItself = async () => {
    if (stopped || running || asking || !pending || last === "kept back") return;
    window.clearTimeout(timer);
    // Nothing but what is being typed is newer than what was handed over last.
    const nothingNewer = () => {
      if (!goesAgain || !given) return void (timer = window.setTimeout(byItself, 500));
      owed = true;
      void handed(...given);
      // What is being typed is still to come.
      changed();
    };
    if (!may()) return nothingNewer();
    const before = taken;
    asking = true;
    if ((await ask(true).catch(() => undefined)) === false) {
      asking = false;
      return nothingNewer();
    }
    // The engines hand a save over after their command has answered; one
    // busy with a window of its own hands none, and is asked again.
    for (let waited = 0; waited < handOver && taken === before && !stopped; waited += 100) await pause(100);
    if (taken !== before) return;
    asking = false;
    owed = true;
    plan();
  };
  const plan = () => {
    window.clearTimeout(timer);
    if (stopped || running || asking || !pending || last === "kept back") return;
    const paused = Math.min(lastTouch + Math.max(quietFor, took * quietBySave), firstChange + Math.max(mostFor, took * mostBySave));
    const at = last !== "failed" ? paused : fresh ? Math.min(again, paused) : again;
    timer = window.setTimeout(byItself, Math.max(0, at - Date.now()));
  };
  /**
   * Has what is changed kept on this device, once the person pauses, or at once as the page may be left; by a key that
   * begins many another shortcut, only where that holds the page no moment.
   */
  const keepSoon = (leaving?: "out" | "key") => {
    if (leaving === "key" && cost > keepsAfter) return;
    window.clearTimeout(keepTimer);
    if (stopped || !unkept || last === "kept back") return;
    const rest = Math.max(keepsAfter, cost * keepsBy);
    if (!leaving && rest >= quietFor) return;
    const at = Math.max(Math.min(lastTouch + rest, unkept + Math.max(keepsMost, rest)), keptAt + Math.max(cost * heldOneIn, (size / keptASecond) * 1_000));
    keepTimer = window.setTimeout(() => void keepNow(), leaving ? 0 : Math.max(0, at - Date.now()));
  };
  const keepNow = async () => {
    if (stopped || !unkept || last === "kept back") return;
    // After what is being handed over, and what is on its way: it has all that has.
    if (asking || !goingKept() || !mayKeep()) {
      window.clearTimeout(keepTimer);
      keepTimer = window.setTimeout(() => void keepNow(), 50);
      return;
    }
    const before = taken;
    asking = alone = true;
    askedAt = Date.now();
    const asked = await ask(true).catch(() => undefined);
    for (let waited = 0; asked !== false && waited < handOver && taken === before && !stopped; waited += 20) await pause(20);
    if (taken !== before) return;
    owed ||= asked !== false;
    asking = alone = false;
    plan();
  };
  /** One handed over to be kept here alone: the drive's is still to come, and waits till this is kept. */
  const keptAlone = (put: (byItself: boolean, here: boolean) => Promise<boolean>): Promise<void> => {
    asking = alone = false;
    taken++;
    unkept = 0;
    keptAt = Date.now();
    cost = Math.max(keptAt - askedAt, making);
    const mark = along?.handed() ?? 0;
    const before = keeps();
    const at = keptAt;
    keeping++;
    const kept = put(true, true).then(() => {
      if (keeps() > before) (along?.saved(mark), (safeTo = Math.max(safeTo, at)));
    }, () => undefined).finally(() => keeping--);
    line = Promise.all([line, kept]).then(() => undefined);
    plan();
    return kept;
  };
  const touched = () => {
    lastTouch = Date.now();
    keepSoon();
    if (pending && (last === "done" || fresh)) plan();
  };
  const free = () => {
    if (pending && last === "done") plan();
  };
  const changed = () => {
    lastTouch = Date.now();
    if (!fresh) firstChange = lastTouch;
    unkept ||= lastTouch;
    keepSoon();
    const heard = pending && (fresh || last !== "failed");
    fresh = true;
    if (heard) return;
    pending = true;
    shown(now());
    plan();
  };
  /**
   * One behind another the drive hasn't answered is kept on this device meanwhile, once that one is: a slow drive
   * answers in many seconds, and the page may be gone by then. Not where its turn comes first (`goes`).
   */
  const keptBehind = async (put: (byItself: boolean, here: boolean) => Promise<boolean>, ahead: { kept: () => boolean }, goes: () => boolean) => {
    while (!ahead.kept() && !goes()) await pause(20);
    const before = keeps();
    if (!goes()) await put(true, true).catch(() => undefined);
    return keeps() > before;
  };
  const handed: Saves["handed"] = (put, what) => {
    if (what) [newest, size] = [what, what.length];
    given = [put, what];
    if (alone) return keptAlone(put);
    goesAgain = false;
    const itself = asking || owed;
    const here = itself && last === "failed" && Date.now() < again;
    const mark = along?.handed() ?? 0;
    asking = owed = false;
    taken++;
    running++;
    pending = fresh = false;
    unkept = 0;
    window.clearTimeout(timer);
    shown(now());
    const at = Date.now();
    // Kept whole on this device till the drive has it, it is as good as saved for what was kept of it apart.
    const safe = () => (along?.saved(mark), void (safeTo = Math.max(safeTo, at)));
    let there = false, goes = false;
    const way = { kept: () => there }, ahead = going.at(-1);
    going.push(way);
    const behind = ahead && keptBehind(put, ahead, () => goes).then((kept) => (there = kept) && safe());
    line = line.then(async () => {
      goes = true;
      await behind;
      const began = Date.now();
      const before = keeps();
      way.kept = () => there || keeps() > before;
      try {
        const done = await put(itself, here);
        if (!here) {
          last = done ? "done" : "kept back";
          failures = 0;
        }
      } catch (error) {
        last = "failed";
        why = error;
        again = Date.now() + Math.min(retryMost, retryFirst * 2 ** failures++);
      }
      took = Math.min(Date.now() - began, answersIn + (size / slowLine) * 1_000);
      if (last === "done" || keeps() > before) safe();
      if (last === "done" && !here && what && newest === what) newest = null;
      running--;
      going.splice(going.indexOf(way), 1);
      if (last !== "done") pending = true;
      else if (pending) firstChange = Math.max(firstChange, began);
      shown(now());
      plan();
    });
    return line;
  };
  const takeNow = async () => {
    again = 0;
    if (!pending) return;
    const before = taken;
    // One on its way to be kept here goes to the drive.
    alone = false;
    let asked: unknown;
    if (!asking) {
      asking = true;
      asked = await ask(false).catch(() => undefined);
    }
    for (let waited = 0; asked !== false && waited < handOver && taken === before; waited += 50) await pause(50);
    if (taken !== before) return;
    asking = false;
    owed = true;
  };
  const settle = async () => {
    again = 0;
    while (running || pending) {
      if (!running) {
        const before = taken;
        asking = true;
        // An editor that won't save now — a cell whose words it doesn't take — says so at once.
        const asked = await ask(false).catch(() => undefined);
        for (let waited = 0; asked !== false && waited < handOver && taken === before; waited += 100) await pause(100);
        if (taken === before) {
          asking = false;
          owed = true;
          return false;
        }
      }
      const answered = await Promise.race([line.then(() => true), pause(Math.max(answerMost, took * answerBySave)).then(() => false)]);
      // Never past a save that failed, wasn't wanted or isn't answered; again for what was changed meanwhile.
      if (!answered || last !== "done") return false;
    }
    return true;
  };
  /** Tells of a change just made that a save asked for before it hasn't, once that is handed over: told sooner, it would be taken for saved with it. */
  const changedNow = async () => {
    for (const until = Date.now() + leavesMost; asking && Date.now() < until;) await pause(10);
    changed();
  };
  /** Whether nothing was typed, pressed or pasted since what is kept or saved. */
  const isQuiet = () => Math.max(lastTouch, gaveAt()) <= safeTo;
  /** Waits till the editor has told what was changed by what was typed or pressed just now: one that has a lot to do tells of it late, and is asked. */
  const told = async () => {
    if (isQuiet()) return;
    await pause(Math.max(0, lastTouch + heardIn - Date.now()));
    if (now() === "saved") await drawn();
    if (gaveAt() > safeTo || (!pending && (unwritten() || (await Promise.race([asks().catch(() => false), pause(leavesMost).then(() => false)]))))) await changedNow();
  };
  /** Has the letter being put together, and all that was typed just now, among what is changed. */
  const allTold = async () => {
    await told();
    if (await endWriting()) await changedNow();
  };
  const finish = () => drawing(async () => (await allTold(), settle()));
  const takeAll = () => drawing(async () => (await allTold(), await takeNow(), newest));
  // The network back, a save that failed is tried at once; the page left for
  // another, what is unsaved is saved without waiting for a pause.
  const online = () => {
    again = 0;
    if (last === "failed" && !running) void byItself();
  };
  const soon = () => {
    again = 0;
    goesAgain = true;
    void byItself();
  };
  /** Has what is changed kept here before the page goes by its own doing, waited for a while at most: null where there is nothing to wait for. */
  const kept = () => {
    if (stopped || last === "kept back" || !(unkept || alone || writingInDocument() || (pending && !mayKeep()))) return null;
    const until = Date.now() + leavesMost;
    // A cell being typed in isn't kept apart: the page's going ends it, and it goes to the drive.
    if (!mayKeep()) return Promise.race([finish(), pause(leavesMost)]);
    return Promise.race([endWriting(), pause(leavesMost)]).then(async (given) => {
      if (given) await changedNow();
      for (keepSoon("out"); (unkept || alone) && Date.now() < until;) await pause(10);
      await Promise.race([line, pause(until - Date.now())]);
    });
  };
  /** Whether all that was changed is on this device, or in the drive. */
  const isHere = () => !unkept && !alone && !keeping && goingKept() && keptHere() && last !== "kept back";
  /**
   * Has all that is written there, what is still open to be typed in and the letter being put together with it, waited
   * for a while at most: whether it is. What is open stays so.
   */
  const allHere = () => drawing(async () => {
    await told();
    if (now() === "saved" && !writingInDocument()) return true;
    const until = Date.now() + leavesMost;
    if (await Promise.race([endWriting(), pause(leavesMost)])) await changedNow();
    const open = last === "kept back" ? false : await Promise.race([openHere().catch(() => false), pause(leavesMost).then(() => false)]);
    if (open !== null) return open && keptHere();
    for (keepSoon("out"); !isHere() && Date.now() < until;) await pause(10);
    return isHere();
  });
  const unwatchLeave = watchLeave(keepSoon, kept);
  const weighs: Saves["weighs"] = (bytes, took) => {
    size = bytes;
    if (took !== undefined) cost = making = took > unnoticed ? took : 0;
  };
  const leaves: Saves["leaves"] = (how) => {
    if (how !== "reload") return keepSoon(how);
    void Promise.resolve(kept()).catch(() => undefined).then(() => window.location.reload());
  };
  const hidden = () => {
    if (document.visibilityState === "hidden" && (last === "done" || fresh)) void byItself();
  };
  // Closing the page over changes the drive hasn't is asked about by the browser.
  let goes = false, isKept: (() => boolean) | undefined;
  const leaving = (event: BeforeUnloadEvent) => {
    isKept = undefined;
    if (goes) return;
    // Typed in the moment before, the editor may not have said yet that anything changed; a letter being put together it hasn't yet.
    // What waits behind a copy alone, with nothing pressed after it, is nothing.
    const writes = (unwritten() || writingInDocument()) && !(held() && !pressedSince(safeTo));
    const sure = running > 0 || last === "failed" || pending || writes || gaveAt() > safeTo || isAtWork();
    if (last !== "kept back" && (lastTouch > safeTo || writingInDocument())) {
      const keep = () => (endLetterAtOnce(), (isKept = keepAtOnce?.(sure)));
      const keeps = () => (held() ? void giveHeld().then(keep) : keep());
      if (asksFirst(size) && (sure || pressedNow(safeTo)) && !signInEnded()) {
        onceAsked(keeps);
        event.preventDefault();
        return;
      }
      keeps();
    }
    if (!sure) return;
    // Gone to sign in anew, what this device keeps goes to the drive once its person is back (leftSaves.ts).
    if (signInEnded() && last !== "kept back" && keptHere() && !writingInDocument()) return;
    event.preventDefault();
  };
  const landing = asksUnless(() => isKept);
  const unwatchClosing = appClosesAfter({
    saved: () => now() === "saved" && !writingInDocument() && isQuiet(),
    // One that failed on the way had what was changed before it: what was since is handed over too.
    save: () => finish().then((saved) => saved || !fresh || settle()),
    here: allHere,
    goes: () => void (goes = true),
  });
  // A letter taken back leaves nothing to save, nor does what waited behind a copy.
  const letterEnds = () => window.setTimeout(() => (held() ? void settled().then(letterEnds) : stopped || shown(now())), 300);
  window.addEventListener("compositionend", letterEnds);
  window.addEventListener("online", online);
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("beforeunload", leaving);
  window.addEventListener("beforeunload", landing);
  // Closed, the page loses what is neither in the drive nor on this device: it is put there as that is asked, and what
  // this device can't keep goes to the drive, waited for a moment.
  let goingOut: Promise<unknown> | null = null;
  const known = losesTab(async () => {
    if (await allHere()) return false;
    if (last !== "done") return true;
    goingOut ??= finish().catch(() => false).finally(() => (goingOut = null));
    return "soon";
  });
  const stop = () => {
    known();
    stopped = true;
    tellUnsaved(self, false);
    window.clearTimeout(timer);
    window.clearTimeout(keepTimer);
    unwatchLeave();
    unwatchClosing();
    window.removeEventListener("compositionend", letterEnds);
    window.removeEventListener("online", online);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("beforeunload", leaving);
    window.removeEventListener("beforeunload", landing);
  };
  if (unsent) show("saving");
  return {
    changed, touched, free, handed, weighs, leaves, unsaved: () => newest, now, takeNow, takeAll, settle, soon, finish,
    here: allHere, sent: () => line, askedBy: (changed) => void (asks = changed), stop,
  };
}

/**
 * What an editor that hands its saves over with what they save leaves by (AccountMenu.tsx): what is unsaved, as `kept`
 * has it for a copy — what was changed and not handed over yet, behind a save the drive doesn't answer, handed over first.
 */
export function leavingBy(saves: Saves, letGo: () => Promise<void>, file: () => string, kept: (unsaved: Uint8Array) => ReturnType<Edited["unsaved"]>): Edited {
  const unsaved = async () => {
    await saves.takeNow();
    const handed = saves.unsaved();
    return handed && kept(handed);
  };
  return { settle: saves.settle, finish: saves.finish, here: saves.here, sent: saves.sent, file, letGo, unsaved };
}

export { watchEdits, watchSaveKeys } from "./watchEdits";
