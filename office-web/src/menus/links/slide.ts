// The link pressed on a slide: of the words the caret is put in, or of the object chosen whole. It leads to an address,
// or to another slide. The presentations' engine has no command that takes a link from words: they are put in anew
// without it, and dressed as they were, one undo in all.
import { together, type Call } from "../../engineCalls";
import { t } from "../../i18n";
import { linkIcons } from "@leafen/shared-web/linkBox";
import type { Control } from "../context/place";
import { slideCaretShown } from "../linkPlace";
import type { Doing } from "../types";
import { addressShown, type LinkAt, type LinkHere } from "./link";

type Colour = { base: { kind: string; slot?: string; rgb?: { r: number; g: number; b: number } }; mods?: { op: string; val: number }[] };
type Props = Record<string, unknown> & {
  link?: Link | null; font?: string | null; size?: number | null; bold?: boolean | null; italic?: boolean | null; fill?: { kind: string; color?: Colour } | null;
};
type Link = { action?: { kind: string; url?: string; slide?: number } };
type Run = { text?: string; props?: Props };
type Text = { paragraphs?: { runs?: Run[] }[] } | null;
type Shape = { click?: Link | null; text?: Text; kind?: { rows?: { cells?: { text?: Text }[] }[] } };
type Place = [paragraph: number, letter: number];
type Deck = {
  selection: { slide: number; shapes: number[]; text: { shape: number; notes?: boolean; cell?: [number, number]; anchor: Place; caret: Place } | null };
  slides: { id: number; title?: string }[];
};
type Seen = { canvasScale?: number; slideRect?: number[]; showing?: unknown; window: [number, number] };

const lengthOf = (text = "") => [...text].length;

/** Where a link leads, for its box; null for what is neither an address nor a slide: a programme, a film played. */
function leadsTo(control: Control, link: Link | null | undefined, { slides, selection }: Deck): Pick<LinkHere, "words" | "icon" | "href" | "go" | "address"> | null {
  const { kind = "", url, slide } = link?.action ?? {};
  if (kind === "url") return url ? addressShown(url) : null;
  const last = slides.length - 1;
  const beside: Record<string, number> = { nextSlide: Math.min(selection.slide + 1, last), previousSlide: Math.max(selection.slide - 1, 0), firstSlide: 0, lastSlide: last };
  const index = kind === "slide" ? slides.findIndex(({ id }) => id === slide) : beside[kind] ?? -1;
  if (index < 0) return null;
  return { words: slides[index].title || t("link.slide", { n: index + 1 }), icon: linkIcons.slide, go: () => control.execute("slide.go", { index }), address: null };
}

// What of a run's look the engine's commands put back, and what of it they can't as it was.
const hex = ({ r, g, b }: { r: number; g: number; b: number }) => `#${[r, g, b].map((one) => one.toString(16).padStart(2, "0")).join("")}`;
/** A colour as a command takes it; undefined for one a command can't say. */
function colourOf(colour: Colour | null | undefined): unknown {
  if (!colour) return undefined;
  const { base, mods = [] } = colour;
  if (base.kind === "rgb" && base.rgb && !mods.length) return hex(base.rgb);
  if (base.kind !== "scheme" || !base.slot || mods.some(({ op }) => !/^lum(Mod|Off)$/u.test(op))) return undefined;
  return mods.length ? { scheme: base.slot, ...Object.fromEntries(mods.map(({ op, val }) => [op, val])) } : base.slot;
}
const kept = new Set(["glow", "reflection", "softEdge", "innerShadow", "shadow", "outline", "underlineColor", "fontSym", "kern", "hover"]);
/** The commands that dress plain words as `props` say; null where some of it is of no command. */
export function dressed(props: Props): Call[] | null {
  if (Object.entries(props).some(([name, value]) => kept.has(name) && value !== null)) return null;
  const { bold, italic, underline, strike, baseline, size, font, fontEa, fontCs, fill, highlight, caps, spacing, lang } = props as Props & {
    underline?: string | null; strike?: string | null; baseline?: number | null; fontEa?: string | null; fontCs?: string | null;
    highlight?: Colour | null; caps?: string | null; spacing?: number | null; lang?: string | null;
  };
  const calls: Call[] = [];
  if (fill) {
    const color = fill.kind === "solid" ? colourOf(fill.color) : undefined;
    if (color === undefined) return null;
    calls.push(["format.color", { color }]);
  }
  if (highlight) {
    const color = colourOf(highlight);
    if (color === undefined) return null;
    calls.push(["format.highlight", { color }]);
  }
  if (typeof bold === "boolean") calls.push(["format.bold", { on: bold }]);
  if (typeof italic === "boolean") calls.push(["format.italic", { on: italic }]);
  if (underline) calls.push(["format.underline", underline === "none" ? { on: false } : { on: true, style: underline }]);
  if (strike) calls.push(["format.strikethrough", strike === "none" ? { on: false } : { on: true, double: strike === "double" }]);
  if (baseline) calls.push([baseline > 0 ? "format.superscript" : "format.subscript", { on: true }]);
  if (size) calls.push(["format.size", { size }]);
  if (font || fontEa || fontCs) calls.push(["format.font", { family: font ?? "+mn-lt", ...(fontEa ? { eastAsia: fontEa } : {}), ...(fontCs ? { complexScript: fontCs } : {}) }]);
  if (caps) calls.push(["format.caps", { caps }]);
  if (spacing) calls.push(["format.spacing", { pt: spacing }]);
  if (lang) calls.push(["format.language", { lang }]);
  return calls;
}

