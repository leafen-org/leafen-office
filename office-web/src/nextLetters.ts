// The look turned on for what is written next, in a presentation. With only a caret, its engine gives a look to the word
// the caret is in, and to a paragraph with nothing in it. Anywhere else — at the end of a word, in a title nothing was
// ever written in, between two Korean letters — ⌘B, a size, a font or a colour did nothing, and what was written went on
// as it was. There the look is held here, and given to the first letters written: they have it as soon as the engine has
// them, one put together of several keys as it ends, and what comes after goes on in theirs. Whatever is typed meanwhile
// waits (held.ts), so nothing overtakes it. Till then the toolbar shows the look as on, on the next line too where Enter
// comes first; another key, a paste or a press on the slide lets go of it, and an undo takes only it back.
import { fieldEnter, imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { endLetter, letterInDocument } from "./composing";
import type { Call, Control } from "./engineCalls";
import { keysWait, tellPaste } from "./held";
import { typesBeside } from "./menus/itsBox";
import { pressed } from "./menus/keys";

type Place = [paragraph: number, letter: number];
/** Where words are being written: a shape's text, a table's cell, a slide's notes. */
type Words = { anchor: Place; caret: Place; cell?: Place | null; notes?: boolean; shape: number };
type Look = Record<string, unknown>;
type Paragraphs = { runs?: { text?: string }[] }[];
/** One look held: what has the engine give it, and what of the engine's own answer it changes. */
type Held = { call: Call; shows: Look };

const toggles: Record<string, string> = {
  "format.bold": "bold", "format.italic": "italic", "format.underline": "underline", "format.strikethrough": "strike",
  "format.superscript": "superscript", "format.subscript": "subscript",
};
const looks = new Set([...Object.keys(toggles), "format.font", "format.size", "format.grow", "format.shrink", "format.color", "format.highlight", "format.spacing"]);
/** The keys that do so, which the engine would take itself. */
const keysOf: [keys: string, command: string][] = [
  ["Mod+B", "format.bold"], ["Mod+I", "format.italic"], ["Mod+U", "format.underline"], ["Mod+Shift+X", "format.strikethrough"],
  ["Mod+Shift+=", "format.superscript"], ["Mod+=", "format.subscript"], ["Mod+Shift+.", "format.grow"], ["Mod+Shift+,", "format.shrink"],
];

/** The sizes the engine goes by, a step up or down; past them by eights, and under them by ones. */
const sizes = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96];
const larger = (size: number) => sizes.find((one) => one > size) ?? (Math.floor(size / 8) + 1) * 8;
const smaller = (size: number) => (size > 96 ? Math.max(96, (Math.ceil(size / 8) - 1) * 8) : sizes.filter((one) => one < size).at(-1) ?? Math.max(1, size - 1));

/** What a command asks for where the look is `now`: which look of the letters it is, and that. */
function held(command: string, params: Look, now: Look): [name: string, held: Held] {
  const name = toggles[command];
  if (name) {
    const on = typeof params.on === "boolean" ? params.on : !now[name];
    const raised = name === "superscript" || name === "subscript";
    return [raised ? "raised" : name, { call: [command, { ...params, on }], shows: { ...(raised ? { superscript: false, subscript: false } : {}), [name]: on } }];
  }
  if (command === "format.grow" || command === "format.shrink" || command === "format.size") {
    const from = Number(now.size) || 18;
    const size = command === "format.size" ? params.size : command === "format.grow" ? larger(from) : smaller(from);
    return ["size", { call: ["format.size", { size }], shows: { size } }];
  }
  return [command, { call: [command, params], shows: command === "format.font" ? { font: params.family } : {} }];
}

