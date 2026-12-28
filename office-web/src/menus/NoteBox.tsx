// A sheet's Insert › Note and ⇧F2: a box by the cell chosen, its words written
// in place ("Type here" before any), kept as the cell's note when the box is
// left — by a click away or Esc — and taken away when its words are all
// cleared. The note is the spreadsheet's own: where it won't have one, on a
// protected sheet say, the box stays with what was written and says so, and
// goes when it is left again.
import { useEffect, useRef, useState } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { cellFor } from "../cellComments";
import { useGoesIn } from "../drafts";
import { t, type MessageKey } from "../i18n";
import { whyNot } from "../protectedSheet";
import { useSeen } from "./seen";

type Control = { execute: (command: string, params?: object) => Promise<unknown> };

export function NoteBox({ control, at, may, onClose, onNotHere }: {
  control: Control;
  /** Whether the sheet takes a note, asked as the box opens: it goes again where it doesn't. */
  may: Promise<boolean>;
  at: { x: number; y: number };
  onClose: () => void;
  /** Says a note can't be put where it was asked for. */
  onNotHere: () => void;
}) {
  const [cell, setCell] = useState<string | null>(null);
  const [text, setText] = useState("");
  const had = useRef("");
  /** The words the spreadsheet wouldn't have, as the box was left, and why. */
  const [refused, setRefused] = useState<{ words: string; why: MessageKey } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  // Read once, as the box opens: what is being written isn't read over. The box has the keys from the start, unseen till
  // then: what is typed right after the keys that opened it is in it, in place of what the note said, as all of that is
  // chosen where nothing was.
  const typed = useRef(false), seen = useSeen(cell !== null);
  useEffect(() => {
    void Promise.all([cellFor(control), may]).then(([found, takes]) => {
      if (!takes) return onClose();
      // A cell of a workbook has a note or a comment with its replies: a note would take the comment's place.
      if (found.comment?.threaded) return onNotHere(), onClose();
      setCell(found.cell);
      const note = found.comment?.text ?? "";
      had.current = note;
      if (typed.current) return;
      setText(note);
      window.setTimeout(() => !typed.current && field.current?.select());
    }, () => onClose());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [control]);

  // Left before its cell is known, what was written is put on that as it is.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => void (leaving && cell && window.queueMicrotask(() => void leave())), [leaving, cell]); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = () => {
    const words = text.trim();
    if (!cell && words) return setLeaving(true);
    if (!cell || words === had.current.trim() || text === refused?.words) return onClose();
    return (words ? control.execute("review.newNote", { cell, text }) : control.execute("review.deleteComment", { cell })).then(onClose, (error) => {
      setRefused({ words: text, why: whyNot(error) });
      window.setTimeout(() => field.current?.focus());
    });
  };
  useGoesIn(cell !== null && text.trim() !== had.current.trim(), leave);
  // Kept on the screen: to the cell's right, or to its left near the edge.
  const left = Math.min(at.x, window.innerWidth - 234);
  const top = Math.min(at.y, window.innerHeight - 110);
  return (
    <>
      <div className="note-over" onPointerDown={() => void leave()} />
      <div className="note-box" style={{ left, top, opacity: seen ? undefined : 0 }}>
        <textarea ref={field} autoFocus value={text} placeholder={t("note.typeHere")} aria-label={t("insert.note")} onChange={(event) => ((typed.current = true), setText(event.target.value))}
          onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), void leave())} />
        {refused && <p className="box-refused" role="alert">{t(refused.why)}</p>}
      </div>
    </>
  );
}
