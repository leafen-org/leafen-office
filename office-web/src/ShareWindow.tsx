// The drive's share window for the open file, whichever way it is asked for:
// a file that still has the name it was made with is asked for one first, as
// those it is shared with find it by its name. Skipped — by its button, Escape
// or a press outside — it is shared under the name it has.
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { shownFileName } from "@leafen/shared-web/fileNames";
import { rename } from "./api";
import { DriveDialog } from "./DriveDialog";
import { entered } from "./entered";
import { t } from "./i18n";
import { kindInfo, type HomeKind } from "./kinds";
import "./ask-window.css";
import "./drive-dialog.css";

/** A file's name in two: what it is called, and the ending it keeps. */
const parts = (name: string): [string, string] => {
  const ending = /\.[a-z0-9]{1,5}$/iu.exec(name)?.[0] ?? "";
  return [name.slice(0, name.length - ending.length), ending];
};

export function ShareWindow({ fileId, name, home, mayRename, onNamed, onFailed, onClose }: {
  fileId: string;
  name: string;
  home: HomeKind | null;
  mayRename: boolean;
  /** The file has another name; the head hears of it by the drive's changes too. */
  onNamed?: (name: string) => void;
  onFailed: (error: unknown) => void;
  onClose: () => void;
}) {
  const [stem, ending] = parts(name);
  const [step, setStep] = useState<"name" | "naming" | "share">(() => (home && mayRename && stem === t(kindInfo[home].untitled) ? "name" : "share"));
  const [written, setWritten] = useState(stem);
  const save = () => {
    const next = written.trim();
    if (next === stem) return setStep("share");
    // Named at once, the window for it gone; the share window comes once the drive has the name it says.
    const whole = `${next}${ending}`;
    setStep("naming");
    onNamed?.(shownFileName(whole));
    rename(fileId, whole).then(() => setStep("share"), (error: unknown) => (onNamed?.(name), onFailed(error), setStep("name")));
  };
  if (step === "share") return <DriveDialog fileId={fileId} which="share" onClose={onClose} />;
  if (step === "naming") return <div className="drive-wait" data-shares aria-busy="true" />;
  return <NameFirst value={written} onWritten={setWritten} onSkip={() => setStep("share")} onSave={save} />;
}

function NameFirst({ value, onWritten, onSkip, onSave }: { value: string; onWritten: (name: string) => void; onSkip: () => void; onSave: () => void }) {
  // The name it has is all chosen: it only stands in for the one asked for.
  const box = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => (box.current?.focus(), box.current?.select()), []);
  const keys = useCallback((event: React.KeyboardEvent) => {
    if (!fieldEscape(event)) return;
    event.preventDefault();
    event.stopPropagation();
    onSkip();
  }, [onSkip]);
  const named = value.trim() !== "";
  return (
    <div className="scrim" onClick={onSkip}>
      <div className="dialog ask name-first" role="dialog" aria-modal="true" aria-labelledby="name-first-title" onClick={(event) => event.stopPropagation()} onKeyDown={keys}>
        <h2 id="name-first-title">{t("share.nameFirst")}</h2>
        <label className="field">
          <span>{t("share.nameFirstSaid")}</span>
          <input ref={box} type="text" value={value} onChange={(event) => onWritten(event.target.value)}
            onKeyDown={(event) => entered(event) && named && (event.preventDefault(), onSave())} />
        </label>
        <div className="dialog-buttons">
          <button type="button" className="pill" onClick={onSkip}>{t("share.nameSkip")}</button>
          <button type="button" className="pill primary" disabled={!named} onClick={onSave}>{t("share.nameSave")}</button>
        </div>
      </div>
    </div>
  );
}
