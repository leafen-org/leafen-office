// The empty places for pictures on a slide — a layout's, as the photo album's templates have them. Pressed, one shows
// the ways to choose a picture (Insert › Image's); a picture file let go over one goes into it. The engine puts a
// picture into the place that is chosen, kept to its size with its middle left and its sides cut, but it takes a press
// on one as on words, and a file let go anywhere as one for the slide's middle: here the place under the pointer is
// chosen first (intoPlaces.ts).
import { useEffect, useRef, useState } from "react";
import { fromStart } from "@leafen/shared-web/readingSides";
import { base64Of } from "../base64";
import { t } from "../i18n";
import { placeChosen, placeUnder, putPicture, slideShown, type At, type Execute, type Slide } from "./intoPlaces";
import { Lines } from "./Lines";
import { pictureTypes } from "./pictureWindows";
import { imageWays } from "./slides";
import type { Do, Here, Page } from "./types";
import { zooming } from "./zoomTool";

type Control = { execute: Execute; uiInspect: () => Promise<unknown> };

/** How long after a press the engine has taken it, and how far a pointer let go may be from where it went down for one. */
const settles = 120, still = 4;
/** A drag that says nothing for so long is over. */
const dragEnds = 1_000;

const isCanvas = (target: EventTarget | null): target is HTMLCanvasElement => target instanceof HTMLCanvasElement && Boolean(target.closest(".office-stage"));

export function PicturePlaces({ control, here, page, onDo }: { control: Control; here: Here; page: Page; onDo: (act: Do) => void }) {
  const [open, setOpen] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const now = useRef({ here, onDo });
  now.current = { here, onDo };
  useEffect(() => {
    let pressed: At | null = null;
    let turn = 0;
    // What is dragged over: `seen` once the engine has told.
    let drag: { last: number; slide: Promise<Slide | null>; seen?: Slide | null } | null = null;
    // In the theme builder a layout's places are what is edited.
    const building = () => now.current.here.view.master === true;
    const down = (event: PointerEvent) => {
      turn += 1;
      if (box.current && !box.current.contains(event.target as Node)) setOpen(null);
      const plain = event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
      pressed = plain && isCanvas(event.target) && !building() && !zooming() ? { canvas: event.target, x: event.clientX, y: event.clientY } : null;
    };
    const up = (event: PointerEvent) => {
      const at = pressed;
      pressed = null;
      if (!at || Math.hypot(event.clientX - at.x, event.clientY - at.y) > still) return;
      const mine = turn;
      window.setTimeout(async () => {
        const slide = mine === turn ? await slideShown(control).catch(() => null) : null;
        const place = slide && placeUnder(slide, at);
        if (mine !== turn || !place || slide.chosen.length !== 1 || slide.chosen[0] !== place.id) return;
        // Chosen as a place: the engine has a caret in it, and letters typed would be words where no words show.
        await control.execute("selection.select", { ids: [place.id] }).catch(() => undefined);
        if (mine !== turn) return;
        before.current = document.activeElement as HTMLElement | null;
        setOpen({ x: at.x, y: at.y });
      }, settles);
    };
    const over = (event: DragEvent) => {
      if (!isCanvas(event.target) || !event.dataTransfer?.types.includes("Files") || building()) return;
      if (drag && Date.now() - drag.last <= dragEnds) return void (drag.last = Date.now());
      const mine: NonNullable<typeof drag> = { last: Date.now(), slide: slideShown(control).catch(() => null) };
      void mine.slide.then((slide) => (mine.seen = slide));
      drag = mine;
    };
    const drop = (event: DragEvent) => {
      const dragged = drag;
      drag = null;
      const files = [...(event.dataTransfer?.files ?? [])];
      if (!dragged || !isCanvas(event.target) || !files.length || !files.every(({ type }) => pictureTypes.includes(type))) return;
      const at = { canvas: event.target, x: event.clientX, y: event.clientY };
      // Let go before the engine has told what is there, they are put in from here either way, over a place or not.
      if (dragged.seen !== undefined && !(dragged.seen && (placeUnder(dragged.seen, at) || placeChosen(dragged.seen)))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      now.current.onDo(async (doing) => {
        const [slide, ...pictures] = await Promise.all([dragged.slide, ...files.map(async (file) => ({ data: await base64Of(file), name: file.name }))]);
        const place = slide && placeUnder(slide, at);
        if (place) await control.execute("selection.select", { ids: [place.id] });
        else if (slide && placeChosen(slide)) await control.execute("edit.deselect");
        // Others let go with it stand on the slide, as the engine puts them.
        for (const picture of pictures) await putPicture(control.execute, doing.run, picture);
      });
    };
    const heard = [["pointerdown", down], ["pointerup", up], ["dragover", over], ["drop", drop]] as const;
    for (const [name, act] of heard) window.addEventListener(name, act as EventListener, true);
    return () => {
      turn = -1;
      for (const [name, act] of heard) window.removeEventListener(name, act as EventListener, true);
    };
  }, [control]);
  if (!open) return null;
  const close = () => (setOpen(null), before.current?.focus({ preventScroll: true }));
  return (
    <div ref={box} className="context-menu" data-kind="pptx" onContextMenu={(event) => event.preventDefault()}>
      <Lines key={`${open.x},${open.y}`} lines={imageWays} here={here} page={page} at={{ start: fromStart(open.x), top: open.y }} label={t("insert.image")} quiet
        onClose={close} onDo={(act) => (close(), onDo(act))} />
    </div>
  );
}
