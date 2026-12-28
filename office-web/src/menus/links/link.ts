// A link of the file a person pressed in its editor, as each kind's reading of it (word.ts, sheet.ts, slide.ts) tells it
// for its box (usePressedLinks.ts): where it leads, where it stands on the screen, and what can be done with it.
import { linkIcons } from "@leafen/shared-web/linkBox";
import { leadsOut } from "../../mayDraw";
import type { Control } from "../context/place";
import type { Doing } from "../types";

/** A press on an engine's canvas, in the page's points. */
export type At = { canvas: HTMLCanvasElement; x: number; y: number };
export type LinkHere = {
  words: string;
  icon: string;
  /** An address mayDraw.ts lets a page open. */
  href?: string;
  /** What goes there, for a place in the file. */
  go?: () => unknown;
  /** What is copied and changed of it: null for a place in the file, which has no address. */
  address: string | null;
  /** The line of its words pressed, on the screen. */
  at: DOMRect;
  /** How far in from their start the box stands. */
  from: number;
  /** Tells where that line is as it moves, null once out of sight, till the answer stops it. Without it, what may move it closes the box. */
  follow?: (told: (at: DOMRect | null) => void) => () => void;
  /** Chooses all of its words, for what is changed of them; undefined where they are chosen by the press. */
  choose?: () => Promise<unknown>;
  /** Whether it is a link of the kind the link box changes. */
  edits: boolean;
  /** Takes it away and leaves its words; undefined where that can't be done without changing them. */
  remove?: (doing: Doing) => Promise<unknown>;
};
export type LinkAt = (control: Control, press: At) => Promise<LinkHere | null>;

/** What the box shows of an address a file links to: opened where a page may, and its words alone where not. */
export function addressShown(address: string): Pick<LinkHere, "words" | "icon" | "href" | "address"> {
  const way = leadsOut(address);
  return { words: way === "mail" ? address.replace(/^\s*mailto:/iu, "") : address, icon: linkIcons[way ?? "web"], ...(way ? { href: address } : {}), address };
}

export const framesPass = async (n: number) => {
  for (let left = n; left > 0; left--) await new Promise((next) => requestAnimationFrame(next));
};
export const holds = ({ left, top, right, bottom }: DOMRect, { x, y }: At, by = 2) => x >= left - by && x <= right + by && y >= top - by && y <= bottom + by;
