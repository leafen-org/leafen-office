// The toolbar's 'View only' of a file only read, or 'Comment only' of one who may
// comment on it too: pressed, a card under it says what they can do with the file
// and asks the owner for edit access by its button. One who may edit the file,
// reading it here for another cause, is only told so.
import { useEffect, useRef, useState } from "react";
import { EyeIcon } from "@leafen/shared-web/icons";
import { sidesOf } from "@leafen/shared-web/readingSides";
import { sentencePlaces } from "@leafen/shared-web/sentencePlaces";
import { t, type MessageKey } from "../i18n";
import { ToolMark } from "./icons";

export function ReadingPill({ label, comments = false, deck = false, onAsk }: {
  label: MessageKey;
  /** They may comment on it. */
  comments?: boolean;
  /** The file is a presentation, whose button is of another colour than a workbook's. */
  deck?: boolean;
  onAsk?: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ start: number; top: number } | null>(null);
  useEffect(() => {
    if (!at) return;
    const away = (event: PointerEvent) => {
      if (!card.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setAt(null);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [at]);
  const mark = comments ? <ToolMark name="suggesting" /> : <EyeIcon size={20} />;
  if (!onAsk) return <span className="reading-pill">{mark}{t(label)}</span>;
  return (
    <>
      <button ref={button} type="button" className="reading-pill" aria-haspopup="dialog" aria-expanded={at !== null}
        onClick={() => setAt(at ? null : ((box) => ({ start: sidesOf(box).start, top: box.bottom }))(button.current!.getBoundingClientRect()))}>
        {mark}{t(label)}
      </button>
      {at && (
        <div ref={card} className="reading-card" role="dialog" aria-label={t(label)} style={{ insetInlineStart: at.start, top: at.top }}
          onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), setAt(null), button.current?.focus())}>
          <p>{sentencePlaces({ view: <b>{t(comments ? "reading.comment" : "reading.view")}</b> }, (at) => t("reading.card", at))}</p>
          <button type="button" className={deck ? "reading-ask of-deck" : "reading-ask"} autoFocus onClick={() => (setAt(null), onAsk())}>{t("reading.askEdit")}</button>
        </div>
      )}
    </>
  );
}
