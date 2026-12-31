// Where a document's engine has what is typed, for typedLooks.ts: the paragraph the caret is in, of the text, a table's
// cell, a header, a note or a box, and those an Enter made after it.
import type { Control } from "./engineCalls";
import { plainly, standing } from "./typedAfter";
import type { Looked, Seen, TextOf } from "./typedLooks";

/** A place as the engine names it: `off` bytes into its paragraph. */
type Pos = { story: unknown; path: number[]; off: number };
/** Paragraphs one after another, `from` their number in what they stand in. */
type At = { story: unknown; head: number[]; from: number };
type Read = { paragraph?: { text?: string } } | null;

const letters = new TextEncoder(), words = new TextDecoder();
/** How many of the text's own units so many bytes of it are. */
const unitsIn = (text: string, bytes: number) => words.decode(letters.encode(text).slice(0, bytes)).length;
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
/** How often where the caret went is asked for again, on a computer slower than who types. */
const most = 6;
/** How many of a document's headers, footers, notes and boxes are asked for at a time. */
const partsAtOnce = 32;

export function typedInDocument(control: Pick<Control, "execute">): TextOf {
  const paragraph = ({ story, head, from }: At, line: number) =>
    (control.execute("document.paragraph", { story, path: [...head, from + line] }) as Promise<Read>).then((read) => read?.paragraph?.text ?? null, () => null);
  const paragraphs = (at: At, lines: number) => Promise.all(Array.from({ length: lines }, (_, line) => paragraph(at, line)));
  const chosen = () => control.execute("document.selection", {}).then((is) => is as { anchor?: Pos; focus?: Pos } | null, () => null);
  const atOf = ({ story, path }: Pos): At => ({ story, head: path.slice(0, -1), from: path.at(-1)! });
  /** What was read, with what is chosen in it: null where that isn't in it, or it isn't all there. */
  const seenIn = (at: At, read: (string | null)[], { anchor, focus }: { anchor?: Pos; focus?: Pos }): Seen | null => {
    const is = read.indexOf(null) < 0 ? (read as string[]) : (read as string[]).slice(0, read.indexOf(null)), ends = [anchor, focus].map((pos) => {
      const line = pos && same(pos.story, at.story) && same(pos.path.slice(0, -1), at.head) ? pos.path.at(-1)! - at.from : -1;
      return line < 0 || line >= is.length ? -1 : is.slice(0, line).reduce((all, text) => all + text.length + 1, 0) + unitsIn(is[line], pos!.off);
    });
    if (ends.some((end) => end < 0)) return null;
    return { at, name: JSON.stringify([at.story, at.head, at.from]), text: is.join("\n"), from: Math.min(...ends), to: Math.max(...ends) };
  };
  return {
    look: async (over, lines, anew): Promise<Looked | undefined> => {
      const [is, read] = await Promise.all([chosen(), over ? paragraphs(over.at as At, lines) : null]);
      const was = read && !read.includes(null) ? read.join("\n") : undefined;
      if (!is?.focus) return { now: null, was };
      const there = over && read && seenIn(over.at as At, read, is);
      if (there) return { now: there };
      // Elsewhere: where it is is known now, and both are asked for at once; again where it went on from there meanwhile.
      for (let last = is.focus, tries = 0; tries < most; tries += 1) {
        anew();
        const at = atOf(last), [now, text] = await Promise.all([chosen(), paragraph(at, 0)]);
        if (!now?.focus || !now.anchor) return { now: null, was };
        const here = seenIn(at, [text], now);
        if (here) return { now: here, was };
        // None that can be read, or words chosen over more than one.
        if (same([now.focus.story, now.focus.path], [last.story, last.path])) return { now: null, was };
        last = now.focus;
      }
      return undefined;
    },
    holds: async (words) => {
      const wanted = plainly(words), textOf = (story: unknown) => (control.execute("document.text", { story }) as Promise<{ text?: string } | null>).then((read) => plainly(read?.text ?? ""));
      // Its headers, footers, notes and boxes are texts of their own, numbered from 1 on: so many with nothing in them are past the last.
      for (let texts = [await textOf("body")], next = 1; ; next += partsAtOnce) {
        if (texts.some((text) => text.includes(wanted))) return true;
        texts = await Promise.all(Array.from({ length: partsAtOnce }, (_, n) => textOf({ part: next + n })));
        if (!texts.some(Boolean)) return false;
      }
    },
    reads: async (at, lines) => ((read) => (read.includes(null) ? null : read.join("\n")))(await paragraphs(at as At, lines)),
    does: async (place, lines, [from, gone, put]) => {
      const at = place as At, [is, read] = await Promise.all([chosen(), paragraphs(at, lines)]);
      if (read.includes(null)) return false;
      const text = read.join("\n"), posOf = (unit: number): Pos => {
        const before = text.slice(0, unit).split("\n");
        return { story: at.story, path: [...at.head, at.from + before.length - 1], off: letters.encode(before.at(-1)).length };
      };
      const calls: [string, object][] = [gone ? ["select.range", { anchor: posOf(from), focus: posOf(from + gone) }] : ["caret.set", { pos: posOf(from) }]];
      if (gone) calls.push(["text.delete", {}]);
      const letter = put.replace(standing, "");
      if (letter) calls.push(["text.insert", { text: letter, paragraphs: true }]);
      // Asked together, they are done in one drawing, the caret back where it was: nothing is seen to go there.
      if (is?.focus) calls.push(["caret.set", { pos: is.focus }]);
      return (await Promise.allSettled(calls.map(([command, parameters]) => control.execute(command, parameters)))).every(({ status }) => status === "fulfilled");
    },
  };
}
