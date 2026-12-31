// A document's table of contents with the caret in it: a line round it on each page it stands on, and beside it in the
// margin two buttons, to refresh it and for what else is done with it (lines.ts). They are drawn over the engine's
// canvas and never in the file, and follow the pages as they move (pagesShown.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVerticalIcon, RefreshIcon } from "@leafen/shared-web/icons";
import { fromStart } from "@leafen/shared-web/readingSides";
import { t } from "../../i18n";
import type { Control } from "../context/place";
import { framesPass } from "../links/link";
import { Lines } from "../Lines";
import { followPages, onScreen, type Shown } from "../pagesShown";
import type { Do, Here, Page } from "../types";
import { contentsHere, contentsParts, type Part } from "./contents";
import { edgeLines, refresh } from "./lines";
import "./contents.css";

/** How far the line stands from the words, the buttons from the line, and how large they are together. */
const [around, apart, across, high] = [5, 8, 58, 32];

export function ContentsEdge({ control, here, page, onDo }: { control: Control; here: Here; page: Page; onDo: (act: Do) => void }) {
  const [parts, setParts] = useState<Part[]>([]);
  const [shown, setShown] = useState<Shown | null>(null);
  const [more, setMore] = useState<{ start: number; top: number } | null>(null);
  const tools = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const stage = document.querySelector<HTMLElement>(".office-stage");
  const any = parts.length > 0;
  const read = here.view.readMode === true || page.mode?.now() === "viewing";

  const turn = useRef(0);
  const look = useCallback(async () => {
    const mine = ++turn.current;
    const at = read ? null : await contentsHere(control).catch(() => null);
    const found = at ? await contentsParts(control, at).catch(() => []) : [];
    if (mine === turn.current) setParts((was) => (JSON.stringify(was) === JSON.stringify(found) ? was : found));
  }, [control, read]);
  useEffect(() => void look(), [look, here]);
  // At once after a press on the page: where the person is is told the menus some while after.
  useEffect(() => {
    const pressed = (event: PointerEvent) => event.button === 0 && event.target instanceof HTMLCanvasElement && event.target.closest(".office-stage") && void framesPass(1).then(look);
    window.addEventListener("pointerup", pressed, true);
    return () => {
      turn.current++;
      window.removeEventListener("pointerup", pressed, true);
    };
  }, [look]);
  // And after a key while it shows, an undo's among them, or a letter that waited, which has none: the lines under the edge are others then.
  useEffect(() => {
    if (!any) return;
    let waiting = 0;
    const typed = () => {
      window.clearTimeout(waiting);
      waiting = window.setTimeout(() => void look(), 60);
    };
    for (const kind of ["keyup", "input"]) window.addEventListener(kind, typed, true);
    return () => {
      window.clearTimeout(waiting);
      for (const kind of ["keyup", "input"]) window.removeEventListener(kind, typed, true);
    };
  }, [any, look]);
  useEffect(() => (any && stage ? followPages(control, stage, undefined, setShown) : setShown(null)), [any, control, stage, here.view.zoom]);
  useEffect(() => {
    if (!any) setMore(null);
  }, [any]);
  useEffect(() => {
    if (!more) return;
    const away = (event: PointerEvent) => ![tools, list].some(({ current }) => current?.contains(event.target as Node)) && setMore(null);
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [more]);

  if (!stage || !shown || !any) return null;
  const [left, top, width, height] = shown.view;
  const edges = parts.flatMap((part) => {
    const on = onScreen(part.page, part.pageWidth, part.box, shown);
    return on && on[1] - around < height && on[1] + on[3] + around > 0 ? [[on[0] - around, on[1] - around, on[2] + 2 * around, on[3] + 2 * around]] : [];
  });
  if (!edges.length) return null;
  // Beside the first of it that shows, its head scrolled away or not: in the margin before it, or the one after it; in the
  // end of its line where there is neither, the page shown without its margins, as its words begin at the other.
  const [first] = edges;
  const [before, after] = [first[0] - apart - across, first[0] + first[2] + apart];
  const at = {
    x: before >= 4 ? before : after + across <= width - 4 ? after : Math.min(width - 4, after - apart) - across,
    y: Math.min(Math.max(first[1], apart), Math.max(first[1], first[1] + first[3] - high)),
  };
  const menu = (button: HTMLElement) => {
    const { left: from, bottom } = button.getBoundingClientRect();
    setMore(more ? null : { start: fromStart(from), top: bottom + 4 });
  };
  const does = (act: Do) => {
    setMore(null);
    onDo(async (doing) => {
      await act(doing);
      await look();
    });
  };
  // The engine lays its pages out from the left, whichever way the screen reads.
  return (
    <>
      {createPortal(
        <div className="contents-edge" dir="ltr" style={{ transform: `translate(${left}px, ${top}px)`, inlineSize: width, blockSize: height }}>
          {edges.map(([x, y, wide, tall], n) => <i key={n} style={{ transform: `translate(${x}px, ${y}px)`, inlineSize: wide, blockSize: tall }} />)}
          {/* The keys stay with the document. */}
          <div ref={tools} className="contents-tools" role="toolbar" aria-label={t("insert.contents")} onMouseDown={(event) => event.preventDefault()}
            style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
            <button type="button" aria-label={t("toc.update")} title={t("toc.update")} onClick={() => does(refresh)}><RefreshIcon size={18} /></button>
            <button type="button" aria-label={t("toc.more")} title={t("toc.more")} aria-haspopup="menu" aria-expanded={more !== null}
              onClick={(event) => menu(event.currentTarget)}><MoreVerticalIcon size={18} /></button>
          </div>
        </div>, stage)}
      {more && (
        <div ref={list} className="context-menu">
          <Lines lines={edgeLines} here={here} page={page} at={more} label={t("toc.more")} onClose={() => setMore(null)} onDo={does} />
        </div>
      )}
    </>
  );
}
