// A deck's slideshow for one who only reads it: a slide at a time over the
// whole screen, drawn by what draws the deck read (the light view's
// pptx-renderer), with no editor to wait for — from the first slide, or the one
// in view. The arrows, Space, Enter, Page Down and a press go on; the arrows
// back, Page Up and Backspace go back; Home and End to the first and the last;
// Escape, or leaving full screen, ends it where the deck was. A slide hidden in
// the file (skipped) is passed over.
import { slidesShown } from "./deckSlides";
import { fieldEnter } from "@leafen/shared-web/fieldKeyBoundary";
import { aheadKey, backKey } from "@leafen/shared-web/readingSides";
import { lightDeck, type Viewer } from "./lightDeck";
import { asTheFileReads } from "./read";
import { slidesComeIn } from "./slideChange";
import "./reading-show.css";

/** A deck opened a slide at a time in its stage, and the places in it of the slides a show has; `begin` shows it from one of its slides, the next to come in as the file has them. */
export type Opened = { viewer: Viewer; shown: number[]; stage: HTMLElement; begin: (index: number) => Promise<void> };

/** Opens a deck a slide at a time in `stage`, each as large as its room takes; null where `wanted` says it is no more by the time its drawer came. */
export async function openSlides(base: string, bytes: Uint8Array, stage: HTMLElement, wanted: () => boolean): Promise<Opened | null> {
  const light = await lightDeck(base);
  if (!wanted()) return null;
  asTheFileReads(stage);
  const frame = Object.assign(document.createElement("div"), { className: "slide-frame" });
  const now = Object.assign(document.createElement("div"), { className: "slide-now" });
  frame.append(now);
  frame.style.visibility = "hidden";
  stage.append(frame);
  const { shown, transitions } = await slidesShown(bytes);
  const { viewer, dressed } = await light.openSlides(bytes, now, { fonts: true, lazy: false });
  if (!wanted()) return null;
  // The drawer fits a slide to the width it has: the width a slide of its shape fills the room's height with, or the room's.
  const { width = 16, height = 9 } = viewer.presentation ?? {};
  stage.style.setProperty("--slide-aspect", String(width / height));
  const begin = async (index: number) => {
    await viewer.goToSlide(index);
    await dressed();
    frame.style.visibility = "";
    const changes = (told: (to: number) => void) => viewer.addEventListener("slidechange", (event) => told((event as CustomEvent<{ index: number }>).detail.index));
    slidesComeIn({ frame, now, from: viewer.currentSlideIndex, transitions, changes, dressed });
  };
  return { viewer, shown, stage, begin };
}

/** Whether a press on a slide goes on: one on a link of its words only follows it. */
export const pressGoesOn = ({ target }: Event): boolean => !(target instanceof Element && target.closest("a[href]"));

/** Says where a show stands each time its slide changes, as a link on one to another has the drawer go there itself: the
 * place, among the slides the show has, of the one shown now, or of the one before it where that one is hidden. The
 * link pressed goes with its slide, and the keys with it: they are the `player`'s again. */
export function standsWhereShown({ viewer, shown, stage }: Opened, player: HTMLElement, stands: (at: number) => void): void {
  viewer.addEventListener("slidechange", (event) => {
    if (stage.contains(document.activeElement)) player.focus({ preventScroll: true });
    const { index } = (event as CustomEvent<{ index: number }>).detail;
    stands(Math.max(0, shown.filter((each) => each <= index).length - 1));
  });
}

/** The slide most in view of the deck read, from 0. */
export function slideShown(read = document.querySelector<HTMLElement>(".office-stage > main.pptx:not([hidden])")): number {
  const middle = read ? read.getBoundingClientRect().top + read.clientHeight / 2 : 0;
  const centre = (slide: HTMLElement) => slide.getBoundingClientRect().top + slide.offsetHeight / 2;
  const slides = [...(read?.querySelectorAll<HTMLElement>("[data-slide-index]") ?? [])];
  const nearest = slides.sort((one, other) => Math.abs(centre(one) - middle) - Math.abs(centre(other) - middle))[0];
  return Number(nearest?.dataset.slideIndex ?? 0);
}

/** The keys that go on and back; of the two sideways the one ahead as the screen reads goes on, in Arabic the left. */
const onward = new Set(["ArrowDown", "PageDown", " ", "Enter", "n", "N"]);
const backward = new Set(["ArrowUp", "PageUp", "Backspace", "p", "P"]);
export const goesOn = (key: string): boolean => key === aheadKey() || onward.has(key);
export const goesBack = (key: string): boolean => key === backKey() || backward.has(key);

/** Plays the deck in `bytes` from slide `from`; begun in the press itself, as full screen asks. */
export function playDeck(base: string, bytes: Uint8Array, from: number): void {
  if (document.querySelector(".reading-show")) return;
  const show = Object.assign(document.createElement("div"), { className: "reading-show", tabIndex: -1 });
  show.setAttribute("role", "region");
  const stage = Object.assign(document.createElement("div"), { className: "reading-show-stage" });
  show.append(stage);
  document.body.append(show);
  const before = document.activeElement as HTMLElement | null;
  let viewer: Viewer | null = null;
  // Where the show is among the slides it has.
  let shown: number[] = [];
  let at = 0;
  const end = () => {
    document.removeEventListener("fullscreenchange", left);
    show.remove();
    if (document.fullscreenElement === show) void document.exitFullscreen().catch(() => undefined);
    before?.focus({ preventScroll: true });
  };
  const left = () => document.fullscreenElement !== show && end();
  const go = (to: number) => {
    if (!viewer) return;
    at = Math.max(0, Math.min(shown.length - 1, to));
    if (shown[at] !== viewer.currentSlideIndex) void viewer.goToSlide(shown[at]);
  };
  show.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "Escape") end();
    else if (fieldEnter(event) && !pressGoesOn(event)) return;
    else if (goesOn(event.key)) go(at + 1);
    else if (goesBack(event.key)) go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(Number.MAX_SAFE_INTEGER);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  show.addEventListener("click", (event) => pressGoesOn(event) && go(at + 1));
  show.addEventListener("contextmenu", (event) => event.preventDefault());
  show.focus({ preventScroll: true });
  void show.requestFullscreen?.().then(() => document.addEventListener("fullscreenchange", left), () => undefined);
  void (async () => {
    const opened = await openSlides(base, bytes, stage, () => show.isConnected);
    if (!opened) return;
    viewer = opened.viewer;
    // A deck with every slide hidden is shown whole.
    shown = opened.shown.length ? opened.shown : Array.from({ length: viewer.slideCount }, (_, each) => each);
    standsWhereShown({ ...opened, shown }, show, (to) => (at = to));
    const first = shown.findIndex((each) => each >= from);
    await opened.begin(shown[(at = first < 0 ? shown.length - 1 : first)]);
  })().catch(end);
}
