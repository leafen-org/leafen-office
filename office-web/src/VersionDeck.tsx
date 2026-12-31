// A presentation's version in the version history (VersionHistory.tsx), read as a deck only read is (deckParts.tsx): the
// slides down the side, one at a time in the rest, its speaker notes under it and the grid of all of them. The slides
// something changed in are framed in the author's colour, and what changed in the notes is marked in them, as words on
// the slides are (showEdits.ts). In a window too narrow for the slides down the side, the grid has them.
import { useCallback, useEffect, useRef, useState } from "react";
import type { NoteLine } from "./deckEdits";
import { slideNotes, slideWidthOf } from "./deckFile";
import { Filmstrip, GridButton, showSlide, SlideGrid, SpeakerNotes, useOneAtATime, useThumbnails } from "./deckParts";
import type { Shown } from "./showEdits";

/** The version read: its bytes and where they are drawn, and which slide it is come to at, from 0. */
export type DeckVersion = { bytes: Uint8Array; into: HTMLElement; start: number };

/** The paragraphs of a slide's notes, those changed marked where the changes are highlighted; the place the arrows came to edged round, and in sight. */
function Lines({ lines, highlight, at }: { lines: NoteLine[]; highlight: boolean; at: number }) {
  const said = lines.map(({ pieces, place }) => ({ place, pieces: highlight ? pieces : pieces.filter(({ how }) => how !== "removed") })).filter(({ pieces }) => pieces.length);
  const here = useRef<HTMLParagraphElement>(null);
  const comes = highlight && lines.some(({ place }) => place === at);
  useEffect(() => {
    if (comes) here.current?.scrollIntoView({ block: "nearest" });
  }, [at, comes]);
  return said.map(({ pieces, place }, line) => (
    <p key={line} ref={place === at ? here : undefined} className={highlight && place !== undefined && place === at ? "edit-here" : undefined}>
      {pieces.map(({ how, text }, piece) => (!highlight || how === "same" ? text : <span key={piece} className={`edit-${how}`}>{text}</span>))}
    </p>
  ));
}

export function VersionDeck({ base, version, edits, at, highlight, zoom, onSlide }: {
  base: string;
  version: DeckVersion;
  /** What changed in it, once it is known. */
  edits: Shown | null;
  /** The place the arrows came to among what changed. */
  at: number;
  highlight: boolean;
  zoom: number | "fit";
  /** Told of the slide looked at, for another version to be come to at. */
  onSlide: (index: number) => void;
}) {
  const { bytes, into, start } = version;
  const held = useCallback(() => bytes, [bytes]);
  const place = useCallback(() => into, [into]);
  const [viewer, drawn] = useThumbnails(true, base, held);
  const [current, setCurrent] = useState(start);
  const [grid, setGrid] = useState(false);
  const [notes, setNotes] = useState<string[][]>([]);
  const [natural, setNatural] = useState(0);
  useEffect(() => {
    let live = true;
    setCurrent(start);
    void slideNotes(bytes).catch(() => []).then((read) => live && setNotes(read));
    void slideWidthOf(bytes).catch(() => 0).then((wide) => live && setNatural(wide));
    return () => {
      live = false;
    };
  }, [bytes, start]);
  const look = (index: number) => (setCurrent(index), onSlide(index));
  useOneAtATime(place, !grid, [into, zoom, natural], () => (zoom === "fit" || !natural ? null : (natural * zoom) / 100), current, look, true);
  // The arrows go to a slide: the grid makes way for it.
  useEffect(() => {
    if (at >= 0) setGrid(false);
  }, [at]);
  const go = (index: number) => (look(index), showSlide(into, index));
  const show = (index: number) => (setGrid(false), go(index));
  const count = drawn || notes.length;
  const changed = highlight ? edits?.deck?.slides : undefined;
  const lines = edits?.deck?.notes[current] ?? (notes[current] ?? []).map((text): NoteLine => ({ pieces: [{ how: "same", text }] }));
  return (
    <>
      <Filmstrip viewer={viewer} count={count} current={current} changed={changed} hidden={grid} onGo={go} />
      {grid && <SlideGrid viewer={viewer} count={count} current={current} changed={changed} onPick={look} onShow={show} />}
      <SpeakerNotes hidden={grid}><Lines lines={lines} highlight={highlight} at={at} /></SpeakerNotes>
      <div className="deck-foot"><GridButton pressed={grid} onPress={() => (grid ? show(current) : setGrid(true))} /></div>
    </>
  );
}
