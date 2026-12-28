// What a save that failed asks of someone: where the person can do something about it a link there, and where only the
// file's owner can — their storage is full — a letter to them, the drive's own window over the editor (DriveDialog.tsx).
// The window isn't the line's or the card's that offers it: it stays while its letter is written, though a save goes
// through meanwhile or the card closes.
import { useCallback, useState, type ReactNode } from "react";
import { DriveDialog } from "./DriveDialog";
import { t } from "./i18n";
import type { SaveFailure } from "./saveFailure";

/** The letter's window, for a component to draw whatever else it shows, and what opens it. */
export function useOwnerLetter(fileId: string): { letter: ReactNode; write: () => void } {
  const [writing, setWriting] = useState(false);
  const write = useCallback(() => setWriting(true), []);
  const close = useCallback(() => setWriting(false), []);
  return { letter: writing && <DriveDialog fileId={fileId} which="storage" onClose={close} />, write };
}

/** The button of a save that failed, where something can be done about it. */
export function FailureButton({ failing, className, onLetter }: { failing: SaveFailure; className: string; onLetter: () => void }) {
  if (failing.tellOwner) return <button className={className} onClick={onLetter}>{t("saveFailed.tellOwner")}</button>;
  return failing.go ? <a className={className} href={failing.go.at} target="_blank" rel="noopener">{t(failing.go.label)}</a> : null;
}
