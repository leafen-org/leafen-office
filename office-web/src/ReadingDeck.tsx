// A deck only read: the filmstrip down the side, one slide at a time — the
// wheel and Page Down going to the next —, its speaker notes under it, and
// under the filmstrip the buttons for the grid of all the slides and for hiding
// the filmstrip. View › Show speaker notes and Show filmstrip turn the two on
// and off, as the person keeps them in the editors (viewKept.ts); Grid view,
// and its keys, shows every slide to pick one. Nothing of it changes the file:
// it is drawn by what draws the deck read, as a version of one is (deckParts.tsx),
// its notes read from the file (deckFile.ts).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CaretLeftIcon, CaretRightIcon } from "@leafen/shared-web/icons";
import { slideNotes, slideWidthOf } from "./deckFile";
import { Filmstrip, GridButton, showSlide, SlideGrid, SpeakerNotes, Thumbnail, useOneAtATime, useThumbnails } from "./deckParts";
import { t, type MessageKey } from "./i18n";
import { useBesidePage } from "./menus/besidePage";
import { keepView, keptView, viewFromAccount } from "./menus/viewKept";
import type { Line } from "./menus/types";
import { ReadingBuilder } from "./ReadingBuilder";

/** The deck read, as the light view draws it: its slides one under another. */
const shownDeck = () => document.querySelector<HTMLElement>(".office-stage > main.pptx:not([hidden])");
/** Where the light view draws the deck, drawn yet or not. */
const deckPlace = () => document.querySelector<HTMLElement>(".office-stage > main.light");

export type ReadingDeck = {
  /** View's lines of it. */
  master: Line;
  grid: Line;
  notes: Line;
  strip: Line;
  /** View's zoom: Fit, the sizes, zooming in and out; and its toolbar's list. */
  zoom: Line[];
  zoomTools: Line[];
  /** What is drawn in the stage beside the deck read. */
  node: ReactNode;
};

/** The sizes the zoom offers, and the one Mod+0 goes to. */
const sizes = [50, 75, 90, 100, 125, 150, 200];

