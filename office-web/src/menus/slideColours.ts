// A presentation's colours as its engine tells them — a colour of its own, or one of the theme's slots made lighter or
// darker — as the toolbar shows them, and as the engine's commands take them back.
import { fileTheme } from "./fileTheme";

export type Colour = { base: { kind: string; slot?: string; rgb?: { r: number; g: number; b: number; a?: number } }; mods?: { op: string; val: number }[] };

/** The theme's slots in the file's order (fileTheme.ts), and what a slide calls its ground and its text by. */
const slots = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];
const calls: Record<string, string> = { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" };

const partsOf = (hex: string) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const hexOf = (parts: number[]) => parts.map((part) => Math.round(255 * Math.min(1, Math.max(0, part))).toString(16).padStart(2, "0")).join("").toUpperCase();
const linear = (part: number) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
const shown = (light: number) => (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);

/** The same colour with another lightness, given the one it has. */
function lit(parts: number[], next: (light: number) => number): number[] {
  const [most, least] = [Math.max(...parts), Math.min(...parts)], light = (most + least) / 2, span = most - least;
  const to = Math.min(1, Math.max(0, next(light)));
  if (!span) return parts.map(() => to);
  const wide = (span / (1 - Math.abs(2 * light - 1))) * (1 - Math.abs(2 * to - 1));
  return parts.map((part) => to + ((part - light) / span) * wide);
}
/** What a file's words for a colour made another do to it, each by so many hundred thousandths; the rest leave it as it is. */
const made: Record<string, (parts: number[], by: number) => number[]> = {
  lumMod: (parts, by) => lit(parts, (light) => light * by),
  lumOff: (parts, by) => lit(parts, (light) => light + by),
  tint: (parts, by) => parts.map((part) => shown(linear(part) * by + 1 - by)),
  shade: (parts, by) => parts.map((part) => shown(linear(part) * by)),
};

/** A colour as RRGGBB; null where it can't be told. */
export function colourShown(colour: Colour | null | undefined): string | null {
  if (!colour) return null;
  const { kind, slot = "", rgb } = colour.base;
  const base = rgb ? hexOf([rgb.r, rgb.g, rgb.b].map((part) => part / 255)) : kind === "scheme" ? fileTheme()?.colours[slots.indexOf(calls[slot] ?? slot)] : undefined;
  if (!base) return null;
  return hexOf((colour.mods ?? []).reduce((parts, { op, val }) => made[op]?.(parts, val / 100_000) ?? parts, partsOf(base)));
}

/** The same colour as a command takes it: a theme's stays the theme's. */
export function colourGiven(colour: Colour): unknown {
  const { slot, rgb } = colour.base;
  if (slot) return { scheme: slot, ...Object.fromEntries((colour.mods ?? []).map(({ op, val }) => [op, val])) };
  if (!rgb) return colourShown(colour) ?? "tx1";
  const { r, g, b, a = 255 } = rgb;
  return `#${[r, g, b, ...(a < 255 ? [a] : [])].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}
