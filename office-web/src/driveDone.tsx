// What one of the drive's windows for the file did, once it has closed (DriveDialog.tsx). Its frame stays, out of sight,
// till the drive has done what was pressed in it: a move shows as it is pressed and is asked of the server after, and a
// frame gone by then took the asking with it — the file stayed where it was, and nothing was said. The notice that is
// left then stands at the foot of the page on the left till it is put away or taken back with the drive's Undo, which its
// frame does and so stays for: a file moved to the wrong folder may be noticed late. Another window opened leaves it
// standing. What tells that it was taken back has nothing more to be pressed for, and goes by itself. One notice at a
// time: what the drive tells next takes its place, and what a frame is still doing it does to its end.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { CloseIcon } from "@leafen/shared-web/icons";
import { ownPlaceLink } from "@leafen/shared-web/ownPlaces";
import { anotherDriveFrame, letDriveFrameGo } from "./driveFrame";
import { t } from "./i18n";
import { takenBackFor } from "./motion";
import "./drive-notice.css";

/** What is said, whether the drive can undo it, and the drive's place it tells of. */
export type Notice = { text: string; undo: boolean; place?: string };
type Told = { leafenDrive?: string; closed?: boolean; undone?: boolean; notice?: string; undo?: boolean; place?: string };

/** The notice that stands, and the frame of the window that left it. */
let now: { frame: HTMLIFrameElement; notice: Notice } | null = null;
/** The frames the drive still does something in. */
const busy = new Set<HTMLIFrameElement>();
/** How many of them the drive was done with after they had closed. */
let finished = 0;
const watching = new Set<() => void>();
const tell = () => watching.forEach((heard) => heard());
const watch = (heard: () => void) => (watching.add(heard), () => void watching.delete(heard));
/** What each frame still here is heard by. */
const hearing = new Map<HTMLIFrameElement, (event: MessageEvent) => void>();

/** Lets go of a frame nothing more is wanted of: the drive does nothing in it, and no notice has an undo in it. */
function letGo(frame: HTMLIFrameElement): void {
  const heard = hearing.get(frame);
  if (!heard || busy.has(frame) || (now?.frame === frame && now.notice.undo)) return;
  window.removeEventListener("message", heard);
  hearing.delete(frame);
  letDriveFrameGo(frame);
}

function show(frame: HTMLIFrameElement, notice: Notice | null): void {
  const was = now;
  now = notice && { frame, notice };
  if (was) letGo(was.frame);
  letGo(frame);
  tell();
}

/** Takes the frame of a window that closed: with what it left said, undefined for nothing, or null while the drive still does what was pressed. */
export function finishDriveFrame(frame: HTMLIFrameElement, notice: Notice | null | undefined): void {
  // Out of sight, the keys go back to the document (keysBack.ts).
  frame.hidden = true;
  if (notice === undefined) return letDriveFrameGo(frame);
  const heard = (event: MessageEvent) => {
    if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
    const told = (event.data ?? {}) as Told;
    if (told.leafenDrive !== "framed" || !(told.closed || told.undone)) return;
    busy.delete(frame);
    if (told.closed) finished += 1;
    if (told.notice) {
      const left = { text: told.notice, undo: Boolean(told.closed && told.undo), place: told.place };
      if (told.undone) window.setTimeout(() => void (now?.notice === left && show(frame, null)), takenBackFor);
      return show(frame, left);
    }
    letGo(frame);
    tell();
  };
  hearing.set(frame, heard);
  window.addEventListener("message", heard);
  // This one may stay a while: the next window has one of its own ready.
  anotherDriveFrame();
  if (notice) return show(frame, notice);
  busy.add(frame);
}

/** The notice at the foot of the page; `onDone` hears that the drive has done what a window that had closed was pressed for. */
export function DriveNotice({ onDone }: { onDone: () => void }) {
  const done = useSyncExternalStore(watch, () => now);
  const times = useSyncExternalStore(watch, () => finished);
  const before = useRef(times);
  useEffect(() => {
    if (before.current === times) return;
    before.current = times;
    onDone();
  }, [times, onDone]);
  if (!done) return null;
  const { frame, notice } = done;
  // Pressed once; the frame tells when it is undone, or why it wasn't.
  const undo = () => {
    busy.add(frame);
    frame.contentWindow?.postMessage({ leafenDrive: "undo" }, window.location.origin);
    show(frame, { ...notice, undo: false });
  };
  return (
    <div className="toast mode-toast drive-notice" role="status">
      <span>{notice.text}</span>
      {notice.place && <a {...ownPlaceLink(notice.place)}>{t("editor.openInDrive")}</a>}
      {notice.undo && <button type="button" onClick={undo}>{t("home.undo")}</button>}
      <button type="button" className="round small" aria-label={t("comments.close")} title={t("comments.close")} onClick={() => show(frame, null)}><CloseIcon size={18} /></button>
    </div>
  );
}
