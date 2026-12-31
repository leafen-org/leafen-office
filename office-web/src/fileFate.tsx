// What becomes of an open file elsewhere while an editor has it, told within
// seconds — in the editors of every kind, the Hangul one too. The editor hears
// the drive's changes the way the drive's lists do (shared-web
// driveChanges.ts), looks at the file again as a save of it is refused, and
// once as it opens (from a list read before it went):
// - Put in the trash: a window over the file, which no one edits from there —
//   its owner may take it out of the trash, and anyone else may make a copy
//   to keep it. What was typed before it went is saved in it; taken out, the
//   window goes and the person goes on.
// - Renamed: the head shows its new name.
// - Locked, by hand or as all its reviewers approved it: a band over the head
//   says so, and the file is read in its editor's place (`read`), with no
//   window over it, so that a comment being written stays to be read and
//   copied; let go of as one out of reach is, what the drive couldn't take
//   kept in a copy, which the band names and opens.
// - Out of the person's reach — no longer theirs to change, or to see, or
//   deleted for good: a band over the head and a window saying their access
//   changed. The file is let go of, and what they changed here and the drive
//   couldn't take is kept in a copy in their My Drive, which the window names
//   and opens, as Leafen keeps changes the file can no longer take — on this
//   device till the copy is made (unsentCopies.ts), and as a download too
//   where the copy waits or this device can't keep it. Of a file they might
//   not take, it goes to the file's owner or stays on this device, and is no
//   download.
// - Its pages wanted for its readers, who may see it and not take it — barred
//   from that on another screen or by an agent, or one of them waiting for
//   them: the editor makes them (`pagesWanted`, pages.ts), as it does as it
//   opens, within moments rather than once the file is next opened.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { isFileLocked, type FileApproved } from "@leafen/shared-web/approvalStanding";
import { followDriveChanges, someHolding, someLeft } from "@leafen/shared-web/driveChanges";
import { CloseIcon, FolderIcon, InfoIcon } from "@leafen/shared-web/icons";
import { hearServer } from "@leafen/shared-web/openOnServer";
import { ownPlaceLink } from "@leafen/shared-web/ownPlaces";
import { fileNameInLine, shownFileName } from "@leafen/shared-web/fileNames";
import { joinSentences } from "@leafen/shared-web/sentenceGap";
import type { Leaving, Unsaved } from "./AccountMenu";
import { copyVersion, driveGet, folderOf, trash } from "./api";
import { copyName } from "./copyName";
import { downloadUnsaved } from "./download";
import { putDraftsIn } from "./drafts";
import { DriveDialog, type Folder } from "./DriveDialog";
import { forgetEntered } from "./enteredKept";
import { forgetTyped } from "./typedAhead";
import { holdKeys } from "./holdKeys";
import { t } from "./i18n";
import { editorAddress, engineOf, homeAddress, homeOf, kindInfo } from "./kinds";
import { localeSaved } from "./sheetFileLocale";
import { letGoHere, sendLeftSaves } from "./leftSaves";
import type { ReadInPlace } from "./readInPlace";
import { Refusal, saidOf } from "./refusals";
import type { SaveState } from "./saves";
import { TRASH_GUIDE } from "./trashGuide";
import { keepInCopy, sendKeptCopies, type Copied, type Went } from "./unsentCopies";
import { signedInAs } from "./whose";
import type { DriveFacts } from "./wopi";
import "./copy.css";

export type FateFacts = FileApproved & { name?: string; mimeType?: string; trashed?: boolean;
  capabilities?: { canEdit?: boolean; canTrash?: boolean; canRemoveContentRestriction?: boolean; canDownload?: boolean } & MayComment; leafenPagesWanted?: boolean };
/** What says whether the person comments on the file, or would but for its lock. */
export type MayComment = { canComment?: boolean; canReadRevisions?: boolean; leafenCommentsUnlocked?: boolean };
type Fate = { kind: "here" } | { kind: "trashed"; mine: boolean } | { kind: "lost"; locked: boolean; /** Its lock was let go of since. */ free?: boolean };
type Kept = Went | "nothing" | "lost" | null;
type Unsent = (Pick<Unsaved, "bytes" | "name"> & Partial<Unsaved>) | null;

