// What a deck read has round its slides, for one its reader has open
// (ReadingDeck.tsx) and for a version of one (VersionDeck.tsx): its slides laid
// out one in view at a time, and the filmstrip, the grid of all the slides and
// the speaker notes beside them (reading-deck.css). What draws the deck read
// (the light view's pptx-renderer) draws the slides small too. Where a version
// is read, the slides that changed in it are framed in its author's colour
// (`changed`), and said to have.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fieldEnter } from "@leafen/shared-web/fieldKeyBoundary";
import { AppsIcon } from "@leafen/shared-web/icons";
import { t } from "./i18n";
import { lightDeck } from "./lightDeck";
import { asTheFileReads } from "./read";
import type { Drawer } from "./ReadingBuilder";
import { slideShown } from "./readingShow";
import "./reading-deck.css";

type Handle = { dispose: () => void };
export type Viewer = Drawer & { slideCount: number; destroy: () => void };

/** Draws the deck's slides small, apart from the one read: once the file and what draws it have come; and how many slides the deck has. Another version of it (`bytes`) takes the place of the one before once it can be drawn. */
export function useThumbnails(on: boolean, base: string | null, bytes: () => Uint8Array | null): [Viewer | null, number] {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  // Counted as it opened: the theme builder puts its themes and layouts among the drawer's slides.
  const [count, setCount] = useState(0);
  useEffect(() => {
    const file = bytes();
    if (!on || !base || !file) return;
    let gone = false;
    let made: Viewer | null = null;
    // Out of sight: what draws them small lays a slide out at its own size first, in a box it places itself.
    const room = Object.assign(document.createElement("div"), { className: "deck-drawing-room" });
    const drawn = room.appendChild(document.createElement("div"));
    asTheFileReads(room);
    document.body.append(room);
    void (async () => {
      const { viewer, wear } = await (await lightDeck(base)).openDeck(file, drawn, { slide: true, fonts: true });
      made = Object.assign(viewer as unknown as Viewer, { wear });
      if (gone) made.destroy();
      else (setCount(made.slideCount), setViewer(made));
    })().catch(() => undefined);
    return () => {
      gone = true;
      const over = () => (made?.destroy(), room.remove());
      if (made) before.current = [made, over];
      else over();
    };
  }, [on, base, bytes]);
  // Let go of once another shows in its place, or none is to.
  const before = useRef<[Viewer, () => void] | null>(null);
  useEffect(() => {
    if (!on) setViewer(null);
  }, [on]);
  useEffect(() => {
    if (!before.current || before.current[0] === viewer) return;
    before.current[1]();
    before.current = null;
  }, [viewer]);
  useEffect(() => () => before.current?.[1](), []);
  return [viewer, count];
}

/** A slide drawn small in a box as wide as the box is, as it comes into view. */
export function Thumbnail({ viewer, index, width }: { viewer: Viewer | null; index: number; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = box.current;
    if (!viewer || !at) return;
    let drawn: Handle | null = null;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || drawn) return;
      viewer.wear(at.closest<HTMLElement>(".deck-strip, .deck-grid") ?? at);
      drawn = viewer.renderThumbnailToContainer(index, at, { width });
      seen.disconnect();
    }, { rootMargin: "200px" });
    seen.observe(at);
    return () => {
      seen.disconnect();
      drawn?.dispose();
    };
  }, [viewer, index, width]);
  const height = viewer ? (width * viewer.slideHeight) / Math.max(1, viewer.slideWidth) : (width * 9) / 16;
  return <div dir="ltr" className="deck-thumb-face" ref={box} style={{ width, height }} />;
}

/**
 * Lays the light view's slides out in `place` one in view at a time, as large as the
 * room lets them be: each as tall as the view, the next a wheel's turn away. The one in
 * view is told as the deck is scrolled, for the filmstrip to mark and its notes to show,
 * and stays in view (`current`) as the room, or the size picked, changes. A deck just drawn
 * stays where it was opened at, or, `placed`, comes to `current` too.
 */
export function useOneAtATime(place: () => HTMLElement | null, on: boolean, deps: unknown[], sized: () => number | null, current: number, tell: (index: number) => void, placed = false): void {
  const at = useRef(current);
  at.current = current;
  // The deck laid out before.
  const known = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const deck = on ? place() : null;
    if (!deck) return;
    deck.classList.add("deck-read");
    // Laid out for the room: the light view draws the slides again at a width given only after it is, and until then the
    // place scrolled to is another slide's.
    let room = "";
    const roomNow = () => `${deck.clientWidth} ${deck.clientHeight}`;
    let settled = false;
    const fit = () => {
      const slide = deck.querySelector<HTMLElement>("[data-slide-index]");
      if (!slide?.offsetHeight) return;
      const style = getComputedStyle(deck);
      const [wide, high] = [deck.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), deck.clientHeight - 32];
      const shape = slide.offsetWidth / slide.offsetHeight;
      // At Fit as large as the room lets it be; at a size picked, its own width at that size, the deck scrolled sideways to it.
      const width = Math.floor(sized() ?? Math.min(wide, high * shape));
      if (room !== roomNow()) settled = false;
      room = roomNow();
      // The deck's own, so that a newer version of it is as wide from the start.
      deck.style.setProperty("--deck-width", `${width}px`);
      deck.style.setProperty("--deck-gap", `${Math.max(16, deck.clientHeight - width / shape)}px`);
      if (Math.abs(slide.offsetWidth - width) > 2) settled = false;
      else if (!settled) {
        settled = true;
        if (placed || known.current === deck) showSlide(deck, at.current);
        else tell(slideShown(deck));
        known.current = deck;
      }
    };
    let asked = 0;
    const scrolled = () => {
      window.cancelAnimationFrame(asked);
      asked = window.requestAnimationFrame(() => settled && room === roomNow() && tell(slideShown(deck)));
    };
    deck.addEventListener("scroll", scrolled, { passive: true });
    const resized = new ResizeObserver(fit);
    resized.observe(deck);
    // The slides come as the light view draws them, and others in their place as it draws them again.
    const come = () => {
      const slides = deck.querySelector("[data-slide-index]")?.parentElement;
      if (slides) (resized.observe(slides), fit());
      return slides;
    };
    const drawn = new MutationObserver(() => come() && drawn.disconnect());
    if (!come()) drawn.observe(deck, { childList: true, subtree: true });
    return () => {
      resized.disconnect();
      drawn.disconnect();
      window.cancelAnimationFrame(asked);
      deck.removeEventListener("scroll", scrolled);
      deck.classList.remove("deck-read");
      deck.style.removeProperty("--deck-gap");
      deck.style.removeProperty("--deck-width");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...deps]);
}

