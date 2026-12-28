// How a slide of a show comes in after the one before, as the deck's file has it (its transition): the editor's show
// plays all there are, by its engine; a show drawn by the browser — of a deck only read, or published to the web — plays
// those a browser draws alike, a fade, a push, a wipe, a cover and an uncover, and for any other a fade as long, which is
// what a file made with one of the newer ones asks of what doesn't have it. Going back, the slide left goes out the way
// it came in; going on again before it is over, it is over.
const speeds: Record<string, number> = { slow: 1000, med: 750, fast: 500 };
const said = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];

export type Kind = "fade" | "black" | "push" | "wipe" | "cover" | "uncover";
/** A transition: its kind, the way it goes ("l" to the left, "ru" to the right and up), and how long it takes. */
export type Transition = { kind: Kind; way: string; ms: number };

/** A slide's own transition, of its part of the file; null where it has none, and one that only cuts to it. */
export function transitionOf(slide: string): Transition | null {
  // One a newer program added is written with an older one beside it, for those that don't know it.
  const all = [...slide.matchAll(/<p:transition\b([^>]*?)(?:\/>|>([\s\S]*?)<\/p:transition>)/gu)];
  if (!all.length) return null;
  const ms = Number(said(all[0][1], "p14:dur")) || speeds[said(all[0][1], "spd") ?? ""] || speeds.fast;
  let kind: Transition["kind"] | null = null;
  for (const [, , inside = ""] of all) {
    const [, prefix, name, tag = ""] = /^\s*<(\w+):(\w+)\b([^>]*)/u.exec(inside) ?? [];
    if (!name || name === "sndAc" || name === "extLst") continue;
    const way = said(tag, "dir") ?? "l";
    if (prefix === "p") {
      if (name === "cut") return null;
      if (name === "push" || name === "wipe" || name === "cover") return { kind: name, way, ms };
      if (name === "pull") return { kind: "uncover", way, ms };
      kind = name === "fade" && /^(?:1|true)$/u.test(said(tag, "thruBlk") ?? "") ? "black" : "fade";
      break;
    }
    kind = "fade";
  }
  return kind && { kind, way: "", ms };
}

/** The picture of a slide drawn, to be there while the next one comes in: what it draws as it goes, a chart or a film, as it stands. */
function pictureOf(slide: Element): HTMLElement {
  const picture = Object.assign(document.createElement("div"), { className: "slide-before", inert: true });
  const copy = slide.cloneNode(true) as Element;
  const moving = "canvas, video";
  const copies = [...copy.querySelectorAll<HTMLElement>(moving)];
  slide.querySelectorAll<HTMLCanvasElement | HTMLVideoElement>(moving).forEach((one, at) => {
    const [width, height] = one instanceof HTMLVideoElement ? [one.videoWidth, one.videoHeight] : [one.width, one.height];
    const still = Object.assign(document.createElement("canvas"), { width, height, className: one.className });
    still.style.cssText = one.style.cssText;
    if (width && height) still.getContext("2d")?.drawImage(one, 0, 0);
    copies[at].replaceWith(still);
  });
  picture.append(copy);
  return picture;
}

const ways: Record<string, [number, number]> = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const sides: Record<string, string> = { l: "left", r: "right", u: "top", d: "bottom" };
/** How wide the edge of a wipe is, to the slide. */
const EDGE = 0.8;

/** Has `later` come in over `earlier`, or go out again (`back`); answers what is played. */
function play({ kind, way, ms }: Transition, earlier: HTMLElement, later: HTMLElement, back: boolean): Animation[] {
  const how: KeyframeAnimationOptions = { duration: ms, easing: "ease-in-out", fill: "both", direction: back ? "reverse" : "normal" };
  const [x, y] = [...way].reduce(([across, down], one) => [across + (ways[one]?.[0] ?? 0), down + (ways[one]?.[1] ?? 0)], [0, 0]);
  const off = (by: 1 | -1) => ({ transform: `translate(${by * x * 100}%, ${by * y * 100}%)` });
  const here = { transform: "none" };
  const over = kind === "uncover" ? earlier : later;
  over.style.zIndex = "1";
  if (kind === "black") return [earlier.animate([{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], how), later.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], how)];
  if (kind === "push") return [earlier.animate([here, off(1)], how), later.animate([off(-1), here], how)];
  if (kind === "cover") return [later.animate([off(-1), here], how)];
  if (kind === "uncover") return [earlier.animate([here, off(1)], how)];
  if (kind === "wipe" && sides[way]) {
    // A sheet as long as the slide twice over and the edge between, drawn across it from the slide's far side: black where
    // the slide shows, as a mask has it.
    const long = 2 + EDGE;
    const mask = `linear-gradient(to ${sides[way]}, black ${100 / long}%, transparent ${(100 * (1 + EDGE)) / long}%)`;
    const size = x ? `${long * 100}% 100%` : `100% ${long * 100}%`;
    const at = (end: boolean) => `${x < 0 === end ? 100 : 0}% ${y < 0 === end ? 100 : 0}%`;
    for (const [name, value] of [["image", mask], ["size", size], ["repeat", "no-repeat"]]) for (const own of ["", "-webkit-"]) later.style.setProperty(`${own}mask-${name}`, value);
    return [later.animate([false, true].map((end) => ({ maskPosition: at(end), webkitMaskPosition: at(end) })), { ...how, easing: "linear" })];
  }
  return [later.animate([{ opacity: 0 }, { opacity: 1 }], how)];
}

/**
 * Has each slide `now` is given come in over the one before it in `frame`, by the deck's `transitions` (by the slides'
 * places in the file). `changes` tells of each about to be drawn, by its place, and `dressed` waits till it may be seen.
 */
export function slidesComeIn({ frame, now, from, transitions, changes, dressed }: {
  frame: HTMLElement; now: HTMLElement; from: number; transitions: (Transition | null)[]; changes: (told: (to: number) => void) => void; dressed: () => Promise<void>;
}): void {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let at = from;
  let end = () => undefined as void;
  changes((to) => {
    end();
    const slide = now.firstElementChild;
    const back = to < at;
    const transition = transitions[back ? at : to];
    at = to;
    if (!slide) return;
    // The slide before stays till the next one may be seen, however it comes in.
    const before = pictureOf(slide);
    frame.append(before);
    let played: Animation[] = [];
    end = () => {
      end = () => undefined;
      for (const one of played) one.cancel();
      before.remove();
      now.removeAttribute("style");
    };
    const mine = end;
    void Promise.resolve().then(dressed).then(async () => {
      if (end !== mine) return;
      if (transition && !still.matches) {
        played = back ? play(transition, now, before, true) : play(transition, before, now, false);
        await Promise.all(played.map((one) => one.finished)).catch(() => undefined);
      }
      if (end === mine) end();
    });
  });
}
