// An editor's page: its head — the file's kind, name, save state and Share — over the engine, which opens the file
// through the drive's WOPI host (useOpenFile.ts: how it is opened, held and saved). The person holds the file's lock
// while they edit, so one person edits at a time; another reads it. Where it isn't edited — the person may only read, or
// someone else is editing, or the browser can't draw the engines — the file shows in the package's light view to read.
// What stands beside it, one at a time, is useBeside.tsx's.
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@leafen/shared-web/authWire.generated";
import { Apart, Boxes, BoxFaultSaid } from "@leafen/shared-web/boxFault";
import type { Kind } from "./engine";
import { t } from "./i18n";
import { download } from "./download";
import { PasswordAsked } from "./sealed";
import { AskKeeping, Introduction, Released, StageSaid, UnsavedAtIdle, useIntroduction } from "./EditorDialogs";
import { useDefaultTemplate } from "./DefaultTemplate";
import { EditorHead } from "./EditorHead";
import { useFileFate } from "./fileFate";
import { homeOf, type HomeKind } from "./kinds";
import { editorsAlone } from "./menus/keptFromBrowser";
import { useMenus } from "./menus/useMenus";
import { useReadingMenus } from "./menus/reading";
import { useEditorModes } from "./editorModes";
import { useReadInPlace } from "./readInPlace";
import { useReadingPrint } from "./readingPrint";
import { usePartComments } from "./partComments";
import { useBeside } from "./useBeside";
import { useFilePage } from "./useFilePage";
import { useOpenFile } from "./useOpenFile";
import { useFileStands } from "./fileStands";
import { tellUnlike, useUnlike } from "./openedUnlike";
import { Band } from "./Band";
import { LeftOut } from "./LeftOut";
import { SignedOut } from "./SignedOut";
import { slideSeen } from "./slideSeen";
import { VersionHistory } from "./VersionHistory";
import { Waiting, WaitingOver, waitsForPages } from "./Waiting";
import { Said } from "./refusals";
import { editsFile } from "./wopi";

const marks: Record<Kind, string> = { docx: "W", xlsx: "X", pptx: "P" };
const homes: Record<Kind, HomeKind> = { docx: "document", xlsx: "spreadsheets", pptx: "presentation" };

