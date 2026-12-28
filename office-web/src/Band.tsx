// The line under an editor's head: why the file is read and not edited, that
// the one who held it is done, or what happened to it — with what the person
// can do about it. One for every editor.
import { useState } from "react";
import { CloseIcon } from "@leafen/shared-web/icons";
import { CopyOpened } from "./CopyOpened";
import { t, type MessageKey } from "./i18n";
import type { SaveFailure } from "./saveFailure";
import { outsideAddress } from "./kinds";
import { FailureButton, useOwnerLetter } from "./OwnerLetter";
import { holderNote, type Holder } from "./presence";
import { closable, saysApart } from "./reopen";

type Said = {
  fileId: string;
  /** Why what was changed isn't saved: said over anything else, till it is. */
  failing?: SaveFailure | null;
  /** Whoever held the file let it go, and no one has taken it since. */
  free: boolean;
  banner: MessageKey | null;
  /** What is said where there is no banner: what the file's maker holds back of it, or what of it the editor doesn't take (openedUnlike.ts). */
  said?: string;
  /** Closes what is said, where the person may. */
  onSaidClose?: () => void;
  /** Who holds the file while it is read; undefined before it is known. */
  holder: Holder | null | undefined;
  /** The copy what the person had changed is in, the file opened again as it is in the drive: its ID, "" where it isn't known; null where there is none. */
  apart: string | null;
  /** Why the editor gave way, kept on the page for whoever looks into it. */
  failure?: string;
  /** Takes the file from the person's own other window or device — not from an outside editor, which would lose what it hasn't saved. */
  onHere: () => Promise<boolean>;
  onClose: () => void;
};

export function Band(said: Said) {
  const { letter, write } = useOwnerLetter(said.fileId);
  return <><Line {...said} onLetter={write} />{letter}</>;
}

function Line({ fileId, failing, free, banner, said = "", onSaidClose, holder, apart, failure, onHere, onClose, onLetter }: Said & { onLetter: () => void }) {
  const [busy, setBusy] = useState(false);
  const kept = apart !== null && !(banner && saysApart.has(banner)) && ` ${t("editor.keptApart")}`;
  const copy = apart && <CopyOpened id={apart} className="pill" />;
  if (free) {
    return (
      <div className="office-banner" role="alert">
        {t("presence.free")}{kept}{" "}
        {copy}
        <button className="pill primary" onClick={() => window.location.reload()}>{t("presence.editNow")}</button>
      </div>
    );
  }
  if (failing) {
    return (
      <div className="office-banner" role="alert">
        {t(failing.why, { name: failing.who ?? "" })}{" "}
        <FailureButton failing={failing} className="pill" onLetter={onLetter} />
      </div>
    );
  }
  if (!banner && apart === null) return said ? <div className="office-banner" role="note">{said}{onSaidClose && <CloseButton onClose={onSaidClose} />}</div> : <div />;
  const here = async () => {
    setBusy(true);
    if (await onHere().catch(() => false)) return window.location.reload();
    setBusy(false);
  };
  const held = banner === "editor.lockedElsewhere" && holder !== undefined;
  return (
    <div className="office-banner" role="alert" data-error={failure || undefined}>
      {held ? holderNote(holder) : banner ? t(banner) : said}
      {kept}
      {copy}
      {held && holder?.me && !holder.beside && !holder.outsideEditor && <button className="pill" disabled={busy} onClick={() => void here()}>{t("presence.editHere")}</button>}
      {held && holder?.outsideEditor && (
        <a className="pill" href={outsideAddress(holder.outsideEditor.id, fileId)}>{t("presence.joinIn", { editor: holder.outsideEditor.name })}</a>
      )}
      {(!banner || closable.has(banner)) && <CloseButton onClose={onClose} />}
    </div>
  );
}

const CloseButton = ({ onClose }: { onClose: () => void }) => (
  <button className="round small" aria-label={t("comments.close")} onClick={onClose}>
    <CloseIcon />
  </button>
);
