// What is typed in an open file, on this device from the key it was typed by. The file itself is kept here a moment after
// it is typed in (saves.ts), once its engine has written it out: a large one takes seconds over that, and a page whose
// engine is at something else hears of nothing meanwhile. A page gone by then — closed by a browser that waited no longer
// for its answer, killed, its computer off — took along what was typed since. So the letters are put down by themselves
// as they come, in a few bytes that wait for nothing: the paragraphs they went in as those were when the file was last kept,
// and what each did to them, in order.
//
// The file opened again says how much of that it has: its paragraphs read as they did at one of the moments between, and
// what was typed after that goes in there. All of it there, nothing does, so nothing goes in twice, whichever of the two
// got to the disk last. Paragraphs that read otherwise were changed by someone since, or are no longer where they were:
// nothing is written over them, and what was typed waits for the person to press where it goes, as what is typed over a file
// that still opens does (typedAhead.ts), beside which it is kept, by the page that typed it. So do words typed right after
// a press whose place the editor hadn't told before the page was gone, unless the file reads them somewhere.
import { readyAtOnce, writeAsWritten, type EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { changeWrittenEntries } from "@leafen/shared-web/writtenHere";
import { NAME, onePage, wordsLeft } from "./typedAhead";

/** What one key did to the paragraphs: from which letter on, how many it took out there, and what it put in their place. */
export type Step = [from: number, gone: number, put: string];
/**
 * Paragraphs typed in: where they are, as their editor names that, what they read when the file was last kept, a line
 * each, and what was done to them since. Of several, each is as the ones before it left the file.
 */
export type Run = { at: unknown; was: string; steps: Step[] };

/** What made one text of another: the letters that are the same at both ends left as they are; null where nothing did. */
export function stepOf(before: string, after: string): Step | null {
  if (before === after) return null;
  const most = Math.min(before.length, after.length);
  let first = 0, last = 0;
  while (first < most && before[first] === after[first]) first++;
  while (last < most - first && before.at(-1 - last) === after.at(-1 - last)) last++;
  // Never within a letter that is kept in two halves.
  if (first > 0 && /[\uD800-\uDBFF]/u.test(before[first - 1])) first--;
  if (last > 0 && /[\uDC00-\uDFFF]/u.test(before.at(-last) ?? "")) last--;
  return [first, before.length - first - last, after.slice(first, after.length - last)];
}

const done = (text: string, [from, gone, put]: Step) => text.slice(0, from) + put + text.slice(from + gone);

/** The run with one more step: what is typed on after what was just put in is one with it. */
export function further(steps: Step[], step: Step): Step[] {
  const last = steps.at(-1);
  if (!last?.[2] || step[1] || step[0] !== last[0] + last[2].length || step[2].includes("\n")) return [...steps, step];
  return [...steps.slice(0, -1), [last[0], last[1], last[2] + step[2]]];
}

const linesOf = (text: string) => text.split("\n").length;
/** What the paragraphs read at each moment between, from the first on. */
function* readings({ was, steps }: Run): Generator<string> {
  let text = was;
  yield text;
  for (const [from, gone, put] of steps) {
    // Each letter of what was typed on is a moment of its own.
    for (let letters = Math.min(1, put.length); letters <= put.length; letters++) yield done(text, [from, gone, put.slice(0, letters)]);
    text = done(text, [from, gone, put]);
  }
}

/**
 * What is still to be done to a run's paragraphs, by what so many of them (`size`) read now: as they last read so. Null
 * where they never did, and "there" where they have it all.
 */
export function restOf(run: Run, now: ReadonlyMap<number, string | null>): { step: Step; size: number } | "there" | null {
  let is: string | null = null, last = run.was;
  for (const text of readings(run)) {
    if (now.get(linesOf(text)) === text) is = text;
    last = text;
  }
  const step = is === null ? null : stepOf(is, last);
  return is === null ? null : step ? { step, size: linesOf(is) } : "there";
}

/** What an engine has in a text for something that stands there, and no letter. */
export const standing = /[\u000E\f\uFFFC]/gu;
/** All that a run put in, a line for each paragraph, where it has no place of its own any more. */
const wordsOf = ({ was, steps }: Run): string => (stepOf(was, steps.reduce(done, was))?.[2] ?? "").replace(standing, "");

/** A text as one is compared with another: an engine makes a letter large, turns a mark by itself, and parts its lines. */
export const plainly = (text: string) => text.toLowerCase().replace(/[\u201C\u201D]/gu, '"').replace(/[\u2018\u2019]/gu, "'").replace(/\s+/gu, " ").trim();

/** How long nothing is put down before it is said that there is nothing. */
const noneAfter = 2_000;

export type TypedAfter = {
  /**
   * What was typed since the file was last kept, now: in place of what was put down before; none, and nothing is. `beside`
   * it, what changes with it; `loose`, words of it whose place isn't known.
   */
  now: (runs: Run[], beside?: EntryAtOnce[], loose?: string[]) => void;
  /** What was put in the file again as it opened (putAgain) is kept with it: it waits here no more. */
  kept: () => void;
  /**
   * The page is left, and the file kept whole as it is: what is to be put with it, so that what was put down goes as that
   * is there, and stays where it was too large to get to the disk.
   */
  beside: () => EntryAtOnce[];
  /** The file is let go of: what is put down stays for its next opening, or goes (`all`) as it is in a copy now, or isn't wanted. */
  stop: (all?: boolean) => void;
};

const nothing = JSON.stringify([[], []]);

/** Puts down what the person types in a file open here, by what its editor tells; `file` is which it is by now. */
export function typedAfter(user: string, file: () => string): TypedAfter {
  const { page, letGo } = onePage();
  let last = nothing, value: unknown, said = false, stopped = false, timer = 0;
  readyAtOnce();
  // That there is something is said once, and that there is none only once there was none for a while: it comes and goes
  // with each keeping of the file.
  const none = () => {
    if (said) writeAsWritten(user, { name: NAME, entry: page, value: undefined }, true);
    said = false;
  };
  const put = (runs: Run[], beside: EntryAtOnce[] = [], loose: string[] = []) => {
    const now = JSON.stringify([runs, loose]), any = now !== nothing;
    if (now === last && !beside.length) return;
    last = now;
    window.clearTimeout(timer);
    value = any ? { fileId: file(), kept: [], after: runs, ...(loose.length ? { loose } : {}), at: Date.now() } : undefined;
    writeAsWritten(user, { name: NAME, entry: page, value }, any && !said, beside);
    said ||= any;
    if (!any) timer = window.setTimeout(none, noneAfter);
  };
  const kept = () => {
    const others = again.get(file()) ?? [];
    again.delete(file());
    if (others.length) void changeWrittenEntries(NAME, user, others, (all) => others.forEach((other) => delete all[other]));
  };
  return {
    now: (runs, beside, loose) => {
      if (!stopped) put(runs, beside, loose);
    },
    kept,
    beside: () => {
      if (stopped || last === nothing) return [];
      // Put down anew by the next key, should the page stay.
      last = nothing;
      return [{ name: NAME, entry: page, value: undefined, without: value }];
    },
    stop: (all = false) => {
      if (stopped) return;
      if (all) (put([]), kept());
      window.clearTimeout(timer);
      if (last === nothing) none();
      stopped = true;
      letGo();
    },
  };
}

/** Words as they are typed: an engine takes them a line at a time, and an Enter between. */
const inLines = (words: string) => words.split("\n").flatMap((line, at) => [...(at ? [{ key: "Enter", shiftKey: false }] : []), ...(line ? [line] : [])]);

/** Those put in the files open here again, till the files are kept with them. */
const again = new Map<string, string[]>();

/**
 * Has what pages of the file gone before this one typed after it was last kept go in it now, oldest first: `reads` is so
 * many paragraphs at a run's place as they are, null where there are none, and `does` a step to them, answering whether it
 * did; `holds` whether the file reads some words anywhere. What finds no place waits to be given one with what was typed as
 * the file opened. Answers whether anything went in.
 */
export async function putAgain(user: string, fileId: string, reads: (at: unknown, size: number) => Promise<string | null>,
  does: (at: unknown, size: number, step: Step) => Promise<boolean>, holds: (words: string) => Promise<boolean> = async () => false): Promise<boolean> {
  const went: string[] = [];
  for (const [page, left] of await wordsLeft(user, fileId)) {
    const lost: string[] = [];
    let puts = false;
    for (const run of left.after ?? []) {
      const now = new Map<number, string | null>();
      for (const size of new Set([...readings(run)].map(linesOf))) now.set(size, await reads(run.at, size).catch(() => null));
      const rest = restOf(run, now);
      if (rest === "there") continue;
      if (rest && (await does(run.at, rest.size, rest.step).catch(() => false))) puts = true;
      else if (wordsOf(run).trim()) lost.push(wordsOf(run));
    }
    for (const words of left.loose ?? []) if (!(await holds(words).catch(() => false))) lost.push(words);
    // Kept till the file is with it: of a page gone in between, the next finds what it has.
    if (puts && !lost.length) went.push(page);
    else await changeWrittenEntries(NAME, user, [page], (all) => {
      if (lost.length) all[page] = { fileId, kept: [{ place: null }, ...inLines(lost.join("\n"))], at: left.at };
      else delete all[page];
    });
  }
  if (went.length) again.set(fileId, went);
  return went.length > 0;
}