export function Editor({ fileId: opened, session, language }: { fileId: string; session: Session; language: string }) {
  const file = useOpenFile({ opened, session, language });
  const { fileId, name, kind, canvas, stage, reading, sheets, printing, coming } = file;
  const { state, failing, away, setBanner, holder, free, apart, setApart, unsavedAtIdle, setUnsavedAtIdle, out, unsent, asked, asking } = file;
  const { cropped, opening, looked, untouchable, readingAs } = file;
  const { ran, present, saveAgain, takeHere, wantedPages, restore, held, toLeave, settle, letGo, named, signNow, shared, bytes, readAgain, facts, keptHeard } = file;
  const [naming, setNaming] = useState(false);
  // The first time a person opens an Office file, on any of their devices, the editors introduce themselves.
  const [intro, setIntro] = useIntroduction(file.phase.kind === "editing");
  const beside = useBeside(), unlike = useUnlike();
  // The editor's version history over the page.
  const [versions, setVersions] = useState(false);
  const read = useReadInPlace({ control: file.control, kind, base: readingAs?.base ?? null, name, language, bytes, held, reading, sheets, canvas });
  const fate = useFileFate({ user: session.user.id, fileId, name, facts, phase: file.phase.kind, released: file.released, state, unsent, leaving: toLeave, read,
    onNamed: named, onFile: (now) => (keptHeard(now), stands.heard(now)), pagesWanted: wantedPages });
  // Locked under its editor, the file is read in its place from then on, as one opened locked is.
  const inPlace = fate.reads, phase: typeof file.phase = inPlace ? { kind: "reading" } : file.phase, control = inPlace ? null : file.control;
  const banner = inPlace ? "editor.locked" : file.banner, released = file.released && !fate.lost, lightShown = file.lightShown || inPlace;
  const stands = useFileStands({
    fileId, name, facts, readAgain, mark: kind && { mark: marks[kind], kindClass: `kind-${kind}` }, reading: phase.kind === "reading", banner, open: beside.which === "approvals", onOpen: () => beside.pane("approvals"),
  });
  // A file read has its comments' parts marked over it, a workbook's aside, whose cells none is picked of; and so has a
  // presentation its editor put in Commenting (editorModes.tsx).
  const [commenting, setCommenting] = useState(false);
  const parts = usePartComments({ fileId, on: (phase.kind === "reading" || commenting) && kind !== null && kind !== "xlsx", root: reading, version: () => held()?.version ?? stands.head,
    mayComment: stands.may?.canComment !== false, open: beside.comment });
  const template = useDefaultTemplate({ control: released ? null : control, presentation: kind === "pptx", createdTime: facts?.createdTime, language });
  const { page, over } = useFilePage({
    fileId, name, home: facts ? homeOf(facts.mimeType) : null, facts, session, language, settle, letGo, download,
    onRename: useCallback(() => setNaming(true), []), onVersions: useCallback(() => setVersions(true), []), onComment: parts.comment,
    onShared: shared, onNamed: named,
    onPane: beside.pane,
    onPresent: useCallback(() => present.current(), []), onFullScreen: useCallback(() => void stage.current?.requestFullscreen?.().catch(() => undefined), []), onTemplates: template.open,
    onSign: kind === "docx" && phase.kind === "editing" && !released ? signNow : undefined,
    onCitations: beside.citations, onAlternating: beside.alternating,
  });
  const modes = useEditorModes({ kind: phase.kind === "editing" && !released && control !== null ? kind : null, control, settle, bytes, base: readingAs?.base ?? null, name, language,
    reading, sheets, canvas, page });
  const commentsNow = modes.shown && modes.mode === "commenting";
  useEffect(() => setCommenting(commentsNow), [commentsNow]);
  const readingPrint = useReadingPrint({ kind, fileId, name, language, bytes });
  // A locked file takes no comment, which its editors are told of and may set their notices for all the same; one who may only comment waits for it.
  const { may } = stands;
  const commenter = may?.canComment !== false || (may.canReadRevisions === true ? "lockedEditor" : may.leafenCommentsUnlocked === true && "unlocked");
  const reads = useReadingMenus({ kind, page: modes.page, reading: phase.kind === "reading" || modes.shown, taken: facts?.capabilities?.canDownload !== false,
    editor: editsFile(facts), comments: commenter, lock: stands.lock("tools"), prints: readingPrint, base: readingAs?.base ?? null, mode: modes.shown ? modes.mode : "editing" });
  const edited = released || modes.shown ? null : control, edits = edited !== null;
  useEffect(() => (edits && kind ? editorsAlone(kind) : undefined), [edits, kind]);
  const menus = useMenus({ control: edited, kind, page: modes.page, stem: name, download,
    pdf: printing.pdf, made: printing.made, hold: printing.hold, bytes, onPanel: beside.close, ran: useCallback(() => ran.current(), []),
    waiting: looked === "edit" && phase.kind !== "reading" && phase.kind !== "message" && !modes.shown });
  const besideFile = beside.shown({ fileId, mayComment: may?.canComment !== false, parts: parts.parts, reading: Boolean(modes.pill), control: edited,
    approvals: stands.pane })
    ?? ((!released && menus.panel) || template.panel || reads.panel || null);
  return (
    <div className="office">
      {/* All that is over the file's stage or beside it, each apart (shared-web boxFault.tsx): one that can't be drawn goes alone. */}
      <Boxes>
      {fate.shown}
      <EditorHead
        fileId={fileId}
        name={name}
        format={kind ? { mark: marks[kind], kindClass: `kind-${kind}`, ext: kind, home: homes[kind] } : null}
        facts={facts}
        state={phase.kind === "editing" ? (away && state === "saved" ? "away" : state) : phase.kind === "reading" ? "saved" : null}
        failing={fate.lost ? null : failing} session={session}
        leaving={toLeave}
        menus={cropped && <Boxes>{menus.bar ?? reads.bar}</Boxes>}
        naming={naming}
        onNaming={modes.pill ? undefined : setNaming} mode={modes.pill} lock={kind === "docx" && stands.lock("head")}
        onNamed={named}
        onDetails={page.details} onLimits={() => page.pane("restrictions")}
        onComments={modes.mode === "viewing" ? undefined : () => parts.begin() || beside.toggleComments()}
        onPresent={kind !== "pptx" ? undefined : phase.kind === "editing" && !modes.shown ? (at, inWindow) => present.current(at, inWindow) : phase.kind === "reading" || modes.shown ? reads.present : undefined}
        presenter={phase.kind === "editing" && !modes.shown}
        onVersions={() => setVersions(true)}
        onShared={shared}
        // Read, and not edited, the file waits for no editor: why it is read says all there is to say (Band.tsx).
        coming={phase.kind === "reading" ? null : coming.mark}
      />
      {versions && (
        <VersionHistory fileId={fileId} name={name} parent={facts?.parents?.[0]} reading={readingAs} held={held} language={language}
          slide={kind === "pptx" ? () => slideSeen(modes.shown || released ? null : control) : undefined}
          canRestore={!inPlace && (phase.kind !== "editing" || !released) && restore.current !== null}
          onRestore={(version) => restore.current ? restore.current(version) : Promise.reject(new Said(t("versions.cantRestore")))}
          onClose={() => setVersions(false)} />
      )}
      </Boxes>
      <div>
      <Boxes>
      {cropped && (menus.tools ?? reads.tools)}
      <Band fileId={fileId} failing={released || fate.lost ? null : failing} free={free} banner={stands.banner} holder={holder} apart={apart}
        said={file.phase.kind === "editing" && !released ? unlike : ""} onSaidClose={() => tellUnlike(null)}
        onHere={() => takeHere.current()} onClose={() => (setBanner(null), setApart(null))} />
      {kind === "xlsx" && <LeftOut user={session.user.id} fileId={fileId} />}
      {stands.band}
      </Boxes>
      </div>
      <Boxes>
      {unsavedAtIdle && !fate.lost && (
        <Apart onClose={() => setUnsavedAtIdle(false)}><UnsavedAtIdle onKeep={() => setUnsavedAtIdle(false)} onSave={() => (setUnsavedAtIdle(false), saveAgain.current())} /></Apart>
      )}
      {released && <Released />}
      {out && <SignedOut email={session.user.email} unsent={unsent} held={facts?.capabilities?.canDownload === false} />}
      {/* A save waits for its answer: where it can't be asked, it is what an editor whose screen is gone is answered with. */}
      {asking && <Apart onClose={() => asking.answer("copy")}><AskKeeping lost={asking.lost} answer={asking.answer} /></Apart>}
      {intro && <Introduction onClose={() => setIntro(false)} />}
      {over}{modes.toast}{parts.over}
      {menus.over}
      {readingPrint.over}
      </Boxes>
      <BoxFaultSaid part="Office" className="toast" />
      <div className={`office-body${besideFile ? " with-comments" : ""}`}>
      <div className="office-stage" ref={stage}>
        {asked && <PasswordAsked asked={asked} />}
        {phase.kind === "message" && <StageSaid fileId={fileId} said={phase} />}
        {untouchable && <div className={`office-opening ${opening}${lightShown ? " looked" : ""}`} />}
        {!asked && !waitsForPages(banner) && (phase.kind === "editing" ? opening === "covered" : phase.kind !== "message") && <Waiting of={fileId} light={reading} />}
        {modes.waits && <WaitingOver />}
        <canvas ref={canvas} hidden={phase.kind !== "editing"}
          className={`${cropped ? `crop${menus.bar || modes.shown ? " menus" : ""} ${kind}` : ""}${modes.shown ? " behind" : !lightShown ? "" : opening === "under" ? " under" : " behind"}`} />
        <main className="light" ref={reading} hidden={!lightShown && !modes.shown} />
        <nav className="sheets" ref={sheets} hidden />
      </div>
      <Boxes>{besideFile}</Boxes></div>
    </div>
  );
}