export function useReadingDeck({ on, base, bytes }: { on: boolean; base: string | null; bytes: () => Uint8Array | null }): ReadingDeck {
  const kept = keptView("pptx");
  const [strip, toggleStrip] = useBesidePage("pptx", on);
  const [notesShown, setNotesShown] = useState(kept.notes ?? true);
  const [grid, setGrid] = useState(false);
  // Theme builder, open over the slides: while it is, the filmstrip, the notes and the grid wait (ReadingBuilder.tsx).
  const [master, setMaster] = useState(false);
  const [current, setCurrent] = useState(0);
  const [notes, setNotes] = useState<string[][]>([]);
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [viewer, drawn] = useThumbnails(on, base, bytes);
  const viewerAt = useRef(viewer);
  viewerAt.current = viewer;
  // What the lines read when the menu draws them.
  const state = useRef({ strip, notesShown, grid, master, zoom: "fit" as number | "fit" });
  useEffect(() => setStage(on ? document.querySelector<HTMLElement>(".office-stage") : null), [on]);
  // As the person keeps them with their account, from another computer too.
  useEffect(() => {
    if (!on) return;
    void viewFromAccount().then(() => {
      const kept = keptView("pptx");
      setNotesShown(kept.notes ?? true);
    });
  }, [on]);
  useEffect(() => {
    const file = bytes();
    if (on && file) void slideNotes(file).then(setNotes, () => setNotes([]));
  }, [on, bytes]);
  // Fit as the deck opens; a size picked draws the slide at that share of its own width.
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [natural, setNatural] = useState(0);
  useEffect(() => {
    const file = bytes();
    if (on && file) void slideWidthOf(file).then(setNatural, () => setNatural(0));
  }, [on, bytes]);
  useOneAtATime(deckPlace, on && !grid && !master, [stage, strip, notesShown, zoom, natural, bytes], () => (zoom === "fit" || !natural ? null : (natural * zoom) / 100), current, setCurrent);
  // The toolbar says it (reading.tsx).
  useEffect(() => {
    if (on) window.dispatchEvent(new CustomEvent("leafen:reading-zoom", { detail: zoom }));
  }, [on, zoom]);
  const at = useRef(current);
  at.current = current;
  const go = useCallback((index: number) => (setCurrent(index), showSlide(shownDeck(), index)), []);
  // Leaving the grid shows the slide picked in it.
  const leaveGrid = useCallback((index: number) => {
    setGrid(false);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => go(index)));
  }, [go]);
  const toggleGrid = useCallback(() => (state.current.grid ? leaveGrid(at.current) : setGrid(true)), [leaveGrid]);
  // Leaving the theme builder shows the slide shown before it.
  const toggleMaster = useCallback(() => (state.current.master ? (setMaster(false), leaveGrid(at.current)) : (setGrid(false), setMaster(true))), [leaveGrid]);
  state.current = { strip, notesShown, grid, master, zoom };
  const building = () => state.current.master;
  // Zooming in or out goes to the next size, from the size the slide is drawn at.
  const step = useCallback((by: 1 | -1) => setZoom((was) => {
    const slide = shownDeck()?.querySelector<HTMLElement>("[data-slide-index]");
    const now = was === "fit" ? (natural && slide ? (slide.offsetWidth / natural) * 100 : 100) : was;
    return (by > 0 ? sizes.find((size) => size > now + 0.5) : [...sizes].reverse().find((size) => size < now - 0.5)) ?? was;
  }), [natural]);
  const lines = useMemo(() => ({
    master: { label: "slides.master", do: toggleMaster, off: () => !viewerAt.current } as Line,
    grid: { label: "slides.sorter", keys: "Mod+Alt+1", do: toggleGrid, off: building } as Line,
    notes: { label: "view.notes", on: () => state.current.notesShown, do: () => setNotesShown((was) => (keepView("pptx", "notes", !was), !was)), off: building } as Line,
    strip: { label: "slides.showFilmstrip", on: () => state.current.strip, do: toggleStrip, off: building } as Line,
    ...(() => {
      const fit: Line = { label: "view.fit", keys: "Mod+Alt+[", on: () => state.current.zoom === "fit", do: () => setZoom("fit") };
      const sized = sizes.map((percent): Line => ({ label: "menu.item" as MessageKey, text: `${percent}%`, keys: percent === 100 ? "Mod+0" : undefined,
        on: () => state.current.zoom === percent, do: () => setZoom(percent) }));
      return {
        zoom: [fit, ...sized, "line", { label: "view.zoomIn", keys: "Mod+=", do: () => step(1) }, { label: "view.zoomOut", keys: "Mod+-", do: () => step(-1) }] as Line[],
        zoomTools: [fit, "line", ...sized] as Line[],
      };
    })(),
  }), [toggleGrid, toggleStrip, toggleMaster, step]);
  const file = bytes();
  const count = drawn || notes.length;
  const said = (notes[current] ?? []).join("\n").trim();
  const node = on && stage ? createPortal(master && viewer && file ? (
    <ReadingBuilder drawer={viewer} bytes={file} count={count} thumbnail={(index) => <Thumbnail viewer={viewer} index={index} width={146} />} onClose={toggleMaster} />
  ) : (
    <>
      <Filmstrip viewer={viewer} count={count} current={current} hidden={!strip || grid} onGo={go} />
      {grid && <SlideGrid viewer={viewer} count={count} current={current} onPick={setCurrent} onShow={leaveGrid} />}
      <SpeakerNotes hidden={!notesShown || grid}>{said}</SpeakerNotes>
      <div className="deck-foot">
        <GridButton pressed={grid} onPress={toggleGrid} />
        {!grid && (
          <button type="button" className="round" aria-pressed={strip} title={t(strip ? "slides.hideFilmstrip" : "slides.showFilmstrip")}
            aria-label={t(strip ? "slides.hideFilmstrip" : "slides.showFilmstrip")} onClick={toggleStrip}>
            {strip ? <CaretLeftIcon size={18} /> : <CaretRightIcon size={18} />}
          </button>
        )}
      </div>
    </>
  ), stage) : null;
  return { ...lines, node };
}
