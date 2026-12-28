// The red corner on the cells of a document's typed column that don't hold
// what its type asks for, and, with the caret in one, what it means beside
// it. They are drawn over the engine's canvas and never in the file: where each
// cell is on its page is asked of the engine as the document settles
// (typedColumns.ts), where the pages are on the screen as they move under a
// wheel, a drag or a key.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, type MessageKey } from "../i18n";
import { columnKindAt, readMarks, typedIn, type Mark } from "./typedColumns";
import { tellColumn } from "./smartChips";
import type { Control } from "./context/place";
import { onScreen, usePagesShown, type Shown } from "./pagesShown";
import type { Here } from "./types";
import "./column-marks.css";

/** How long after the last key or press the cells are looked at again. */
const settles = 250;

/** A cell of a page as it is on the screen, from the view's corner. */
const cellBox = ({ place: { pageWidth, cell, page } }: Mark, shown: Shown) => onScreen(page, pageWidth, [cell.x, cell.y, cell.w, cell.h], shown);

export function ColumnMarks({ control, here, bytes }: { control: Control; here: Here; bytes: () => Uint8Array | null }) {
  // Whether the file had a typed column as its editor opened it, looked for once.
  const opened = useMemo(() => typedIn(bytes()).catch(() => true), [control, bytes]); // eslint-disable-line react-hooks/exhaustive-deps
  const [marks, setMarks] = useState<Mark[]>([]);
  const [caret, setCaret] = useState<number[]>([]);
  const stage = document.querySelector<HTMLElement>(".office-stage");
  const rulers = here.view.ruler !== false;
  const any = marks.length > 0;
  const shown = usePagesShown({ control, on: any, rulers, zoom: here.view.zoom, again: marks });

  // What the cells hold: as the file opens, and again once what was typed or pressed has settled.
  const asked = useRef(0);
  useEffect(() => {
    const mine = (asked.current += 1);
    const timer = window.setTimeout(() => void opened.then((typed) => readMarks(control, typed)).then((found) => {
      if (mine !== asked.current) return;
      setMarks((was) => (JSON.stringify(was) === JSON.stringify(found.marks) ? was : found.marks));
      const kind = columnKindAt(found.caret);
      if (kind !== "none") tellColumn(kind);
    }, () => undefined), settles);
    return () => window.clearTimeout(timer);
  }, [control, here, opened]);

  // Which cell the caret is in, at once: what its mark means is told beside it.
  useEffect(() => {
    if (!any) return;
    let gone = false;
    void (control.execute("document.selection") as Promise<{ focus?: { path: number[] } } | null>).then((at) => !gone && setCaret(at?.focus?.path ?? []), () => undefined);
    return () => {
      gone = true;
    };
  }, [any, marks, control, here]);

  if (!stage || !shown || !any) return null;
  const [left, top, width, height] = shown.view;
  const boxes = marks.map((mark) => ({ mark, box: cellBox(mark, shown) })).filter(({ box }) => box && box[1] < height && box[1] + box[3] > 0);
  const inCell = boxes.find(({ mark }) => mark.path.every((step, n) => caret[n] === step || n === 3));
  const [before, after] = inCell ? t("column.mismatch", { type: "\n" }).split("\n") : [];
  // The engine lays its pages out from the left, whichever way the screen reads.
  return createPortal(
    <div className="column-marks" dir="ltr" style={{ transform: `translate(${left}px, ${top}px)`, inlineSize: width, blockSize: height }}>
      {boxes.map(({ mark, box }) => <i key={mark.path.join()} style={{ transform: `translate(${box![0] + box![2]}px, ${box![1]}px)` }} />)}
      {inCell?.box && (
        <p role="status" dir="auto" style={{ transform: `translate(${Math.min(inCell.box[0] + inCell.box[2], width - 320)}px, ${inCell.box[1]}px)` }}>
          {before}<b>{t(`column.mismatch.${inCell.mark.kind}` as MessageKey)}</b>{after}
        </p>
      )}
    </div>, stage);
}