/** Brings one of a deck's slides into its middle. Only the deck scrolls to it: what is around it, which hides what overflows it, stays. */
export function showSlide(deck: HTMLElement | null, index: number): void {
  const slide = deck?.querySelector<HTMLElement>(`[data-slide-index="${index}"]`);
  if (deck && slide) deck.scrollTo({ top: slide.offsetTop - (deck.clientHeight - slide.offsetHeight) / 2 });
}

type Slides = {
  viewer: Viewer | null;
  count: number;
  /** The slide in view, from 0. */
  current: number;
  /** The slides that changed in the version read. */
  changed?: ReadonlySet<number>;
};
const nameOf = (index: number, changed?: ReadonlySet<number>) => (changed?.has(index) ? t("versions.slideChanged", { n: index + 1 }) : t("link.slide", { n: index + 1 }));
const markOf = (index: number, changed?: ReadonlySet<number>) => (changed?.has(index) ? "" : undefined);

/** The slides down the side, the one in view marked and kept in sight; the arrows, Home and End go through them. */
export function Filmstrip({ viewer, count, current, changed, hidden, onGo }: Slides & { hidden: boolean; onGo: (index: number) => void }) {
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const [box, one] = [strip.current, strip.current?.querySelector("ol")?.children[current]];
    if (!box || !one || hidden) return;
    const [room, at] = [box.getBoundingClientRect(), one.getBoundingClientRect()];
    if (at.top < room.top + 14) box.scrollTop += at.top - room.top - 14;
    else if (at.bottom > room.bottom - 8) box.scrollTop += at.bottom - room.bottom + 8;
  }, [current, hidden]);
  return (
    <aside className="deck-strip" aria-label={t("slides.filmstrip")} hidden={hidden} ref={strip}>
      <ol>
        {Array.from({ length: count }, (_, index) => (
          <li key={index} data-changed={markOf(index, changed)}>
            <span className="deck-number" aria-hidden>{index + 1}</span>
            <button type="button" className="deck-thumb" aria-current={index === current ? "true" : undefined} aria-label={nameOf(index, changed)}
              onClick={() => onGo(index)} onKeyDown={(event) => {
                const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: count - 1 }[event.key];
                if (to === undefined || to < 0 || to >= count) return;
                event.preventDefault();
                onGo(to);
                (event.currentTarget.closest("ol")?.children[to]?.querySelector("button") as HTMLButtonElement | null)?.focus();
              }}>
              <Thumbnail viewer={viewer} index={index} width={146} />
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Every slide in rows across the stage: a press picks one, and two, or Enter, show it. */
export function SlideGrid({ viewer, count, current, changed, onPick, onShow }: Slides & { onPick: (index: number) => void; onShow: (index: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // It opens where the slide in view is.
  useEffect(() => void box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }), []);
  return (
    <div className="deck-grid" ref={box} role="listbox" aria-label={t("slides.sorter")}>
      {Array.from({ length: count }, (_, index) => (
        <button key={index} type="button" role="option" className="deck-thumb" aria-selected={index === current} aria-label={nameOf(index, changed)} data-changed={markOf(index, changed)}
          onClick={() => onPick(index)} onDoubleClick={() => onShow(index)} onKeyDown={(event) => fieldEnter(event) && (event.preventDefault(), onShow(index))}>
          <Thumbnail viewer={viewer} index={index} width={240} />
          <span className="deck-number">{index + 1}</span>
        </button>
      ))}
    </div>
  );
}

/** The speaker notes of the slide in view, under it. */
export function SpeakerNotes({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  return (
    <div className="deck-notes" role="region" aria-label={t("qa.speakerNotes")} hidden={hidden}>
      <span className="deck-notes-handle" aria-hidden />
      <div className="deck-notes-words" dir="auto">{children}</div>
    </div>
  );
}

/** The button under the filmstrip that opens the grid and leaves it. */
export function GridButton({ pressed, onPress }: { pressed: boolean; onPress: () => void }) {
  return (
    <button type="button" className="round" aria-pressed={pressed} title={t("slides.sorter")} aria-label={t("slides.sorter")} onClick={onPress}>
      <AppsIcon size={20} />
    </button>
  );
}
