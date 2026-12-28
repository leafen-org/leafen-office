// The windows an editor's own work opens over it: what a save would lose, a
// file left untouched with changes not yet in the drive, one let go of after
// that, and what the editors are, told once; and what its stage says in place
// of the file.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { closeFirstTimeWindow, firstTimeWindowClosed } from "@leafen/shared-web/earlyAccess";
import { imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { idleRelease } from "./presence";
import { t, type MessageKey } from "./i18n";
import type { LostCell } from "./engine";
import { listed } from "./joined";

export type Keeping = "copy" | "original" | "cancel";

const minutes = Math.round(idleRelease / 60_000);

/** A cell by its sheet and place, as a formula names it. */
export const cellName = (sheet: string, ref: string): string => `${/^[\p{L}\p{N}_]+$/u.test(sheet) ? sheet : `'${sheet.replaceAll("'", "''")}'`}!${ref}`;

/** The cells a save would lose formatting in, a few of them. */
function cellNames(lost: LostCell[]): string {
  const named = lost.slice(0, 5).map(({ sheet, ref }) => cellName(sheet, ref));
  return lost.length > named.length ? `${listed(named)} …` : listed(named);
}

/** Asks how to save what the engine can't write back whole. */
export function AskKeeping({ lost, answer }: { lost: LostCell[]; answer: (how: Keeping) => void }) {
  return (
    <div className="scrim">
      <div className="dialog keep" role="dialog" aria-modal="true" aria-labelledby="keep-title" onKeyDown={(event) => event.key === "Escape" && (event.preventDefault(), answer("cancel"))}>
        <h2 id="keep-title">{t(lost.length ? "keep.title" : "keep.titleUnjudged")}</h2>
        <p>{lost.length ? t("keep.body", { cells: cellNames(lost) }) : t("keep.bodyUnjudged")}</p>
        <div className="keep-choices">
          <button className="keep-choice" autoFocus onClick={() => answer("copy")}>
            <strong>{t("keep.copy")}</strong>
            <span className="muted">{t("keep.copyHint")}</span>
          </button>
          <button className="keep-choice" onClick={() => answer("original")}>
            <strong>{t("keep.original")}</strong>
            <span className="muted">{t("keep.originalHint")}</span>
          </button>
        </div>
        <div className="dialog-buttons">
          <button className="pill" onClick={() => answer("cancel")}>{t("keep.cancel")}</button>
        </div>
      </div>
    </div>
  );
}

export function UnsavedAtIdle({ onKeep, onSave }: { onKeep: () => void; onSave: () => void }) {
  return (
    <div className="scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="unsaved-title" onKeyDown={(event) => event.key === "Escape" && onKeep()}>
        <h2 id="unsaved-title">{t("presence.notSavedTitle")}</h2>
        <p>{t("presence.notSaved", { minutes })}</p>
        <div className="dialog-buttons">
          <button className="pill" onClick={onKeep}>{t("presence.keepEditing")}</button>
          <button className="pill primary" autoFocus onClick={onSave}>{t("presence.saveAgain")}</button>
        </div>
      </div>
    </div>
  );
}

export function Released() {
  return (
    <div className="scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-label={t("presence.resume")}>
        <p>{t("presence.released", { minutes })}</p>
        <div className="dialog-buttons">
          <button className="pill primary" autoFocus onClick={() => window.location.reload()}>{t("presence.resume")}</button>
        </div>
      </div>
    </div>
  );
}

// The introduction shows once an account, on whichever of its devices the person first opens an Office file: the account
// keeps that it was read, and this browser by the account (shared-web earlyAccess.tsx), so that another person here has it too.

/**
 * Whether to introduce the editors, once the account has said and the file is there to edit (`ready`), and the way to say
 * they were introduced. Not to one who began to write while the file opened: a window coming up under their hands took
 * the rest of what they typed, and a space pressed its button. It waits for the next file they open.
 */
export function useIntroduction(ready: boolean): [boolean, (shown: boolean) => void] {
  const [wanted, setWanted] = useState(false);
  const [shown, setShown] = useState(false);
  const wrote = useRef(false);
  useLayoutEffect(() => {
    const heard = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey && (event.key.length === 1 || imeComposing(event))) wrote.current = true;
    };
    window.addEventListener("keydown", heard, true);
    return () => window.removeEventListener("keydown", heard, true);
  }, []);
  useEffect(() => {
    const asked = new AbortController();
    void firstTimeWindowClosed("officeIntro", asked.signal)
      .then((closed) => !closed && !asked.signal.aborted && setWanted(true), () => undefined);
    return () => asked.abort();
  }, []);
  useEffect(() => {
    if (wanted && ready) setShown(!wrote.current);
  }, [wanted, ready]);
  return [shown, setShown];
}

export function Introduction({ onClose }: { onClose: () => void }) {
  const read = () => (closeFirstTimeWindow("officeIntro"), onClose());
  return (
    <div className="scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-label={t("intro.title")} onKeyDown={(event) => event.key === "Escape" && read()}>
        <h2>{t("intro.title")}</h2>
        <p>{t("intro.body")}</p>
        <div className="dialog-buttons">
          <button className="pill primary" autoFocus onClick={read}>{t("intro.ok")}</button>
        </div>
      </div>
    </div>
  );
}

/** Why the file isn't opened, with the way to it in the drive where there is one. */
export function StageSaid({ fileId, said }: { fileId: string; said: { key: MessageKey; values?: Record<string, string> } }) {
  return (
    <div className="office-message">
      <p>{t(said.key, said.values)}</p>
      {said.key !== "home.off" && <a className="pill" href={`/drive/file/d/${encodeURIComponent(fileId)}/view`}>{t("editor.openInDrive")}</a>}
    </div>
  );
}
