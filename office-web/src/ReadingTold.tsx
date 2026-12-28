// What is said while the editor's engine makes a print or a download of a file
// only read (readingPrint.tsx): how far that is, with a way out of it where it
// takes long, or that the editor couldn't be had, with another try.
import { useEffect, useState } from "react";
import { CloseIcon } from "@leafen/shared-web/icons";
import { t } from "./i18n";

/** How long one waits before a way out is offered: most are made by then, the engine already here. */
const LONG_MS = 15_000;

/** `again` tries once more what couldn't be done; without it, `said` is of something on its way. */
export function ReadingTold({ said, again, onClose }: { said: string; again: (() => void) | null; onClose: () => void }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (again) return;
    const timer = window.setTimeout(() => setLong(true), LONG_MS);
    return () => {
      window.clearTimeout(timer);
      setLong(false);
    };
  }, [again]);
  return (
    <div className="toast" role="status">
      {said}
      {again && <button type="button" onClick={again}>{t("editor.comeAgain")}</button>}
      {again && <button type="button" className="round small" aria-label={t("comments.close")} title={t("comments.close")} onClick={onClose}><CloseIcon size={18} /></button>}
      {!again && long && <button type="button" onClick={onClose}>{t("home.cancel")}</button>}
    </div>
  );
}