const FIELDS = "name,mimeType,trashed,headRevisionId,contentRestrictions(readOnly),capabilities(canEdit,canTrash,canRemoveContentRestriction,canComment,canReadRevisions,leafenCommentsUnlocked,canDownload),leafenPagesWanted";
/** What an editor whose file was let go of still has to save, or to let go of. */
const nothingLeft: Leaving = { settle: async () => true, finish: async () => true, letGo: async () => undefined, unsaved: async () => null };
const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
/** How long at most a window over the file waits for what is being written in it — a cell, a comment's card — to be put in, which its editor does only while it has the keys. */
const writtenMost = 1_000;
/** The files put in the trash from their own page's File menu, which tells it in its own window (useFilePage.tsx). */
export const trashedHere = new Set<string>();

/**
 * Follows the open file for an editor's page and answers what the page draws
 * of it, nothing while it is as it was, and whether it is out of reach: that says why nothing more is saved. `reads`: it was
 * locked, and is read now in its editor's place. `unsent` is what the last save that failed had; `leaving` saves what is
 * unsaved and lets the file go; `read` draws it to read.
 */
export function useFileFate({ user, fileId, name, facts, phase, released, state, unsent, leaving, read, onNamed, onFile, pagesWanted }: {
  /** Whose the editor is: what it couldn't save goes in a copy of theirs. */
  user: string;
  fileId: string;
  name: string;
  facts: DriveFacts | null;
  phase: string;
  released: boolean;
  state: SaveState;
  unsent: { bytes: Uint8Array; name: string } | null;
  leaving: () => Leaving | null;
  read: ReadInPlace;
  onNamed: (name: string) => void;
  /** Hears the file as the drive has it, once as it is shown and at each change of it. */
  onFile: (file: FateFacts) => void;
  /** Has the file's pages made, as the drive says they are wanted of the person. */
  pagesWanted: { readonly current: () => void };
}): { shown: ReactNode; lost: boolean; reads: boolean } {
  const [fate, setFate] = useState<Fate>({ kind: "here" });
  const [kept, setKept] = useState<Kept>(null);
  // What went into the copy, or would have: to download where the copy waits or couldn't be made.
  const [left, setLeft] = useState<Unsent>(null);
  // Whether they might take it while it was theirs to change: what becomes of it since says nothing of what they have here.
  const held = useRef(false);
  if (fate.kind === "here") held.current = facts?.capabilities?.canDownload === false;
  // Whether the file, locked, is read in its editor's place: null till it is drawn, false where it can't be.
  const [reads, setReads] = useState<boolean | null>(null);
  // Copies a page that went before it made them are made now, and saves pages left on the way sent (but this file's, its opening's).
  useEffect(() => sendKeptCopies(user), [user]);
  const opening = useRef(fileId).current;
  useEffect(() => sendLeftSaves(user, opening), [user, opening]);
  const shown = phase === "editing" || phase === "reading";
  const now = useRef({ name, editing: phase === "editing" && !released, onNamed, onFile, pagesWanted, unsent, read, reads });
  now.current = { name, editing: phase === "editing" && !released, onNamed, onFile, pagesWanted, unsent, read, reads };
  // The file as the drive has it now, null where the person can't reach it; one out of reach stays so, but one that was
  // locked, which is read since, may be let go of, put in the trash or go like any other read.
  const judge = useCallback((file: FateFacts | null) => {
    if (file) now.current.onFile(file);
    // Its name as it shows (shownFileName): the fields asked of it here carry no MIME type for its answer to be read so.
    const named = shownFileName(file?.name ?? "");
    if (named && named !== now.current.name) now.current.onNamed(named);
    setFate((was): Fate => {
      if (was.kind === "lost" && !(was.locked && now.current.reads)) return was;
      if (was.kind === "lost" && file && !file.trashed) return was.free === !isFileLocked(file) ? was : { ...was, free: !isFileLocked(file) };
      if (!file || (file.capabilities?.canEdit === false && now.current.editing && !file.trashed)) return { kind: "lost", locked: !!file && isFileLocked(file) };
      // Theirs is one they may trash: a shared drive's contributor restores it from the trash, and is told here as whom it is shared with.
      if (file.trashed) return was.kind === "trashed" ? was : { kind: "trashed", mine: file.capabilities?.canTrash === true };
      return was.kind === "here" ? was : { kind: "here" };
    });
  }, []);
  const look = useCallback(async () => {
    // Asked as another account signed in here since, the drive says what is there for them (whose.ts).
    if (!signedInAs(user)) return;
    try {
      judge(await driveGet<FateFacts>(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=${FIELDS}`));
    } catch (error) {
      // Only the drive's own word that it isn't there for them: a network away says nothing of the file.
      if (!signedInAs(user)) return;
      if (error instanceof Refusal && (error.status === 404 || error.status === 403)) judge(null);
    }
  }, [fileId, judge, user]);
  useEffect(() => {
    if (!shown) return;
    // Read again though its facts were read as it began to open: what became of it while its editor came is in no change
    // heard from here on, as the list is followed from where it is now.
    void look();
    // And as the page is shown again after a while away: what a rule came to keep in the file is among the changes only
    // of one opened lately.
    const stop = hearServer("drive", (why) => void (why === "opened" && look()));
    const unfollow = followDriveChanges<FateFacts>(driveGet, FIELDS, (changes) => {
      const last = changes.filter((one) => one.fileId === fileId).at(-1);
      if (last?.file?.leafenPagesWanted) now.current.pagesWanted.current();
      // Something else gone from the person's reach may be a folder or a shared drive the file was in, and one changed may be their role there.
      if (last && signedInAs(user)) void (last.removed || !last.file ? look() : judge(last.file));
      else if (someLeft(changes) || someHolding(changes)) void look();
    });
    return () => (stop(), unfollow());
  }, [shown, fileId, look, judge, user]);
  // A save refused may be the file gone from under the editor.
  useEffect(() => void (state === "failed" && shown && look()), [state, shown, look]);
  // Whether a window may be over the file: what was being written is in it, or an editor hasn't it.
  const [over, setOver] = useState(false);
  // In the trash, the file is no one's to edit from here: what was typed before is saved, and the keys stay off it.
  useEffect(() => {
    if (fate.kind !== "trashed") return;
    let live = true;
    const free = holdKeys(), at = leaving();
    const saved = at?.settle();
    void Promise.race([saved, pause(writtenMost)]).then(() => live && setOver(true));
    return () => {
      live = false;
      free();
      setOver(false);
    };
  }, [fate.kind, leaving]);
  // Out of reach: the file let go, and what it couldn't take kept in a copy of the person's own. Locked, it is read then.
  const locked = fate.kind === "lost" && fate.locked;
  useEffect(() => {
    if (fate.kind !== "lost") return;
    let live = true;
    const free = holdKeys();
    void (async () => {
      const at = leaving();
      const readOn = async (saved: boolean) => {
        const show = locked ? await now.current.read(saved).catch(() => null) : null;
        if (!live || !locked) return;
        setReads(show !== null);
        if (!show) return;
        if (at) Object.assign(at, nothingLeft);
        free();
        window.requestAnimationFrame(show);
      };
      // A save the drive doesn't answer is waited for a while only (saves.ts settle): its file is out of reach now.
      // With it what is still being written in the file's own boxes, which would go with its editor.
      const saved = at ? putDraftsIn().then(at.finish) : Promise.resolve(true);
      void Promise.race([saved, pause(writtenMost)]).then(() => live && setOver(true));
      const all = await saved;
      await at?.letGo();
      if (all) return void (live && (setKept("nothing"), await readOn(true)));
      // What the drive hasn't of what was changed here, as the editor has it now: a save on its way, or waiting its turn
      // behind one, has it too. Else the save that failed leaves what it had a moment after it does.
      let left: Unsent | undefined = await at?.unsaved().catch(() => null);
      for (let wait = 0; wait < 20 && !left && !now.current.unsent; wait++) await pause(50);
      left ??= now.current.unsent;
      // A workbook's cells kept here till a save had them, and a document's last words, are in the copy, or waiting with it, from the moment that is.
      const copied = async () => (await left?.copied?.(), await Promise.all([forgetEntered(user, fileId), forgetTyped(user, fileId), letGoHere(user, fileId)]));
      const copy = left
        ? await keepInCopy(user, fileId, left.bytes, left.name, facts?.mimeType ?? "", await localeSaved(engineOf(facts?.mimeType ?? "", left.name)), held.current, left.id, copied)
        : "lost";
      if (!live) return;
      setLeft(left);
      setKept(copy);
      // Kept nowhere, what was changed stays in sight in its editor.
      if (copy === "lost") setReads(false);
      else await readOn(false);
    })();
    return () => {
      live = false;
      free();
      setOver(false);
    };
  }, [fate.kind, locked, leaving, facts?.mimeType, user, fileId]);
  const home = facts ? homeOf(facts.mimeType) : null;
  const drawn = (shown: ReactNode) => ({ shown, lost: fate.kind === "lost" || reads === true, reads: reads === true });
  if (fate.kind === "trashed" && (!over || (fate.mine && trashedHere.has(fileId)))) return drawn(null);
  if (fate.kind === "trashed") return drawn(fate.mine
    ? <InTrash name={name} home={home} onTakeOut={() => void trash(fileId, false).then(() => setFate({ kind: "here" }), () => undefined)} />
    : <InOwnersTrash fileId={fileId} name={name} home={home} mayShare={facts?.capabilities?.canShare === true} settle={() => leaving()?.finish() ?? Promise.resolve(true)} />);
  if (fate.kind !== "lost") return drawn(null);
  const its = { kept, home, unsent: left ?? unsent, held: held.current };
  return drawn(fate.locked ? <Locked {...its} reads={reads} free={fate.free === true} /> : <AccessChanged {...its} over={over} />);
}

const reload = () => window.location.reload();

/** The person's own file, put in the trash in another tab or by an agent. */
function InTrash({ name, home, onTakeOut }: { name: string; home: ReturnType<typeof homeOf>; onTakeOut: () => void }) {
  return (
    <div className="scrim">
      <div className="dialog said" role="alertdialog" aria-modal="true" aria-labelledby="fate-title">
        <h2 id="fate-title">{t("fate.inTrash")}</h2>
        <div className="fate-words">
          <p>{t("fate.inTrashSaid", { name })}</p>
          <p>{t("fate.takeOutToOpen")} <a href={TRASH_GUIDE} target="_blank" rel="noreferrer noopener">{t("fate.learnMore")}</a></p>
        </div>
        <div className="dialog-buttons">
          {home && <a className="pill text" href={homeAddress(home)}>{t("menu.toKindHome", { kind: t(kindInfo[home].title) })}</a>}
          <button type="button" className="pill primary" autoFocus onClick={onTakeOut}>{t("menu.takeOut")}</button>
        </div>
      </div>
    </div>
  );
}

/** Someone else's file the person edits, put in its owner's trash: a copy keeps it. */
function InOwnersTrash({ fileId, name, home, mayShare, settle }: {
  fileId: string; name: string; home: ReturnType<typeof homeOf>; mayShare: boolean; settle: () => Promise<boolean>;
}) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [picking, setPicking] = useState(false);
  const [same, setSame] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const picked = useCallback(() => setPicking(false), []);
  useEffect(() => void folderOf(undefined).then((found) => setFolder((chosen) => chosen ?? found), () => undefined), []);
  const make = async () => {
    if (!folder || busy) return;
    setBusy(true);
    try {
      await settle();
      const made = await copyVersion(fileId, null, copyName(name), folder.id, same && mayShare, true);
      const kind = homeOf(made.mimeType);
      window.location.assign(kind ? editorAddress(kind, made.id) : `/drive/file/d/${encodeURIComponent(made.id)}/view`);
    } catch (error) {
      setFailed(t("home.failed", { message: saidOf(error) }));
      setBusy(false);
    }
  };
  return (
    <div className="scrim">
      <div className="dialog copy-window" role="alertdialog" aria-modal="true" aria-labelledby="fate-title" tabIndex={-1} autoFocus>
        <h2 id="fate-title">{t("fate.ownersTrash")}</h2>
        <p>{t("fate.ownersTrashSaid")}</p>
        <p className="field-note">{t(home === "document" ? "copy.commentsAndSuggestions" : "copy.comments")}</p>
        <div className="field">
          <span>{t("versions.folder")}</span>
          <button type="button" className="pill folder-chip" onClick={() => setPicking(true)}>
            <FolderIcon size={18} />
            {folder?.name ?? t("app.loading")}
          </button>
        </div>
        {mayShare && (
          <label className="check-line">
            <input type="checkbox" checked={same} onChange={(event) => setSame(event.target.checked)} />
            {t("versions.samePeople")}
          </label>
        )}
        {failed && <p role="alert">{failed}</p>}
        <div className="dialog-buttons">
          {home && <a className="pill" href={homeAddress(home)}>{t("menu.toHome")}</a>}
          <button type="button" className="pill primary" disabled={busy || !folder} onClick={() => void make()}>{t("versions.makeCopy")}</button>
        </div>
      </div>
      {picking && <DriveDialog fileId={fileId} which="folder" onClose={picked} onFolder={setFolder} />}
    </div>
  );
}

type Its = { kept: Kept; home: ReturnType<typeof homeOf>; unsent: Unsent; /** The file might not be taken by them. */ held: boolean };
const inCopy = (kept: Kept): Copied | null => (kept && typeof kept === "object" ? kept : null);
/** Where what wasn't saved went; "" for nothing. */
const keptSaid = ({ kept, held }: Its) => {
  const copy = inCopy(kept);
  if (copy) return t(copy.beside ? "fate.keptBeside" : "fate.keptInCopy", { name: fileNameInLine(copy.name) });
  if (kept === "waits") return t(held ? "fate.heldWaits" : "fate.keptHere");
  return kept === "left" ? t("fate.left") : kept === "kept" ? t("fate.heldHere") : kept === "lost" ? t("fate.notKept") : "";
};

/** Takes what wasn't saved: its copy opened — `beside` the page, or in it —, or a download where the copy waits, or isn't to be, of a file they might take. */
function Take({ kept, home, unsent, held, beside = false }: Its & { beside?: boolean }) {
  const copy = inCopy(kept), at = copy && editorAddress(home ?? "document", copy.id);
  if (at) return <a className="pill" {...(beside ? ownPlaceLink(at) : { href: at })}>{t("fate.openCopy")}</a>;
  return (kept === "waits" || kept === "lost") && unsent && !held
    ? <button type="button" className="pill" onClick={() => downloadUnsaved(unsent.bytes, unsent.name)}>{t("menu.download")}</button> : null;
}

/** The file was locked as it was edited: a band says so, and where what wasn't saved went — with the way to read it, where it isn't read in its editor's place. */
function Locked({ reads, free, ...its }: Its & { reads: boolean | null; /** The lock was let go of since, which the page says by itself (fileLock.tsx). */ free: boolean }) {
  const [closed, setClosed] = useState(false);
  const said = joinSentences([!free && t("fate.locked"), reads === false && t("fate.lockedSaid"), keptSaid(its)]);
  if (closed || !said) return null;
  return (
    <div className="office-banner fate-band" role="alert">
      <InfoIcon size={20} />
      <span>{said}</span>
      <Take {...its} beside />
      {reads === false && <button type="button" className="pill" onClick={reload}>{t("fate.reload")}</button>}
      {reads && <button type="button" className="round small" aria-label={t("comments.close")} title={t("comments.close")} onClick={() => setClosed(true)}><CloseIcon /></button>}
    </div>
  );
}

/** The person can no longer change the file, or reach it: a band and a window say so, and where what wasn't saved went. */
function AccessChanged({ over, ...its }: Its & { /** The window shows. */ over: boolean }) {
  const said = keptSaid(its);
  return (
    <>
      <div className="office-banner fate-band" role="alert">
        <InfoIcon size={20} />
        <span>{t("fate.accessChanged")}</span>
        <button type="button" className="pill" onClick={reload}>{t("fate.reload")}</button>
      </div>
      {over && (
        <div className="scrim">
          <div className="dialog said" role="alertdialog" aria-modal="true" aria-labelledby="fate-title" tabIndex={-1} autoFocus>
            <h2 id="fate-title">{t("fate.expired")}</h2>
            <p>{t("fate.expiredSaid")}</p>
            {said && <p>{said}</p>}
            <div className="dialog-buttons">
              <Take {...its} />
              <button type="button" className="pill primary" onClick={reload}>{t("fate.reload")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
