// Where a presentation's engine has what is typed, for typedLooks.ts: the whole text of the shape or the table's cell the
// caret is in. Its notes are written in a box of their own beside it, and aren't told of here.
import type { Control } from "./engineCalls";
import { plainly } from "./typedAfter";
import type { Looked, TextOf } from "./typedLooks";

/** A place in a text: its paragraph, and the letters before it there. */
type Place = [paragraph: number, letter: number];
type Words = { shape: number; cell?: [number, number] | null; notes?: boolean; anchor: Place; caret: Place };
type At = { slide: number; shape: number; cell: [number, number] | null };
type Paragraphs = { runs?: { text?: string }[] }[];
type Cells = { kind?: { rows?: { cells?: { text?: { paragraphs?: Paragraphs } }[] }[] } };

/** What the engine names a slide's texts by: its shapes', its tables' cells', its notes'. */
const texts = new Set(["text", "cells", "notes"]);
/** Every text in what the engine tells of a slide, `is` whether this is one. */
const textsIn = (told: unknown, is = false): string[] => (typeof told === "string" ? (is ? [told] : []) : Array.isArray(told) ? told.flatMap((one) => textsIn(one, is))
  : told && typeof told === "object" ? Object.entries(told).flatMap(([name, value]) => textsIn(value, texts.has(name))) : []);

export function typedOnSlide(control: Pick<Control, "execute">): TextOf {
  const ask = <T>(command: string, parameters: object = {}) => control.execute(command, parameters).then((is) => is as T | null, () => null);
  const chosen = () => ask<{ selection?: { slide?: number; text?: Words | null } }>("document.inspect");
  /** How many of the text's own units a place is in: the engine counts letters, not the halves some are kept in. */
  const unitsTo = (text: string, [paragraph, letter]: Place) =>
    text.split("\n").slice(0, paragraph).reduce((all, line) => all + line.length + 1, 0) + [...(text.split("\n")[paragraph] ?? "")].slice(0, letter).join("").length;
  const placeOf = (text: string, unit: number): Place => ((lines) => [lines.length - 1, [...lines.at(-1)!].length] satisfies Place)(text.slice(0, unit).split("\n"));
  const reads = async ({ slide, shape, cell }: At): Promise<string | null> => {
    const [, read] = await Promise.all([ask("slide.go", { index: slide }), cell ? ask<{ shape?: Cells }>("shape.inspect", { id: shape }) : ask<{ text?: string }>("text.get", { id: shape })]);
    if (!read || !cell) return (read as { text?: string } | null)?.text ?? null;
    const paragraphs = (read as { shape?: Cells }).shape?.kind?.rows?.[cell[0]]?.cells?.[cell[1]]?.text?.paragraphs;
    return paragraphs?.map(({ runs = [] }) => runs.map((run) => run.text ?? "").join("")).join("\n") ?? null;
  };
  return {
    making: true,
    look: async (over): Promise<Looked> => {
      const last = over?.at as At | undefined;
      // The text being written in, asked for at once with where; and the one that was, where it is of the slide shown.
      const [is, read, before] = await Promise.all([chosen(), ask<{ text?: string }>("text.get"), last && !last.cell ? ask<{ text?: string }>("text.get", { id: last.shape }) : null]);
      const { slide = 0, text: words } = is?.selection ?? {}, text = read?.text, was = last?.slide === slide ? before?.text : undefined;
      if (!words || words.notes || text === undefined) return { now: null, was };
      const at: At = { slide, shape: words.shape, cell: words.cell ?? null }, ends = [words.anchor, words.caret].map((place) => unitsTo(text, place));
      return { now: { at, name: JSON.stringify(at), text, from: Math.min(...ends), to: Math.max(...ends), whole: true }, was };
    },
    holds: async (words) => {
      const { slides = [] } = (await ask<{ slides?: unknown[] }>("document.inspect")) ?? {}, wanted = plainly(words);
      for (let index = 0; index < slides.length; index += 1) if (textsIn(await ask("slide.inspect", { index })).some((text) => plainly(text).includes(wanted))) return true;
      return false;
    },
    reads: (at) => reads(at as At),
    does: async (place, _, [from, gone, put]) => {
      const at = place as At, [is, text] = [await chosen(), await reads(at)];
      if (text === null) return false;
      const calls: [string, object][] = [
        ["text.edit", { id: at.shape, ...(at.cell ? { cell: at.cell } : {}) }], ["text.select", { anchor: placeOf(text, from), caret: placeOf(text, from + gone) }],
        ...(gone ? [["text.delete", {}] as [string, object]] : []), ...(put ? [["text.insert", { text: put }] as [string, object]] : []),
        // Shown as it opened.
        ["text.exit", {}], ["edit.deselect", {}], ["slide.go", { index: is?.selection?.slide ?? 0 }],
      ];
      const done = await Promise.allSettled(calls.map(([command, parameters]) => control.execute(command, parameters)));
      return done.slice(0, -3).every(({ status }) => status === "fulfilled");
    },
  };
}