/** The words `runs` are, from a letter of their paragraph on, put in anew without their link; undefined where that would change them. */
function withoutLink(paragraph: number, from: number, runs: Run[], caret: Place): LinkHere["remove"] {
  const text = runs.map((run) => run.text ?? "").join("");
  const looks = runs.map((run) => dressed(run.props ?? {}));
  if (looks.includes(null) || /[\n\r\v]/u.test(text)) return undefined;
  const chosen = (start: number, end: number): Call => ["text.select", { anchor: [paragraph, start], caret: [paragraph, end] }];
  let at = from;
  // Words put in over a link's take the link with them; what is pasted over them is plain, and so are the words put in over that.
  const calls: Call[] = [chosen(from, from + lengthOf(text)), ["edit.paste", { html: "<span>x</span>", text: "x" }], chosen(from, from + 1), ["text.insert", { text }],
    ...runs.flatMap((run, n): Call[] => [chosen(at, (at += lengthOf(run.text))), ...looks[n]!]), ["text.select", { anchor: caret, caret }]];
  return ({ run }: Doing) => together({ execute: run }, calls);
}

/** How wide some of a run's words are on the screen, near enough: its engine tells where the caret is alone. */
function widthOf(text: string, props: Props, font: string, size: number): number {
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen || !text) return 0;
  pen.font = `${props.italic ? "italic " : ""}${props.bold ? "bold " : ""}${size}px "${font}", sans-serif`;
  return pen.measureText(text).width;
}

/** The runs of a paragraph of a shape's own words, or of a cell's of its table. */
const runsOf = (shape: Shape | undefined, cell: [number, number] | undefined, paragraph: number): Run[] =>
  (cell ? shape?.kind?.rows?.[cell[0]]?.cells?.[cell[1]]?.text : shape?.text)?.paragraphs?.[paragraph]?.runs ?? [];

export const slideLink: LinkAt = async (control, press) => {
  const [deck, seen] = (await Promise.all([control.execute("document.inspect"), control.uiInspect()])) as [Deck, Seen];
  const { text, shapes } = deck.selection;
  const { canvasScale: scale, slideRect: slide } = seen;
  if (seen.showing || !scale || !slide || (text ? text.notes : shapes.length !== 1)) return null;
  const id = text?.shape ?? shapes[0];
  const { shape, box } = ((await control.execute("shape.inspect", { id }).catch(() => null)) ?? {}) as { shape?: Shape; box?: { x: number; y: number; w: number; h: number } };
  if (!shape || !box) return null;
  if (text && String(text.anchor) !== String(text.caret)) return null;
  const [paragraph, letter] = text?.caret ?? [0, 0];
  const runs = text ? runsOf(shape, text.cell, paragraph) : [];
  const caret = text && (await slideCaretShown(control, scale));
  if (text && !caret) return null;
  // The run pressed: the caret is by the letter nearest the press, on the side of it the press was.
  let end = 0;
  const ends = runs.map((run) => (end += lengthOf(run.text)));
  const after = caret !== null && press.x > caret.left;
  const n = ends.findIndex((one) => (after ? one > letter : one >= letter));
  const link = n < 0 ? null : runs[n].props?.link;
  const same = (one: number) => JSON.stringify(runs[one]?.props?.link?.action) === JSON.stringify(link?.action);
  const on = press.canvas.getBoundingClientRect();
  const { size = 18, font = "" } = ((await control.execute("format.state").catch(() => null)) ?? {}) as { size?: number; font?: string };
  if (link && caret && Math.abs(press.x - caret.left) <= size * scale * 1.5) {
    const leads = leadsTo(control, link, deck);
    if (!leads) return null;
    let [first, last] = [n, n];
    while (first > 0 && same(first - 1)) first--;
    while (last < runs.length - 1 && same(last + 1)) last++;
    const [from, to] = [first ? ends[first - 1] : 0, ends[last]];
    const before = runs.slice(first, n + 1).map(({ text: said = "", props = {} }, m) => {
      const start = first + m ? ends[first + m - 1] : 0;
      return widthOf([...said].slice(0, Math.max(0, letter - start)).join(""), props ?? {}, props?.font ?? font, (props?.size ?? size) * scale);
    }).reduce((sum, one) => sum + one, 0);
    const left = Math.max(on.left + slide[0] + box.x * scale, caret.left - before);
    const remove = withoutLink(paragraph, from, runs.slice(first, last + 1), text!.caret);
    // Put in anew, the words take the place of what is there: only of themselves, as the box came by them.
    const asShown = async () => {
      const [{ selection: { text: now } }, its] = (await Promise.all([control.execute("document.inspect"), control.execute("shape.inspect", { id }).catch(() => null)])) as [Deck, { shape?: Shape } | null];
      return now?.shape === id && String(now.cell) === String(text!.cell) && JSON.stringify(runsOf(its?.shape, now.cell, paragraph)) === JSON.stringify(runs);
    };
    return {
      ...leads, at: new DOMRect(left, caret.head, Math.max(0, caret.left - left), caret.foot - caret.head), from: 0, edits: true,
      choose: () => control.execute("text.select", { anchor: [paragraph, from], caret: [paragraph, to] }),
      remove: remove && (async (doing) => ((await asShown()) ? remove(doing) : undefined)),
    };
  }
  const leads = !text && leadsTo(control, shape.click, deck);
  if (!leads) return null;
  return {
    ...leads, at: new DOMRect(on.left + slide[0] + box.x * scale, on.top + slide[1] + box.y * scale, box.w * scale, box.h * scale), from: 0, edits: true,
    remove: ({ run }) => run("shape.action", { action: "none", ids: [id] }),
  };
};
