// The object chosen in a document — a picture, a chart, a shape —, as the paragraph it stands in tells of it: the
// engine's own list of objects has the body's alone, and not those of a page's head or foot, a text box or a note.

import type { Chosen, Spot } from "../chosenCells";

type Asked = { execute: (command: string, params?: object) => Promise<unknown> };
type Run = { len: number; props?: { link?: string } };
export type Paragraph = { text?: string; props?: { style?: string; outlineLevel?: number }; runs?: Run[]; objects?: Told[] };
/** An object as the engine tells it: a chart's and a shape's place in the text as a picture's, a shape's words for one who can't see it with that. */
type Told = { type?: string; w?: number; h?: number; alt?: string; crop?: number[]; float?: { wrap?: string; alt?: { text?: string } } };

const kinds: Record<string, "picture" | "chart" | "shape"> = { image: "picture", graphic: "chart" };
export type WordObject = {
  /** "chart" is a diagram too, and "shape" a text box or a group of shapes. */
  kind: "picture" | "chart" | "shape";
  /** Its size in points, how the text goes round it, its words for one who can't see it, and what is cropped of its sides, of 1. */
  width: number;
  height: number;
  wrap: string;
  alt: string;
  crop: [left: number, top: number, right: number, bottom: number];
  /** The link it is in, from where to where. */
  link: { address: string; words: Chosen } | null;
};

/** The character that stands for an object in its paragraph, and its bytes, which the engine counts in. */
const mark = "\uFFFC";
const markLength = 3;

/** The link after a place in a paragraph, and with `before` one that ends at it, from where to where. */
export function linkAt(paragraph: Paragraph | undefined, at: Spot, before = false): WordObject["link"] {
  let end = 0;
  const run = paragraph?.runs?.find(({ len, props }) => (end += len) > at.off || (before && end === at.off && props?.link));
  const address = run?.props?.link;
  return run && address ? { address, words: { anchor: { ...at, off: end - run.len }, focus: { ...at, off: end } } } : null;
}

/** What is chosen where it is one object and nothing else, null where it isn't. */
export async function objectChosen(control: Asked, { anchor, focus }: Chosen): Promise<WordObject | null> {
  const { path, story } = focus;
  if (JSON.stringify([anchor.path, anchor.story]) !== JSON.stringify([path, story]) || Math.abs(anchor.off - focus.off) !== markLength) return null;
  const { paragraph } = ((await control.execute("document.paragraph", { path, story }).catch(() => null)) ?? {}) as { paragraph?: Paragraph };
  const from = Math.min(anchor.off, focus.off);
  let at = -markLength;
  const n = (paragraph?.text ?? "").split(mark).slice(0, -1).findIndex((words) => (at += markLength + new TextEncoder().encode(words).length) === from);
  // A note's number, a date and an end of a bookmark stand in the text by the same character, with no place on the page of their own.
  const { type = "", w = 0, h = 0, alt, crop: [left = 0, top = 0, right = 0, bottom = 0] = [], float } = paragraph?.objects?.[n] ?? {};
  if (!float) return null;
  return {
    kind: kinds[type] ?? "shape", width: w, height: h, wrap: float.wrap ?? "inline", alt: alt ?? float.alt?.text ?? "", crop: [left, top, right, bottom],
    link: linkAt(paragraph, { path, story, off: from }),
  };
}

/** The same, asked by one that doesn't know what is chosen. */
export async function objectNow(control: Asked): Promise<WordObject | null> {
  const at = (await control.execute("document.selection").catch(() => null)) as Chosen | null;
  return at && objectChosen(control, at);
}
