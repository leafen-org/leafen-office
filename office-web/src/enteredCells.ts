// The cells of a workbook entered and not in the drive yet, kept on this device. A save waits for a pause, and the
// longer the larger the workbook is (saves.ts), and a browser or a computer that goes meanwhile would take every cell
// entered since the last. So each is kept on the device as it is entered — its sheet, its place and what it holds —
// over the version of the file it was entered on (shared-web/writtenHere.ts, on the disk as soon as it is kept), and
// let go once a save has it. The file opened again on that version has them back. Opened on another — the person saved
// it on another device since, or someone else did — those it hasn't as they were entered go in a copy beside it, as
// what is changed in an editor does when another version comes in: they are entered over the version the file has now
// and the editor's content is taken as made over the one they were entered on, which the drive refuses to save over the
// newer, so the editor keeps it apart and opens the file again, saying so (useOpenFile.ts `reopen`). They are kept only
// while entering cells is all that was done since that version, giving cells other looks, which is kept with them
// (cellLooks.ts), and what can be done again as it was between them (bookSteps.ts): after any other change (a chart moved,
// an undo) they would land wrong, so none are kept till a save has it. What a window only tries in the file meanwhile —
// a sheet's print settings, taken back or kept as it closes — is no such change, and is not judged as one. Those a page
// couldn't read as it opened the file stay beside its own (shared-web keptAside.ts), and go in as the file is next opened.
import { takeBackAtOnce, writeAsWritten, writeAtOnce, type EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { cellInHand, type Told } from "./cellInHand";
import { pressedHere, workOver } from "./askedFirst";
import { notYetIn, stepAgain, type Round, type Stamped, type Step } from "./bookSteps";
import { begins, enters, mayEnd, passedOver } from "./cellKeys";
import { further, hasLook, lookAgain, type Look } from "./cellLooks";
import { cellSteps, type Sent } from "./cellSteps";
import type { EngineControl } from "./engine";
import { drawing } from "./held";
import { keepLeftOut } from "./cellsLeftOut";
import { keepCells, NAME, ofRounds, PAGE, roundsOf, toGoIn, type Kept } from "./enteredKept";
import type { Hears, InHand } from "./inHand";
import type { Reach } from "./offline";
import { enterAgain, heldBy, holdsOther, showsOther, type Cell } from "./enteredCell";
import type { Content } from "./wopi";

// `enters`: the keys that enter a cell heard by when it was seen open. `where`: its sheet, once that is told; `taken`: what
// it came to is among the cells.
type Open = { cell: string; sheet: Promise<string>; enters: number; where?: string; taken?: boolean };
/** What was done before a step, each with its moment, and the step with its. */
type Before = { cells: (Cell & { at: number })[]; looks: (Look & { at: number })[]; step: Stamped; at: number };

/** What `keepSaves` tells as it hands a save over, and once the drive has it. */
export type Along = { handed: () => number; saved: (mark: number) => void };

export type EnteredCells = Along & Hears & {
  /** Watches the engine once it has the file open, the cells kept of it here entered first. */
  watch: (control: EngineControl) => Promise<void>;
  /** Looks at once, as something is about to be tried in the file: answers once a cell finished by now is on the disk. */
  now: () => Promise<void>;
  /**
   * The page is left: a cell still being typed in is kept as it is typed. The page staying, how it ends takes its place.
   * Answers whether all that was done is kept here now; null where no cell is being typed in.
   */
  leaves: () => Promise<boolean | null>;
  /** Whether letters were just written in a cell, still open: the engine may not have told of them yet. */
  isWritten: () => boolean;
  /** Whether a text box over the sheet is being typed in (cellInHand.ts). */
  inBox: () => boolean;
  /**
   * The page is left: the cell still being typed in is asked for as it is now, the last letter in it. Nothing is written
   * of it here: Safari's engine does the first of what a tab being closed asked of the device, and no more.
   */
  asked: () => Promise<void>;
  /** The engine takes long to tell: what it told of by now is put on the device, for the page may be gone before the rest. */
  meanwhile: () => void;
  /**
   * The page is left: what was entered, and the cell still being typed in, is put on the device with nothing waited for;
   * `clean` where all else that was done is in a save handed over. Answers whether that is all that isn't in the drive.
   */
  atOnce: (clean: boolean) => boolean;
  /**
   * The page is left with the whole workbook kept as it is now: what was entered is in it, and only the cell still being
   * typed in, which it hasn't, is kept beside it, to go in after it. Kept with it as they were first seen, a moment
   * before they were whole, the others would be put back over it. `whole` is what is to be kept so, with the workbook,
   * and without it all that was entered, should a large one not get to the disk; `wentWhole` that it is kept.
   */
  whole: () => EntryAtOnce[];
  wentWhole: () => void;
  /**
   * A save of a workbook of so many bytes is about to be asked for. The page hears nothing till one is made, which takes
   * long where it is large: answers then once what was done to the looks of cells by now is on the disk.
   */
  seen: (size: number) => Promise<void>;
  /** Whether something was done that is in a save alone, none of which has it yet. */
  isInSaveAlone: () => boolean;
  /** What was tried is settled — taken back, or kept as a change of its own: what is done from here is judged from now. */
  settled: () => void;
  /** What was entered is in a copy now: none is kept. Answers once that is on the disk. */
  letGo: () => Promise<void>;
  /** Has something done as the page goes, no more asked about. */
  goes: (then: () => void) => void;
  stop: () => void;
};

/** The most steps kept so: more are in a save alone. */
const mostSteps = 200;
/** How long after the last key what is in the cell still open is kept, and at most after the first since it was. */
const looksAfter = 200;
const looksMost = 400;
/** From what size on a save waits for the engine to say what was done to the looks of cells, and how long at most. */
const seenFrom = 256 << 10, seenWithin = 1_000;
/** How often a page being left asks what is in the cell still open: an answer or two a drawing, over those it is had draw (atOnce.ts). */
const asks = 6;
/** The sheet and the cells shown as the file opened, after what was done to others. */
const showAgain = (control: EngineControl, { activeSheet, selection, activeCell }: { activeSheet?: number; selection?: string; activeCell?: string }) =>
  Promise.allSettled([["sheet.activate", { sheet: activeSheet ?? 0 }] as const, ["selection.set", { range: selection, active: activeCell }] as const].map(([command, given]) => control.execute(command, given)));
const named = (cell: Cell) => `${cell.sheet}\u0000${cell.cell}`;
const isCell = (cell: unknown): cell is Cell =>
  Boolean(cell) && ["sheet", "cell", "input"].every((field) => typeof (cell as Record<string, unknown>)[field] === "string");

/**
 * `latest` is what the drive has of the file that the editor's content stands on, which a save that goes through changes;
 * `trying` whether something is only being tried in the file meanwhile (a sheet's print settings, printing.ts).
 */
export function keepEntered(user: string, file: () => string, latest: { current: Content | null }, trying: () => boolean, saves: Reach["names"]): EnteredCells {
  const version = () => latest.current?.version ?? "";
  // Each with the moment it was entered: a save handed over at a moment has those before it.
  const cells = new Map<string, Cell & { at: number }>();
  let looks: (Look & { at: number })[] = [];
  // What else was done, in its order: each with what was entered and given looks before it, and after the one before. The
  // cells and the looks are those since the last.
  let steps: Before[] = [];
  // And what the page has sent since that the engine hasn't said it did: the steps it is to be, null for one not known.
  let meant: (Pick<Before, "step" | "at"> | null)[] = [];
  const none = () => (cells.clear(), (looks = []), (steps = []));
  let moment = 0;
  // Since when something other than entering cells was done, if it was since the version the cells are over. The last
  // save handed over, and the last that is kept.
  let spoiled: number | null = null, given = 0, savedTo = 0;
  // The files kept under here (the file edited may become its copy), and what is kept now, written one after another
  // and each time as it is then: a cell entered while the last is written is in the next.
  const places = new Set<string>();
  /** Those of them being taken off, the file edited another now; and all that is to go from there with the page, gone before they are. */
  let goneFrom: string[] = [];
  const before = () => [...new Set([...places, ...goneFrom])].filter((one) => one !== file()).map((entry): EntryAtOnce => ({ name: NAME, entry, value: undefined }));
  let writing: Promise<void> | null = null;
  // The cell being typed in as the engine last told of it, a moment after the last key: none from a key that may end it on,
  // till it tells again. The cell as it was before that key, put back over what the workbook has of it, would undo it.
  // What is written there is kept so while the cell is open still, for whoever stops to think, puts the window away, or
  // has the computer go: it was on no disk till the cell was entered.
  let typing: Cell | null = null;
  /** That cell as it was last kept. */
  let words: Cell | null = null;
  let again = false;
  // Once the workbook was kept whole as the page is left, till the person goes on: what comes meanwhile was asked before.
  let gone = false;
  /** What was put on the device `meanwhile`, as the page was asked to go; and all that was entered, as the workbook last was with it. */
  let sofar = "", without: Kept | null = null;
  // Whether the last key gave up what was typed in the cell; and whether the engine has told since that nothing of it
  // stands, or that all its words were taken out: what was kept of it a moment before isn't to come back.
  let escaped = false, givenUp = false;
  // Whether a cell just closed was found to hold what was typed in it, and is among the cells since.
  let wentIn = false;
  // Whether this device took what was last written; and whether the page was asked to go since anything was pressed, with
  // something to be put there for it (`asked`).
  let here = false, going = false;
  // Whether this device didn't answer what of the file was here as it opened: what is here of another page's stays beside this one's.
  let unread = false;
  /** What is kept of the file: its cells, and the one still being typed in where that is `given`. */
  const keptNow = (given?: Cell | null): Kept | null => {
    const all = [...cells.values()].filter((cell) => !given || named(cell) !== named(given)).map(({ at: _, ...cell }): Cell => cell);
    if (given) all.push(given);
    const bare = <One,>(some: (One & { at: number })[]) => some.map(({ at: _, ...one }) => one as unknown as One), made = bare<Look>(looks);
    const unknown = meant.indexOf(null), sent = (unknown < 0 ? meant : meant.slice(0, unknown)).flatMap((one) => (one && one.at >= savedTo ? [one.step] : []));
    if (!(steps.length + all.length + made.length + sent.length)) return null;
    // One not said to be done yet is after all that was told of by now.
    const now: Round[] = [{ cells: all, looks: made }, ...sent.map((): Round => ({ cells: [] }))];
    sent.forEach((step, n) => (now[n].step = step));
    return ofRounds({ over: version(), page: PAGE, ...(unread && { unread }) }, [
      ...steps.map((one): Round => ({ cells: bare<Cell>(one.cells), looks: bare<Look>(one.looks), step: one.step })), ...now]);
  };
  /** That as it is put on the device: none of this page's, where another's is to stay beside it, is said as that. */
  const asPut = (kept: Kept | null): Kept | undefined => kept ?? (unread ? { over: version(), cells: [], page: PAGE, unread } : undefined);
  /**
   * What is put on the device as the page is left without the workbook, none of its cells where what was kept of the open
   * one is to go, or is being taken off by a writing that ends with the page; null where nothing is, or where what else
   * was done isn't kept.
   */
  const asLeft = (clean: boolean): EntryAtOnce | null => {
    const open = typing?.sheet ? typing : null, goes = writing && !words ? true : givenUp && Boolean(words || sofar);
    if (!(clean || spoiled === null) || !(open || writing || goes || wentIn)) return null;
    const value = keptNow(open);
    return value || goes ? { name: NAME, entry: file(), value: asPut(value) } : null;
  };
  const write = () => {
    if (writing) return void (again = true);
    writing = (async () => {
      do {
        again = false;
        const place = file();
        const others = (goneFrom = [...new Set([...places, ...goneFrom])].filter((other) => other !== place));
        places.clear();
        const open = typing?.sheet && spoiled === null ? typing : null, now = () => keptNow(open);
        words = typing;
        if (now()) places.add(place);
        // A device with no room keeps none: the cells are saved as before, once the open one is finished.
        // Asked before the workbook was kept whole, which has them, none is.
        here = await keepCells(user, place, now, others, unread, () => gone);
        goneFrom = [];
      } while (again);
      writing = null;
    })();
  };
  const written = async () => {
    while (writing) await writing;
  };
  const entered = (cell: Cell, now = false) => {
    if (spoiled !== null || (gone && !now)) return;
    cells.delete(named(cell));
    cells.set(named(cell), { ...cell, at: moment });
    write();
  };
  /** Puts down what is kept by now, waiting for nothing: the engine may be at a save from the next moment on. Whether the device took it. */
  const puts = (): boolean => {
    again ||= writing !== null;
    places.add(file());
    return writeAsWritten(user, { name: NAME, entry: file(), value: asPut(spoiled === null ? keptNow(typing?.sheet ? typing : null) : null) }, true);
  };
  /** Other looks were given cells: the one the keys are `at` has its number format with it. */
  const looked = (look: Look, at: string | undefined, clean: boolean) => {
    // As in `spoil`: it may be in the save handed over since.
    if (spoiled !== null || gone || (clean && savedTo === given)) return;
    looks = further(looks, { ...look, at: clean ? given - 0.5 : moment });
    const cell = cells.get(named({ sheet: look.sheet, cell: at ?? "", input: "" }));
    if (cell && look.style.num_fmt) cell.format = look.style.num_fmt;
    puts();
  };
  const spoil = (clean: boolean, undone: boolean) => {
    // Seen a while after it was done, it may be in the save handed over since: with that kept, a cell goes in over it.
    // What was taken back till all is as it was saved is to come back no more.
    const saved = clean && savedTo === given;
    if (saved && !undone) return;
    if (!saved) spoiled = clean ? given - 0.5 : ++moment;
    const any = looks.length + steps.length > 0;
    none();
    if (any) puts();
    write();
  };
  /** A step was done at a moment, `stamped` with the first save that may have it in it. */
  const stepped = (step: Step, { at, ...stamped }: { at: number; save: string; over: string }) => {
    if (gone || at < savedTo) return;
    // Not kept till a save has what was done before it, nor is it.
    if (spoiled !== null || steps.length >= mostSteps) return spoil(false, false);
    steps.push({ cells: [...cells.values()], looks, step: { ...step, ...stamped }, at });
    (cells.clear(), (looks = []));
    // Too much for the place it goes in at once.
    if (!puts()) spoil(false, false);
  };
  // What was typed as the file opened, on its way in, and the moment all of it was: its cells kept, or in a save, it goes from there.
  let ahead: InHand | null = null, wentAt = Infinity;
  const inCells = () => ((left) => void (left?.length && writeAtOnce(user, left)))(ahead?.told());
  const stops = new AbortController();
  // Set once the engine is watched.
  let lookNow: () => Promise<void> = async () => undefined;
  let rebase: () => void = () => undefined, seen: () => Promise<unknown> = async () => undefined;
  let typed: () => Promise<Cell | null> = async () => null;
  let closed: () => Promise<Cell[]> = async () => [];
  let endings = 0;
  const hand = cellInHand();
  // All was in the drive as the page was asked to go, and nothing put on the device for it: what is still being written of
  // the cells ends with the page, and those the drive has by now stayed there as they were a moment before. The file
  // opened again had them over an earlier version of it, and put them in a copy beside it. What the engine has told of a
  // cell no letter was written in since may be of before a key that ended it: then it is left as it is.
  window.addEventListener("pagehide", () => {
    if (going || (typing && !hand.hasLetters())) return;
    const now = writing ? [{ name: NAME, entry: file(), value: asPut(spoiled === null ? keptNow(typing?.sheet ? typing : null) : null) } satisfies EntryAtOnce] : [];
    if (now.length + before().length) writeAtOnce(user, [...now, ...before()]);
  }, { signal: stops.signal });
  const watch = async (control: EngineControl) => {
    await enterKept(control);
    // The cell being typed in, as the engine is seen to have it open; and those it is seen typing in no more, till each is
    // among the cells: a slow computer is a while over it.
    let open: Open | null = null, ending: Open[] = [];
    // How many times the page had commands sent: what the engine was asked of a cell before them is of the cell as it was
    // then, whose row may be another's since.
    let sent = 0;
    const sends = (): Sent => {
      const was = open, stamp = { at: moment, save: saves.toCome(), over: version() }, letGo = pressedHere();
      ([sent, typing] = [sent + 1, null], endings++);
      const shown = was && (control.uiInspect() as Promise<Told | null>).catch(() => null);
      const closing = [was, ...ending].flatMap((one) => (one?.where !== undefined && !one.taken ? [{ one, now: heldBy(control, one.where, one.cell) }] : []));
      return {
        before: async () => {
          const editor = (await shown)?.editor;
          for (const { one, now } of closing) {
            // The one still open is entered after them.
            const held = one === was && editor?.cell === one.cell ? null : await now;
            if (!held) continue;
            one.taken = true;
            // In a save with them already, it is there under another row.
            if (stamp.at >= savedTo) entered(held);
          }
        },
        meant: (step) => {
          const { at, ...stamped } = stamp;
          meant.push(step && { step: { ...step, ...stamped }, at });
          if (step && spoiled === null && !gone) puts();
        },
        made: (step, changed) => {
          const said = meant.shift();
          if (step) stepped(step, stamp);
          else if (said) puts();
          if (!changed) letGo();
          // The cell still being typed in is kept beside it again.
          if (step && open) void look(true);
        },
      };
    };
    const { done, turns, pastes, again, told } = await cellSteps(control, trying, {
      looked, spoil, sends,
      stepped: (step, clean) => stepped(step, { at: clean ? given - 0.5 : moment, save: clean ? saves.last() : saves.toCome(), over: version() }),
    });
    seen = async () => (await workOver(), told());
    const sheetNow = async () => {
      // Asked past the page's other questions, whose turn may never come to a page being left.
      const seen = (await control.request("document.inspect", {}).catch(() => null)) as { activeSheet?: number; sheets?: { name?: string }[] } | null;
      return seen?.sheets?.[seen.activeSheet ?? 0]?.name ?? "";
    };
    // The cell the keys are at, where none is being typed in: the one a cell asked for with none named is.
    const activeNow = async () => ((await control.request("cell.get", {}).catch(() => null)) as { cell?: string } | null)?.cell ?? null;
    // The cell being typed in, as the engine says before it takes each key and press (it answers as it was as its next
    // frame began, before it took the keys come since), and once it has taken one that may end it: a cell finished is on
    // the disk at once, not a moment after the last key — the page may go before, as it does when it is closed right
    // after a window that saves (File › Print) ended it. Keys typed faster than a frame — a scanner's, a program's — enter
    // cells the engine is never seen typing in: down a column or along a row, those passed over are finished too.
    const opens = (cell: string, enters: number): Open => {
      const one: Open = { cell, sheet: sheetNow(), enters };
      void one.sheet.then((name) => (one.where = name));
      return one;
    };
    let line = Promise.resolve();
    // Keys that enter a cell, counted; and of each cell finished, the count as it was: what was kept as such a key was
    // pressed (`look`) gives way to what the engine has of the cell once it has taken it.
    let enterKeys = 0;
    const finishedAt = new Map<string, number>();
    const finished = async (one: Open) => {
      const { cell } = one, where = await one.sheet, asked = sent;
      finishedAt.set(named({ sheet: where, cell, input: "" }), enterKeys);
      const now = await heldBy(control, where, cell);
      await done();
      if (now && !one.taken && asked === sent) entered(now);
    };
    let later = 0, firstKey = 0;
    const look = (last: boolean, enters = false, starts = false) => {
      const before = enterKeys;
      // Where a letter that begins a cell goes, asked with what the engine shows: answered as the same frame began.
      const at = starts && !open ? activeNow() : null;
      const ended = endings, strokes = hand.strokes();
      const shown = (control.uiInspect() as Promise<(Told & { editor?: { region?: string } | null }) | null>)
        .then((one) => (hand.told(one, strokes), one?.editor ?? null), () => undefined);
      void shown.then(async (editor) => {
        // Nothing is asked after the last key: its cell is kept though those before it are being looked at still (`line`),
        // which is what has it seen to be open.
        const sheet = !editor?.cell ? "" : editor.cell === open?.cell ? await open.sheet : last ? await sheetNow() : "";
        if (ended === endings) typing = sheet && editor?.cell && editor.input ? { sheet, cell: editor.cell, input: editor.input, region: editor.region } : null;
        if (last && ended === endings && (typing?.cell !== words?.cell || typing?.input !== words?.input)) write();
      });
      const seen = shown.then((editor) => (editor === undefined ? undefined : editor?.cell ?? null));
      // A key that enters the cell typed in has the cell kept on the disk as soon as the engine has taken it, the frame
      // after: the page may go the moment after, as a browser killed right after the last Enter took that cell with it.
      // Not what the cell showed as the key was pressed: the engine answers as it was before the keys of its frame, and
      // to keys faster than a frame that is the cell half typed ("=" of a formula).
      if (enters) {
        const mine = (enterKeys += 1);
        void shown.then(async (editor) => {
          if (!editor?.cell) return;
          const sheet = open?.cell === editor.cell ? await open.sheet : await sheetNow(), asked = sent;
          const now = await heldBy(control, sheet, editor.cell);
          if (now && asked === sent && (finishedAt.get(named(now)) ?? 0) < mine) entered(now);
        }).catch(() => undefined);
      }
      line = line.then(async () => {
        const cell = await seen;
        if (cell === undefined) return;
        if (open && open.cell !== cell) {
          const was = open;
          ending = [was];
          open = null;
          ending = [...passedOver(was.cell, cell ?? (await activeNow()), enterKeys - was.enters).map((passed) => ({ ...was, cell: passed })), was];
          for (const one of ending) await finished(one);
          ending = [];
        }
        // As many as before this key: on a slow computer those pressed since are counted by now, and the cells they passed over weren't.
        if (cell && !open) open = opens(cell, before);
        // A letter typed in the sheet with no cell being typed in begins one, at the cell the keys are at: the engine,
        // its frame yet to come, isn't seen typing in it, and with keys faster than that never is.
        else if (cell === null && !open && at) {
          const begun = await at;
          if (begun) open = opens(begun, before);
        }
        if (last) await done();
      }).catch(() => undefined);
      return line;
    };
    const heard = (event: Event) => {
      // Letters that waited behind a paste come as no keys, but written by the page (held.ts).
      if (event.type === "input" && (event.isTrusted || !begins(event))) return;
      gone = going = false;
      turns(event);
      hand.heard(event, begins(event));
      // A shortcut that has the page left comes after it.
      if (!(event instanceof KeyboardEvent)) escaped = false;
      else if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key !== "Shift") escaped = event.key === "Escape";
      givenUp = wentIn = false;
      if (mayEnd(event)) (typing = null, endings++);
      look(false, enters(event), begins(event));
      if (mayEnd(event)) requestAnimationFrame(() => window.setTimeout(() => look(false)));
      // Asked again a moment after the last key or press, what was done since judged; and no later, by whoever types on
      // without a pause: what is on the disk is all there is of a page that is killed, or left without being told.
      window.clearTimeout(later);
      firstKey ||= Date.now();
      later = window.setTimeout(() => ((firstKey = 0), look(true)), Math.max(0, Math.min(looksAfter, firstKey + looksMost - Date.now())));
    };
    for (const kind of ["keydown", "pointerdown", "compositionend", "input"]) window.addEventListener(kind, heard, { capture: true, signal: stops.signal });
    for (const kind of ["click", "keyup"]) window.addEventListener(kind, turns, { capture: true, signal: stops.signal });
    window.addEventListener("paste", pastes, { capture: true, signal: stops.signal });
    // Put away, the page draws no more: what was typed the moment before is told and kept now.
    document.addEventListener("visibilitychange", () => document.hidden && void drawing(lookNow), { signal: stops.signal });
    typed = async () => {
      const strokes = hand.strokes(), seen = (await control.uiInspect()) as (Told & { editor?: { region?: string } | null }) | null;
      hand.told(seen, strokes);
      const editor = seen?.editor;
      if (!editor?.cell || typeof editor.input !== "string") return null;
      // Asked anew: what was asked as the cell was opened a page being left may hear no more.
      const sheet = await Promise.race([sheetNow(), ...(open?.cell === editor.cell ? [open.sheet] : [])]);
      return { sheet, cell: editor.cell, input: editor.input, region: editor.region };
    };
    closed = async () => (await Promise.all((open ? [open] : ending).map(async ({ sheet, cell }) => heldBy(control, await Promise.race([sheet, sheetNow()]), cell)))).filter((cell) => cell !== null);
    lookNow = async () => {
      await look(true);
      await written();
    };
    rebase = () => void (line = line.then(again).catch(() => undefined));
  };
  // The cells kept are entered again where the file hasn't them, and kept on till a save has them: in the file opened on
  // the version they were entered on, in a copy where it opened on another (the drive has what it has of them, none
  // differing, they go). Those whose sheet is gone by then, or that are locked, go in nowhere: they are kept by
  // themselves, and shown (cellsLeftOut.ts).
  const enterKept = async (control: EngineControl) => {
    const kept = await toGoIn(user, file()), opened = latest.current;
    unread = kept === null;
    if (!opened || !kept || typeof kept.over !== "string" || !Array.isArray(kept.cells)) return;
    // What a save of the page before got to the drive with is there; where the drive can't be asked, it waits beside this one's.
    const { left, there: landed } = await notYetIn(roundsOf(kept), opened, saves.savedIn).catch(() => ({ left: null, there: "" }));
    if (!left) return void (unread = true);
    places.add(file());
    const out: Cell[] = [], same = !kept.over || kept.over === version() || (landed !== "" && landed === version());
    // Not the version's, made over theirs here: the save the cells bring about is refused, and kept apart.
    const theirs = same ? null : { ...opened, version: kept.over, changed: true };
    const shown = left.some(({ step }) => step) ? ((await control.request("document.inspect", {}).catch(() => null)) as { activeSheet?: number; selection?: string; activeCell?: string } | null) : null;
    const went: Before[] = [];
    let any = same, last: Omit<Before, "step" | "at"> = { cells: [], looks: [] };
    for (const [n, { cells: some, looks: made = [], step }] of left.entries()) {
      const at = moment, there: Cell[] = [], differ: { cell: Cell; now: Cell }[] = [], other: Look[] = [];
      for (const cell of some.filter(isCell)) {
        const now = await heldBy(control, cell.sheet, cell.cell);
        (now ? there : out).push(cell);
        // What another version shows a cell in may be another's doing: there only what the cells hold tells them apart.
        if (now && (holdsOther(cell, now) || (same && showsOther(cell, now)))) differ.push({ cell, now });
      }
      for (const look of made) if (same || (await hasLook(control, look)) === false) other.push(look);
      if (theirs && differ.length + other.length + (step ? 1 : 0)) latest.current = theirs;
      // Before the cells, whose number formats are as they were with them.
      for (const look of other) any = (await lookAgain(control, look)) || any;
      for (const { cell, now } of differ) {
        if ((await enterAgain(control, cell, now)) || !holdsOther(cell, now)) any = true;
        else out.push(...there.splice(there.indexOf(cell), 1));
      }
      last = { cells: there.map((cell) => ({ ...cell, at })), looks: made.map((look) => ({ ...look, at })) };
      if (!step) break;
      if (!(await stepAgain(control, step))) {
        // Its sheet gone or shut by someone: what was entered after it has no place it is known by.
        out.push(...left.slice(n + 1).flatMap(({ cells }) => cells.filter(isCell)));
        break;
      }
      any = true;
      went.push({ ...last, step: { ...step, save: saves.toCome(), over: version() }, at });
      last = { cells: [], looks: [] };
    }
    // None of them in it, the file is the one that opened.
    if (theirs && !any && latest.current === theirs) latest.current = opened;
    if (went.length && shown) await showAgain(control, shown);
    // On the disk by themselves before they go from there with the others.
    if (out.length) await keepLeftOut(user, file(), out);
    if (any) {
      ([steps, looks] = [went, last.looks]);
      for (const cell of last.cells) cells.set(named(cell), cell);
    }
    write();
  };
  return {
    watch,
    takes: (one) => void (ahead = one),
    went: (all) => void lookNow().then(async () => {
      if (!all) return;
      wentAt = moment;
      // The cell still open is seen to be, and then what is in it.
      await lookNow();
      if (spoiled === null) inCells();
    }).catch(() => undefined),
    now: () => lookNow(),
    seen: async (size) => size < seenFrom ? undefined : Promise.race([seen().catch(() => undefined), new Promise((late) => window.setTimeout(late, seenWithin))]).then(() => undefined),
    asked: async () => {
      going = true;
      const ended = endings;
      // Letters that came in one drawing the engine takes over the next few: the last answer to come has them all.
      for (let ask = 0; ask < asks && ended === endings; ask++) {
        const cell = await typed().catch(() => undefined);
        // Unanswered, what was last told of it stands. None open, or all its words taken out again, nothing is to go in.
        if (ended !== endings || cell === undefined || (cell && !cell.sheet)) continue;
        typing = cell?.input ? cell : null;
        givenUp = cell ? !cell.input : escaped;
        // Entered the moment before: whoever waits to be told of that (`look`) hears no more, the page being left.
        const now = cell || escaped || wentIn ? [] : await closed().catch(() => []);
        if (spoiled !== null || ended !== endings) continue;
        for (const one of now) cells.set(named(one), { ...one, at: moment });
        wentIn ||= now.length > 0;
      }
    },
    leaves: async () => {
      const cell = await typed().catch(() => undefined);
      if (!cell?.input) return cell === undefined ? false : null;
      if (!cell.sheet || spoiled !== null) return false;
      entered(cell, true);
      await written();
      return here;
    },
    isWritten: () => hand.hasLetters(),
    inBox: () => hand.inBox(),
    goes: (then) => window.addEventListener("pagehide", then, { capture: true, signal: stops.signal }),
    meanwhile: () => {
      const left = asLeft(false), text = JSON.stringify(left);
      if (left && text !== sofar && writeAtOnce(user, [left], true)) (sofar = text), places.add(file());
    },
    atOnce: (clean) => {
      const left = asLeft(clean), puts = [...(left ? [left] : []), ...before()], put = puts.length > 0 && writeAtOnce(user, puts);
      if (left && put) places.add(file());
      else if (!left && sofar) takeBackAtOnce(user, NAME, file());
      sofar = "";
      return left ? put : clean || spoiled === null;
    },
    whole: () => {
      const open = typing?.sheet ? typing : null;
      if (!gone) without = spoiled === null ? keptNow(open) : null;
      const alone = open ? { over: version(), cells: [open], page: PAGE, ...(unread && { unread }) } : null;
      return [{ name: NAME, entry: file(), value: asPut(alone), without: asPut(without) }, ...before(), ...(ahead?.beside() ?? [])];
    },
    wentWhole: () => {
      sofar = "";
      none();
      spoiled = null;
      gone = true;
      places.add(file());
      // The page stays after all: what is kept goes on with it.
      window.setTimeout(() => ((gone = false), write()));
    },
    settled: () => rebase(),
    letGo: async () => {
      spoiled = ++moment;
      none();
      write();
      await written();
    },
    handed: () => (given = ++moment),
    saved: (mark) => {
      savedTo = Math.max(savedTo, mark);
      const later = <One extends { at: number }>(some: One[]) => some.filter(({ at }) => at >= mark);
      for (const [name, cell] of cells) if (cell.at < mark) cells.delete(name);
      looks = later(looks);
      steps = later(steps).map((one) => ({ ...one, cells: later(one.cells), looks: later(one.looks) }));
      if (spoiled !== null && spoiled < mark) spoiled = null;
      write();
      if (mark > wentAt) inCells();
    },
    isInSaveAlone: () => spoiled !== null,
    stop: () => stops.abort(),
  };
}
