// What is typed in a document or a presentation, on this device from the key it was typed by (typedAfter.ts). Their
// engines take what is typed as they draw, and say what the text reads then: where one is long over a drawing, or over
// writing the file out, the page heard the keys, and nothing more. So the page keeps the text about the caret as the
// engine last told it, asked again as the keys rest, and the keys since: what those will make of it is put down at once.
// The engine's own word takes its place as it comes — it makes a letter large as a sentence is done, and more besides.
//
// Keys and presses that do anything else — go elsewhere, paste, take back — are followed by a look at where the person is
// then. Where the text reads otherwise after one, more may have changed than was looked at: nothing is put down till the
// file is kept with that in it, a moment after (saves.ts).
//
// What is typed where the engine hasn't told of the text yet — right after a press, on a computer too busy for its next
// picture — is put down as words with no place till it has, and so is what waits for it to be told of what was pressed (held.ts).
import { fieldEnter, imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import type { Along } from "./enteredCells";
import { held, heldTyped, heldTypedTo, settled } from "./held";
import type { Hears, InHand } from "./inHand";
import { further, putAgain, stepOf, typedAfter, type Run, type Step, type TypedAfter } from "./typedAfter";

/** A text about the caret: where it is (`at`), by a `name` of its own, and what of it is chosen, `from` its caret on where nothing is; `whole`, all there is of it. */
export type Seen = { at: unknown; name: string; text: string; from: number; to: number; whole?: boolean };
/** Where the person writes, null in none; and, where that isn't in the text it was last seen in, what `was` that reads now, as far as that is known. */
export type Looked = { now: Seen | null; was?: string | null };
export type TextOf = {
  /** Whether what an input method still makes is in the text, as it stands, or comes in once it is done. */
  making?: boolean;
  /**
   * What is about the caret now; where it is in the text it was last seen in, `over`, that, `lines` of it. Undefined where
   * it went elsewhere meanwhile. `anew` is told where it is asked for once more.
   */
  look: (over: Seen | null, lines: number, anew: () => void) => Promise<Looked | undefined>;
  /** So many lines of a text, null where there is no such; and a step done to them, as it is typed. */
  reads: (at: unknown, lines: number) => Promise<string | null>;
  does: (at: unknown, lines: number, step: Step) => Promise<boolean>;
  /** Whether the file reads some words, wherever in it. */
  holds: (words: string) => Promise<boolean>;
};

/**
 * A key as the text has it: letters, what it takes out or parts, or a letter gone past; what an input method makes, in the
 * place of what it made before, till it is `done`; `other` for all else, which `may` have changed what is elsewhere. With
 * the picture it came before.
 */
type Key = { does: "puts" | "makes" | "back" | "delete" | "enter" | "left" | "right" | "other"; puts?: string; done?: boolean; may?: boolean; before: number };
/** `made`: so many of the letters before the caret an input method is still at. */
type Text = Pick<Seen, "text" | "from" | "to"> & { made?: number };

/** Longer text than this isn't read at each key. */
const most = 30_000;
/** A text of more lines than this goes on as one from the caret's line on. */
const mostLines = 3;
/** How long the keys rest before the engine is asked what the text reads, and how long it is left unasked while they go on (ms). */
const restsAfter = 150, looksMost = 600;
/** The most letters an engine puts for others by itself: a word begun with a large one, a sign for the letters that stand for it. */
const mostOwn = 12;
/** So many of the moments a text had are known again. */
const mostPast = 100;
/** How long an engine may leave a look unanswered, and how long it is waited for before it is given what was typed as its file opened. */
const answersIn = 10_000, knownIn = 2_000;
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph", "Fn", "NumLock", "Dead", "Unidentified"]);
const inStage = (target: EventTarget | null) => target instanceof Element && target.matches(".office-stage > input, .office-stage canvas");
const linesOf = (text: string) => text.split("\n").length;
const lastOf = <One>(all: One[], is: (one: One) => boolean) => all.map(is).lastIndexOf(true);

/** The text once a key is done in it; null where what the key does reaches past it, or isn't known. */
function after({ text, from, to, made = 0 }: Text, { does, puts = "", done }: Omit<Key, "before">): Text | null {
  if (does === "other") return null;
  if (does === "makes") return ((at) => ({ text: text.slice(0, at) + puts + text.slice(to), from: at + puts.length, to: at + puts.length, made: done ? 0 : puts.length }))(from - made);
  const goes = does === "left" || does === "right", none = from === to;
  if (none && (does === "back" || does === "left")) from -= /[\uDC00-\uDFFF]/u.test(text[from - 1] ?? "") ? 2 : 1;
  if (none && (does === "delete" || does === "right")) to += /[\uD800-\uDBFF]/u.test(text[to] ?? "") ? 2 : 1;
  if (from < 0 || to > text.length) return null;
  if (goes) return ((at) => ({ text, from: at, to: at }))(does === "left" ? from : to);
  const into = does === "enter" ? "\n" : puts;
  return { text: text.slice(0, from) + into + text.slice(to), from: from + into.length, to: from + into.length };
}

/** What a key pressed does to the text; undefined where that is nothing by itself, or is told of as it is written: a letter, but `alone` on the canvas. */
function keyOf(event: KeyboardEvent, alone: boolean): Omit<Key, "before"> | undefined {
  const { key, altKey, shiftKey } = event;
  if (modifiers.has(key)) return undefined;
  if (event.ctrlKey || event.metaKey) return { does: "other", may: true };
  if (key === "Backspace" || key === "Delete") return altKey || shiftKey ? { does: "other", may: true } : { does: key === "Backspace" ? "back" : "delete" };
  if ((key === "ArrowLeft" || key === "ArrowRight") && !shiftKey && !altKey) return { does: key === "ArrowLeft" ? "left" : "right" };
  if (fieldEnter(event) && !shiftKey && !altKey) return { does: "enter" };
  return key.length > 1 ? { does: "other", may: key === "Tab" } : alone ? { does: "puts", puts: key } : undefined;
}

/** The words keys typed where what the text read isn't known, those of each place apart. */
function wordsOf(keys: Omit<Key, "before">[]): string[] {
  const none: Text = { text: "", from: 0, to: 0 }, all = [none];
  for (const key of keys) {
    const next = after(all.at(-1)!, key);
    if (next) all[all.length - 1] = next;
    // Gone from there. What was taken out of the words that stood there isn't known.
    else if (key.does !== "back" && key.does !== "delete") all.push(none);
  }
  return all.map(({ text }) => text).filter((text) => text.trim());
}

/** How far keys take the caret. */
function shiftOf(keys: Key[]): number {
  const from = keys.length + 1;
  return keys.reduce<Text | null>((text, key) => text && after(text, key), { text: " ".repeat(from * 2), from, to: from })!.from - from;
}

/**
 * What a text read before the keys `since` something else was done in it: without what those of them that it has put in
 * where its caret is, the most there are, how many that is told with it. The engine may have made a letter large since.
 */
function without(now: Seen, since: Key[]): { text: string; keys: number } {
  let own: Text = { text: "", from: 0, to: 0 }, found = { text: now.text, keys: 0 };
  for (const [n, key] of since.entries()) {
    const next = after(own, key);
    if (!next || next.text.includes("\n")) break;
    own = next;
    const at = now.from - own.from, end = at + own.text.length;
    if (at >= 0 && now.text.slice(at, end).toLowerCase() === own.text.toLowerCase()) found = { text: now.text.slice(0, at) + now.text.slice(end), keys: n + 1 };
  }
  return found;
}

export type TypedLooks = Along & Required<Hears> & {
  /** Has what a page of the file gone before typed last go in, asked of the engine now that it has the file. */
  again: (engine: TextOf) => Promise<void>;
  /** From now on what is typed is put down. */
  watch: () => Promise<void>;
  /** A save is asked for (`does`): it has at least what the engine told of by now. */
  asked: <T>(does: () => Promise<T>) => Promise<T>;
  /** What is put with the file as its page is left (typedAfter.ts): nothing while there are keys the engine hasn't told of. */
  beside: TypedAfter["beside"];
  /** The person keeps what they changed back: nothing of it is put down meanwhile. */
  back: (now: boolean) => void;
  /** The file is let go of; what was typed is in a copy (`copied`). */
  stop: (copied?: boolean) => void;
};

/** `clean` says whether the file is kept as it is now. */
export function typedLooks(user: string, file: () => string, clean: () => boolean): TypedLooks {
  const down = typedAfter(user, file), stops = new AbortController();
  let engine: TextOf | null = null;
  // The text as the engine last told it, how many keys it had taken then, and those heard since.
  let seen: (Seen & Text) | null = null, taken = 0, keys: Key[] = [], making = "";
  // What was typed in since the file was last kept, text by text: the last is the one `seen` is of. Each step by the key it was of.
  // `past`: what it read at each of its moments, kept with the file or not, which it reads again where what was typed is taken back.
  let runs: { at: unknown; name: string; was: string; steps: { key: number; step: Step }[]; past: string[] }[] = [];
  // Told of only once the file is kept with so many keys done; how many it is kept with; whether it is to be told of at all.
  let once = 0, keptTo = 0, back = false;
  // Whether the keys the engine had taken as it last told were known by the text: what those after them do is guessed only then.
  let sure = true;
  // What was typed as the file opened, on its way in, and how many keys the engine is given with the last of it.
  let hand: InHand | null = null, givenTo = 0;
  const gives = () => (hand?.gave(), (givenTo = taken + keys.length + 1));
  // How many pictures were drawn since the first key; whether the next is watched for.
  let pictures = 0, watching = false;
  const drawn = () => new Promise((done) => (window.requestAnimationFrame(done), window.setTimeout(done, 1_000)));
  const counts = () => {
    if (watching) return;
    watching = true;
    window.requestAnimationFrame(() => {
      watching = false;
      pictures += 1;
      if (keys.length) counts();
    });
  };

  /** Puts down what was typed since the file was last kept: what the engine told, and what the keys since will make of it. */
  const tells = () => {
    // What the file is kept with is what was read then.
    for (const run of runs) {
      const by = run.steps.filter(({ key }) => key <= keptTo);
      run.was = by.reduce((text, { step: [from, gone, put] }) => text.slice(0, from) + put + text.slice(from + gone), run.was);
      run.steps = run.steps.slice(by.length);
    }
    runs = runs.filter((run, at) => run.steps.length || at === runs.length - 1);
    const inIt = () => (keptTo >= givenTo ? hand?.told() : undefined);
    // What an input method still makes is written as it stands.
    const typed: Omit<Key, "before">[] = [...keys, ...(making ? [{ does: "puts" as const, puts: making }] : [])];
    // Of the keys from this one on, and those that wait, the words alone: but those the file is kept with, and those of its opening kept so still.
    const opens = hand?.keeps() ?? false, waits = opens ? [] : heldTyped().flatMap((one) => (typeof one === "string" ? { does: "puts" as const, puts: one } : one ? keyOf(one, true) ?? [] : { does: "other" as const }));
    const looseFrom = (from: number) => wordsOf([...typed.slice(Math.max(from, keptTo - taken, opens ? givenTo - taken : 0)), ...waits]);
    if (back) return down.now([], inIt());
    if (keptTo < once) return down.now([], inIt(), looseFrom(0));
    const now: Run[] = runs.map(({ at, was, steps }) => ({ at, was, steps: steps.reduce((all, { step }) => further(all, step), [] as Step[]) }));
    let text: Text | null = seen, all = sure, known = 0;
    for (const [n, key] of (sure ? typed : []).entries()) {
      const next: Text | null = text && after(text, key), last = now.at(-1);
      if (!text || !next || !last) {
        all = false;
        break;
      }
      const step = stepOf(text.text, next.text);
      // The file is kept with it already.
      if (taken + n < keptTo && !last.steps.length) last.was = next.text;
      else if (step) last.steps = further(last.steps, step);
      text = next;
      known = n + 1;
    }
    down.now(now.filter(({ steps }) => steps.length), all && seen ? hand?.told() : inIt(), looseFrom(known));
  };
  const lost = () => {
    runs = [];
    once = taken + keys.length;
  };
  const did = (before: string, now: string, key: number) => {
    const step = stepOf(before, now), run = runs.at(-1);
    if (!step || !run) return;
    run.steps.push({ key, step });
    run.past = [...run.past.slice(-mostPast), now];
  };
  const takes = (many: number, known = true) => ((taken += many), (keys = keys.slice(many)), (sure = known || !keys.length));
  /** From here on the text is this one, as the engine tells it; it read `was` before the last keys it has. */
  const begins = (now: Seen | null, was = now?.text ?? "") => {
    seen = now && now.text.length <= most ? now : null;
    if (!seen) return;
    const last = runs.at(-1);
    if (last && !last.steps.length) runs.pop();
    runs.push({ at: seen.at, name: seen.name, was, steps: [], past: [was] });
    did(was, seen.text, taken);
  };
  /** The text at each of these keys, from what it was `first` on. */
  const waysOf = (first: Text | null | undefined, typed: Key[]) => {
    const ways: Text[] = first ? [first] : [];
    for (const key of typed) {
      const next = ways.length ? after(ways.at(-1)!, key) : null;
      if (!next) break;
      ways.push(next);
    }
    return ways;
  };
  const didAll = (ways: Text[], many: number, from = taken) => {
    for (let n = 1; n <= many; n += 1) did(ways[n - 1].text, ways[n].text, from + n);
  };
  /** As much of a text as another has lines, where more of it was asked for. */
  const asLong = (now: Seen, as: string, text = now.text) => (now.whole ? text : text.split("\n").slice(0, linesOf(as)).join("\n"));

  /**
   * What the engine told of the text, asked with so many of the keys heard (`asked`) before a picture: the keys it had
   * taken by then, which may be more, are those that make it read so, or, where it made more of them itself, those before
   * that picture. False where it isn't to be told yet, and is asked again.
   */
  const told = ({ now, was }: Looked, asked: number, before: number, wasClean: boolean): boolean => {
    // What was pressed is done by the picture after the next: what was pressed since, it may have done by now or not.
    const other = lastOf(keys.slice(0, asked), (key) => key.does === "other" && key.before <= before - 2), next = keys.findIndex((key, at) => at > other && key.does === "other");
    const heard = next < 0 ? keys : keys.slice(0, next), more = next >= 0;
    const done = heard.filter((key, at) => at < asked && key.before < before).length, ways = waysOf(seen, heard);
    if (!seen || !now || now.name !== seen.name) {
      if (more && seen && other < 0) return false;
      // Written on elsewhere: what was typed before is as it reads now, or as the keys since it was last told made it.
      if (seen && other >= 0) {
        const at = Math.min(ways.length - 1, other), read = was == null ? null : asLong({ ...seen, text: was }, ways[at].text);
        didAll(ways, at);
        // What was typed may have been taken back.
        if (read === null ? heard.some(({ may }) => may) : read !== ways[at].text && !runs.at(-1)?.past.includes(read)) lost();
        else if (read !== null) did(ways[at].text, read, taken + other + 1);
      }
      // Gone there by no key of the person's, but by what the page did, which may have changed more.
      else if (seen && !wasClean) lost();
      const own = now && without(now, heard.slice(other + 1)), many = Math.max(done, other + 1 + (own?.keys ?? 0));
      takes(many, !own || own.keys >= many - other - 1);
      begins(now, own && own.keys >= many - other - 1 ? own.text : now?.text);
      return true;
    }
    const reads = ({ text }: Text) => now.text === text || (!now.whole && now.text.startsWith(`${text}\n`));
    const stands = (text: Text) => reads(text) && text.from === now.from && text.to === now.to;
    // A letter made large as the word after it is begun.
    const standsLarge = ({ text, from, to }: Text) => from === now.from && to === now.to && asLong(now, text).toLowerCase() === text.toLowerCase();
    if (other >= 0) {
      // The caret was put elsewhere in the same text, or a look turned on, or what was typed was taken back, and the keys
      // since went on from there: where the caret was then is told by where it is now.
      const since = heard.slice(other + 1), first = ways.length - 1;
      const on = [...new Set([...(runs.at(-1)?.past ?? []), ways[first].text])].reverse().map((text) => {
        for (let many = since.length; many >= 0; many -= 1) {
          const from = now.from - shiftOf(since.slice(0, many));
          const on = from >= 0 && from <= text.length ? waysOf({ text, from, to: from }, since.slice(0, many)) : [];
          if (on.length > many && (many ? stands(on[many]) || standsLarge(on[many]) : reads(on[0]))) return on;
        }
        return null;
      }).find(Boolean);
      const many = Math.max(done, other + 1 + ((on ?? []).length || 1) - 1);
      if (!on && more) return false;
      if (!on) {
        // It reads otherwise: more may have been changed than was looked at.
        const own = without(now, since);
        takes(Math.max(many, other + 1 + own.keys), own.keys >= many - other - 1);
        lost();
        begins(now, own.keys >= many - other - 1 ? own.text : now.text);
        return true;
      }
      didAll(ways, first);
      did(ways[first].text, on[0].text, taken + other + 1);
      didAll(on, on.length - 1, taken + other + 1);
      takes(other + on.length);
      const { text: read, made } = on.at(-1)!, text = asLong(now, read);
      did(read, text, taken);
      seen = { ...now, text, made };
      return true;
    }
    let many = lastOf(ways, stands);
    if (many < 0) many = lastOf(ways, reads);
    const made = many < 0;
    if (made && more) return false;
    if (made) many = Math.min(done, ways.length - 1);
    const text = asLong(now, ways[many].text), own = made ? stepOf(ways[many].text, text) : null;
    // More than an engine makes of a word itself, or a key that went past the text: another paragraph's words came in with it.
    if (own && (many < done || own[1] > mostOwn || own[2].length > mostOwn)) {
      takes(done, false);
      lost();
      begins(now);
      return true;
    }
    didAll(ways, many);
    if (made) did(ways[many].text, text, taken + many);
    takes(many, !made);
    seen = { ...now, text, made: ways[many].made };
    if (now.from > text.length) return (lost(), begins(null), true);
    // The lines above stay as they are from here on.
    if (!now.whole && linesOf(text) > mostLines && text.slice(0, now.from).includes("\n") && !keys.length) begins(null);
    return true;
  };

  let looking: Promise<void> | null = null, again = false, later = 0, first = 0;
  /** Asks the engine once the keys rest, and at most this long after the first since it was asked: each look is a part of a drawing. */
  const looksSoon = () => {
    if (!seen || !sure || keys.some(({ does }) => does === "other")) return looks();
    window.clearTimeout(later);
    first ||= Date.now();
    later = window.setTimeout(looks, Math.max(0, Math.min(restsAfter, first + looksMost - Date.now())));
  };
  const looks = (): void => {
    window.clearTimeout(later);
    if (looking) return void (again = true);
    first = 0;
    let asked = 0, before = 0;
    const wasClean = clean(), asks = () => void ([asked, before] = [keys.length, pictures]);
    asks();
    const lines = seen ? linesOf(seen.text) + keys.filter((key) => key.does === "enter").length : 1;
    const answer = Promise.race([engine!.look(seen, lines, asks), new Promise<undefined>((late) => window.setTimeout(late, answersIn))]).catch(() => undefined);
    looking = answer.then(async (now) => {
      if (now !== undefined && told(now, asked, before, wasClean)) tells();
      else if (keys.length) again = true;
      // What waits behind a paste is the engine's once that is done.
      if (keys.some((key) => key.does === "other")) (await settled(), await drawn(), await drawn(), (again = true));
      else if (!seen && now?.now) again = true;
    }).finally(() => {
      looking = null;
      if (stops.signal.aborted) return;
      if (again) ((again = false), looks());
      else if (keys.length) looksSoon();
    });
  };
  const hears = (key: Omit<Key, "before">) => {
    counts();
    keys.push({ ...key, before: pictures });
    if (key.does === "other") return;
    tells();
    // Which way a key takes the caret is the engine's to say, in words written from the right.
    if (key.does === "left" || key.does === "right") looks();
    else looksSoon();
  };

  const other = (may = true) => {
    const last = keys.at(-1);
    if (last?.does === "other") [last.may, last.before] = [last.may || may, pictures];
    else hears({ does: "other", may });
    counts();
    looks();
  };
  const heard = (event: Event) => {
    // A press the package kept back a moment comes to the engine from the page.
    if (inStage(event.target) && event instanceof PointerEvent) return other(false);
    if (!inStage(event.target)) return event.isTrusted && !/^(?:composition|input)/u.test(event.type) ? other() : undefined;
    if (!event.isTrusted) gives();
    if (held() && event.isTrusted) return other();
    // Asked before the engine hears it, where what the text reads isn't known: it tells of it as it was.
    if (!seen) looks();
    if (event instanceof KeyboardEvent) {
      // One that ends what is being made comes from the package once that is done.
      const key = imeComposing(event) ? undefined : keyOf(event, event.target instanceof HTMLCanvasElement);
      return key?.does === "other" ? other(key.may) : key && hears(key);
    }
    if (event instanceof CompositionEvent) {
      const done = event.type === "compositionend";
      if (engine?.making) {
        // Begun, nothing is made yet.
        if (event.type !== "compositionstart") hears({ does: "makes", puts: event.data, done });
      } else if (!done) {
        making = event.data;
        return tells();
      } else {
        making = "";
        if (event.data) hears({ does: "puts", puts: event.data });
        else tells();
      }
      return;
    }
    if (event instanceof InputEvent && event.type === "input") {
      if (event.inputType === "insertText" && !imeComposing(event)) return event.data ? hears({ does: "puts", puts: event.data }) : undefined;
      return /omposition/u.test(event.inputType) ? undefined : other();
    }
    if (event.isTrusted) other();
  };

  /**
   * A save asked for: how many of the keys the engine had taken by then, as it last told or by the picture, whether any of
   * those not told of yet did what isn't known, and whether what a page before typed had gone in.
   */
  type Asked = { has: number; unknown: boolean; went: boolean };
  let asks: Asked[] = [], went = false, nth = 0;
  const handed = new Map<number, Asked>();
  return {
    takes: (one) => void (hand = one),
    knows: async () => {
      if (!engine || stops.signal.aborted) return;
      // Gone there by what the page did.
      other(false);
      for (const until = Date.now() + knownIn; keys.length && Date.now() < until;) await Promise.race([looking, new Promise((done) => window.setTimeout(done, looking ? knownIn : 20))]);
    },
    puts: (words) => (gives(), hears({ does: "puts", puts: words })),
    went: (all) => all && tells(),
    again: async (made) => {
      engine = made;
      // What went in is a change as any other is, which is saved.
      await putAgain(user, file(), made.reads, made.does, made.holds);
      went = true;
    },
    watch: async () => {
      if (stops.signal.aborted || !engine) return;
      for (const kind of ["keydown", "input", "compositionstart", "compositionupdate", "compositionend", "pointerdown", "pointerup", "paste", "cut", "drop"]) {
        window.addEventListener(kind, heard, { capture: true, signal: stops.signal });
      }
      heldTypedTo(tells);
      looks();
    },
    asked: async (saves) => {
      const by = keys.filter((key) => key.before < pictures);
      asks.push({ has: taken + by.length, unknown: by.some(({ does }) => does === "other"), went });
      const saved = await saves();
      if (saved === false) asks.pop();
      return saved;
    },
    handed: () => {
      const one = asks.shift() ?? handed.get(nth);
      if (one) handed.set((nth += 1), one);
      return nth;
    },
    saved: (nth) => {
      const { has, unknown, went } = handed.get(nth) ?? { has: 0, unknown: false, went: false };
      for (const one of handed.keys()) if (one < nth) handed.delete(one);
      if (went) down.kept();
      if (has <= keptTo) return;
      keptTo = has;
      // It has what isn't known here yet: nothing told of before says what it reads.
      if (unknown && taken < has) (lost(), (seen = null), looks());
      tells();
    },
    // The file has what the engine told of. Of keys it hasn't, what is put down may be all there is: it stays then, and as
    // the file opens again only what isn't there of it goes in.
    beside: () => [...(keys.length || making || held() ? [] : down.beside()), ...(hand?.beside() ?? [])],
    back: (now) => {
      if (back === now) return;
      back = now;
      tells();
    },
    stop: (copied) => {
      stops.abort();
      heldTypedTo(() => undefined);
      if (copied) down.now([], hand?.told());
      down.stop(copied);
    },
  };
}