/** A letter the engine takes for a word's, on both sides of the caret: not Korean, Chinese or Japanese ones. */
const inWord = /^(?![\p{sc=Hangul}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}])[\p{L}\p{N}'’-]$/u;
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
const letters = (text: string) => [...text].length;
const modifiers = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Fn"]);
/** Answered for a key that is the engine's to take. */
const its = Symbol("the engine's");
/** How often the engine is asked whether it has the letters written: it takes them in the drawing after it is told of them. */
const tries = 12;

/** What hears a paste: from before the engine's package does (its pasting.js), which lets nobody after it have one. */
let pasted: (event: Event) => unknown = () => undefined;
if (typeof window !== "undefined") window.addEventListener("paste", (event) => pasted(event), true);
/** The commands that put something in or take something out where the caret is, or bring back what was, and leave it past that. */
const puts = /^(?:edit\.(?:paste|pasteText|cut|delete|undo|redo)|insert\.)/u;

export type NextLetters = Control & {
  /** Hears the keys that turn a look on, telling `turned` once one is, and the letters; answers how to stop. */
  watch: (turned?: () => void) => () => void;
  /** Lets go of the look held, as an undo does first: whether there was one. */
  lets: () => boolean;
};

/** `seen` answers what the engine's window shows; `giving` is told of the commands that give letters just written their look, one undo with them. */
export function nextLetters(engine: Control, seen: () => Promise<unknown>, giving: (calls: Call[]) => void = () => undefined): NextLetters {
  const on = new Map<string, Held>();
  /** Where the look is held for, the caret. */
  let at: Words | null = null;
  /** The engine is being asked, or given the look, one after another: where the caret is meanwhile says nothing. */
  let busy = 0, line: Promise<unknown> = Promise.resolve();
  const letGo = () => (on.clear(), void (at = null));
  const ask = async <T>(command: string, params: object = {}) => (await engine.execute(command, params).catch(() => null)) as T | null;
  const wordsNow = async () => (await ask<{ selection?: { text?: Words | null } }>("document.inspect"))?.selection?.text ?? null;
  const work = <T>(thing: () => Promise<T>) => {
    busy += 1;
    const done = line.then(thing).finally(() => void (busy -= 1));
    line = done.catch(() => undefined);
    return keysWait(done);
  };
  const shown = (state: Look): Look => Object.assign({}, state, ...[...on.values()].map(({ shows }) => shows));

  const paragraphs = async ({ cell, notes, shape }: Words): Promise<Paragraphs | null> => {
    if (notes) return (await ask<{ notesBody?: { paragraphs?: Paragraphs } }>("slide.inspect"))?.notesBody?.paragraphs ?? null;
    type Shape = { text?: { paragraphs?: Paragraphs } | null; kind?: { rows?: { cells?: { text?: { paragraphs?: Paragraphs } }[] }[] } };
    const { shape: read } = (await ask<{ shape?: Shape }>("shape.inspect", { id: shape })) ?? {};
    return (cell ? read?.kind?.rows?.[cell[0]]?.cells?.[cell[1]]?.text : read?.text)?.paragraphs ?? null;
  };

  /** The words the keys go to, chosen or with the caret in them: none in a box of the engine's, as the one under the slide its notes are written in. */
  const wordsTyped = async () => {
    const [words, now] = await Promise.all([wordsNow(), seen().catch(() => null) as Promise<{ dialog?: unknown; canvasRect?: Parameters<typeof typesBeside>[0] } | null>]);
    return words && !now?.dialog && (words.notes || !typesBeside(now?.canvasRect)) ? words : null;
  };

  /** Turns a look on where the caret is: held, or the engine's own to give. */
  const turnOn = async (command: string, params: Look, byKey = false) => {
    // Asked first, so that the engine has what was typed right before it once it says where the caret is.
    await ask("format.state");
    const [words, state] = await Promise.all([wordsTyped(), ask<Look>("format.state")]);
    if (!same(words, at)) letGo();
    if (byKey && !words) return its;
    if (!words || !state || !same(words.anchor, words.caret)) return engine.execute(command, params);
    // Not where a look is held already: that is for the same letters.
    if (!on.size) {
      const [paragraph, letter] = words.caret;
      const before = await paragraphs(words), text = before?.[paragraph]?.runs?.map((run) => run.text ?? "").join("");
      const read = [...(text ?? "")], [left = "", right = ""] = [read[letter - 1], read[letter]];
      if (text === "" || (inWord.test(left) && inWord.test(right))) {
        const answer = await engine.execute(command, params);
        if (!same(before, await paragraphs(words))) return answer;
      }
    }
    const [name, look] = held(command, params, shown(state));
    const isSo = !params.style && command !== "format.font" && Object.keys(look.shows).length > 0 && Object.entries(look.shows).every(([key, value]) => (state?.[key] ?? false) === value);
    if (isSo) on.delete(name);
    else on.set(name, look);
    at = on.size ? words : null;
    return null;
  };

  /** Gives the look held to so many letters just written where it is held for. */
  const give = async (count: number) => {
    const from = at, calls = [...on.values()].map(({ call }) => call);
    if (!from || !count) return;
    const end: Place = [from.caret[0], from.caret[1] + count];
    for (let left = tries; left > 0; left--) {
      const now = await wordsNow();
      if (same(now, from)) continue;
      if (same(now, { ...from, anchor: end, caret: end })) {
        // All in one drawing: what is chosen for it is never seen, and nothing typed comes in between.
        const all: Call[] = [["text.select", { anchor: from.caret, caret: end }], ...calls, ["text.select", { anchor: end, caret: end }]];
        giving(all);
        await Promise.all(all.map(([command, params]) => engine.execute(command, params))).catch(() => undefined);
      }
      break;
    }
    letGo();
  };
  /** Holds the look for the line Enter goes on to, once the engine is there; anywhere else it is let go of. */
  const goOn = async () => {
    const from = at, inText = (words: Words) => ({ ...words, anchor: 0, caret: 0 });
    for (let left = tries; from && left > 0; left--) {
      const now = await wordsNow();
      if (same(now, from)) continue;
      if (now && same(now.anchor, now.caret) && same(inText(now), inText(from))) at = now;
      else letGo();
      break;
    }
  };
  const wrote = (text: string | null) => (text && at ? void work(() => give(letters(text))) : undefined);

  /** Choices of words asked of the engine and not answered yet, the last of them of some: a look asked meanwhile is theirs, and goes in its turn. */
  let choosing = 0, some = false;
  const execute: Control["execute"] = async (command, params = {}) => {
    if (looks.has(command)) return choosing && some ? engine.execute(command, params) : work(() => turnOn(command, params as Look));
    if (command === "text.select") {
      const { anchor, caret } = params as Partial<Words>;
      [choosing, some] = [choosing + 1, !same(anchor, caret)];
      return engine.execute(command, params).finally(() => void (choosing -= 1));
    }
    if (command === "format.clear" || puts.test(command)) letGo();
    const answer = await engine.execute(command, params);
    if (!on.size) return answer;
    if (command === "format.state") return answer && shown(answer as Look);
    if (busy) return answer;
    // The caret gone elsewhere, by whatever took it there.
    if (command === "document.inspect" && !letterInDocument() && !same((answer as { selection?: { text?: unknown } } | null)?.selection?.text, at)) letGo();
    if (command === "text.insert") await work(() => give(letters((params as { text?: string }).text ?? "")));
    return answer;
  };

  const watch: NextLetters["watch"] = (turned = () => undefined) => {
    const inStage = (event: Event) => event.target instanceof Element && event.target.matches(".office-stage > input, .office-stage canvas");
    const given = new WeakSet<Event>();
    const keyed = (event: KeyboardEvent) => {
      if (!inStage(event) || given.has(event) || modifiers.has(event.key)) return;
      const letter = imeComposing(event) || (event.key.length === 1 && !event.metaKey && !event.ctrlKey);
      // By where the keys are: one kept till the editor was there is told to its canvas (shared-web editorTakes.js).
      const command = document.activeElement instanceof HTMLInputElement && keysOf.find(([keys]) => pressed(keys, event))?.[1];
      const undoes = on.size > 0 && pressed("Mod+Z", event);
      if (command || undoes) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (undoes) return (letGo(), turned());
        const { target } = event;
        // A letter being put together is the look's before this one, and has it first; but one put together as a key that
        // waited (held.ts) has its turn came after it, and is let go on.
        void keysWait((event.isTrusted ? endLetter() : Promise.resolve(false)).then(() => work(async () => {
          if ((await turnOn(command as string, {}, true)) !== its) return;
          // In a box of the engine's the keys are its own.
          for (const type of ["keydown", "keyup"]) {
            const again = new KeyboardEvent(type, event);
            given.add(again);
            tellPaste(target, again);
          }
        }))).finally(turned);
      } else if (on.size > 0 && fieldEnter(event) && !event.metaKey && !event.ctrlKey && !event.altKey) void work(goOn).finally(turned);
      else if (!letter && !event.metaKey && !event.ctrlKey) letGo();
    };
    const written = (event: Event) => inStage(event) && !imeComposing(event as InputEvent) && wrote((event as InputEvent).data);
    const ended = (event: CompositionEvent) => inStage(event) && wrote(event.data);
    const pressedOn = (event: PointerEvent) => event.target instanceof HTMLCanvasElement && inStage(event) && letGo();
    window.addEventListener("keydown", keyed, true);
    window.addEventListener("pointerdown", pressedOn, true);
    pasted = (event) => inStage(event) && letGo();
    window.addEventListener("input", written);
    window.addEventListener("compositionend", ended);
    return () => {
      window.removeEventListener("keydown", keyed, true);
      window.removeEventListener("pointerdown", pressedOn, true);
      pasted = () => undefined;
      window.removeEventListener("input", written);
      window.removeEventListener("compositionend", ended);
    };
  };
  return { execute, watch, lets: () => on.size > 0 && (letGo(), true) };
}
