// The drive's dialogs for the file — Share, Move, Version history, picking a
// folder — over the editor's page: in a frame of the drive's own screens
// covering the page, see-through but for the dialog and its scrim (drive-web
// views/Framed.tsx). The frame is the one loaded ahead for the file where it is
// ready (driveFrame.ts), told which dialog to open, which it draws at once;
// else one of its own, which loads the drive first. It goes when the drive says
// the dialog closed, but one that still has the drive do what was pressed, or
// left a notice, is taken over by driveDone.tsx. Till the drive says the dialog
// shows, the frame is unseen — the drive's screens, starting in it, are opaque
// before they know they are framed, and covered the whole editor — and the page
// is dimmed at once instead, with a spinner where the dialog takes more than a
// moment, or the word that the drive can't be reached, till it can; Escape or a press on it closes it meanwhile.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { ownPageDrawn } from "@leafen/shared-web/ownFrameCame";
import { DriveAway } from "./DriveAway";
import { finishDriveFrame } from "./driveDone";
import { letDriveFrameGo, ownDriveFrame, takeDriveFrame } from "./driveFrame";
import { t } from "./i18n";
import "./drive-dialog.css";

/** The drive's sharing windows, which dim the page deeper than its others do (drive-web styles-dialogs.css). */
const shares: ReadonlySet<DriveDialogKind> = new Set(["share", "request", "letter", "storage"]);

/** How long a frame loaded may say nothing of its dialog before it is shown anyway. */
const SILENT_MS = 5000;

export type DriveDialogKind = "share" | "request" | "letter" | "storage" | "move" | "shortcut" | "versions" | "activity" | "folder";
export type Folder = { id: string; name: string };

type Told = { leafenDrive?: string; shown?: boolean; /** Its dialog closed: `closing` where the drive still does what was pressed in it. */ closing?: boolean; closed?: boolean; notice?: string; undo?: boolean; place?: string; folder?: Folder };

export function DriveDialog({ fileId, which, onClose, onFolder }: {
  fileId: string;
  which: DriveDialogKind;
  /** The dialog is gone. */
  onClose: () => void;
  onFolder?: (folder: Folder) => void;
}) {
  // The page's own element, whichever loaded it: it outlives the dialog while the drive does what was pressed.
  const frame = useRef<HTMLIFrameElement | null>(null);
  const wait = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [again, setAgain] = useState<(() => void) | null>(null);
  useLayoutEffect(() => {
    const ahead = takeDriveFrame(fileId);
    const taken = ahead ?? ownDriveFrame(fileId, which, { came: () => setLoaded(true), away: (now) => setAgain(() => now) });
    taken.title = which;
    frame.current = taken;
    if (ahead) {
      taken.contentWindow?.postMessage({ leafenDrive: "open", dialog: which }, window.location.origin);
      setLoaded(true);
    }
    return () => {
      if (frame.current === taken) letDriveFrameGo(taken);
    };
    // Taken once, as the dialog comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Unseen till the dialog shows.
  useLayoutEffect(() => void frame.current?.toggleAttribute("data-waiting", !shown), [shown]);
  useEffect(() => {
    const heard = (event: MessageEvent) => {
      const from = frame.current;
      if (!from || event.origin !== window.location.origin || event.source !== from.contentWindow) return;
      const told = (event.data ?? {}) as Told;
      if (told.leafenDrive !== "framed") return;
      if (told.shown) setShown(true);
      if (told.folder) onFolder?.(told.folder);
      if (!told.closing && !told.closed) return;
      frame.current = null;
      finishDriveFrame(from, told.closing ? null : told.notice ? { text: told.notice, undo: Boolean(told.undo), place: told.place } : undefined);
      onClose();
    };
    window.addEventListener("message", heard);
    return () => window.removeEventListener("message", heard);
  }, [onClose, onFolder]);
  // Keys go to the dialog as soon as it's there; till then the dimmed page has them, and Escape closes it.
  useEffect(() => {
    if (shown) {
      frame.current?.focus();
      return;
    }
    wait.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (!fieldEscape(event)) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [shown, onClose]);
  // A drive that says nothing of its dialog, or doesn't open one, isn't waited for long: with nothing drawn, it is still coming.
  useEffect(() => {
    if (!loaded || shown) return;
    const timer = window.setInterval(() => { if (frame.current && ownPageDrawn(frame.current)) setShown(true); }, SILENT_MS);
    return () => window.clearInterval(timer);
  }, [loaded, shown]);
  if (shown) return null;
  return (
    <div ref={wait} className="drive-wait" data-shares={shares.has(which) || undefined} tabIndex={-1} aria-busy={!again} aria-label={again ? undefined : t("app.loading")} onClick={onClose}>
      {again ? <DriveAway again={again} /> : <span className="drive-wait-spinner" />}
    </div>
  );
}
