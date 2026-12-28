// What a package's light view opens a deck with (its light-deck.js): the deck read, its small slides (ReadingDeck.tsx), a
// slideshow of it and one published to the web (readingShow.ts) are drawn by the one way it has, so that a slide has the
// same lines and faces in each as in the editor.
import { withPackage } from "./packageMended";
import { dress, keptFaces, vendor } from "./read";

/** pptx-renderer's viewer, as far as a show goes: it tells of a slide gone to (slidechange) and then draws it. */
export type Viewer = EventTarget & {
  goToSlide: (index: number) => Promise<void>; slideCount: number; currentSlideIndex: number; destroy: () => void; presentation?: { width: number; height: number };
};
type How = { fonts?: boolean; lazy?: boolean; slide?: boolean };
export type LightDeck = {
  /** Opens a deck in a stage; `wear` has its slides drawn in another place wear its faces. */
  openDeck: (bytes: Uint8Array, stage: HTMLElement, how: How) => Promise<{ viewer: Viewer; wear: (root: HTMLElement) => void }>;
  /** Opens a deck a slide at a time; `dressed` waits till the slide drawn last wears its faces, which is when it is seen. */
  openSlides: (bytes: Uint8Array, stage: HTMLElement, how: How) => Promise<{ viewer: Viewer; dressed: () => Promise<void> }>;
};

type Drawer = { PptxViewer: { open: (bytes: Uint8Array, stage: HTMLElement, how: object) => Promise<Viewer> }; RECOMMENDED_ZIP_LIMITS: unknown };

/** A deck as its drawer has it by itself, for a package from before it had a light-deck.js. */
async function drawnBare(base: string): Promise<LightDeck> {
  const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = (await import(/* @vite-ignore */ vendor(base, "pptx-renderer-1.4.0/aiden0z-pptx-renderer.browser.es.js"))) as Drawer;
  const open = (bytes: Uint8Array, stage: HTMLElement, { lazy = true }: How) => PptxViewer.open(bytes, stage, {
    zipLimits: RECOMMENDED_ZIP_LIMITS, renderMode: "slide", fitMode: "contain", lazySlides: lazy, lazyMedia: lazy, pdfjs: false,
  });
  return {
    openDeck: async (...asked) => ({ viewer: await open(...asked), wear: () => undefined }),
    openSlides: async (...asked) => ({ viewer: await open(...asked), dressed: () => Promise.resolve() }),
  };
}

/** The light view's way to open a deck, of the package at `base`, with what it draws with. */
export function lightDeck(base: string): Promise<LightDeck> {
  const dressed = dress(base);
  return withPackage(base, async (from) => {
    const [deck] = await Promise.all([import(/* @vite-ignore */ `${from}light-deck.js`) as Promise<LightDeck>, dressed, keptFaces(from)]);
    return deck;
  }).catch(() => drawnBare(base));
}
