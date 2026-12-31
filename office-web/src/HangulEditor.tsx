// A Hangul file's editor's page, /office/hwp/d/<file>/edit: the same head as
// the other editors' over rhwp's studio, which opens the file through the
// drive's WOPI host under the person's lock. A save writes the file back in
// its own format — an HWP that rhwp can't write back whole as HWPX, the file
// renamed so and the person told — as the file's new version. Where it isn't
// edited, rhwp draws its pages to read.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { heldHere } from "./heldHere";
import { holdFile, takenForHere, type Held } from "./hold";
import { besideThis, watchHolder, watchIdle, type Holder } from "./presence";
import type { Session } from "@leafen/shared-web/authWire.generated";
import { Apart, Boxes, BoxFaultSaid } from "@leafen/shared-web/boxFault";
import { hasLine } from "@leafen/shared-web/filesComing";
import { hangulShut } from "@leafen/shared-web/hangulShut";
import { printRead } from "@leafen/shared-web/printRead";
import { DrivePane, type DrivePaneKind } from "./DrivePane";
import { Released, UnsavedAtIdle } from "./EditorDialogs";
import { EditorHead } from "./EditorHead";
import { useFileFate } from "./fileFate";
import { CommentsPanel } from "./CommentsPanel";
import { usePartComments } from "./partComments";
import { toldByFrame } from "./aboutToLeave";
import { keepSaves, watchSaveKeys } from "./saves";
import { useSaveState } from "./saveFailure";
import { useFileStands } from "./fileStands";
import { useKeptSince } from "./keptIn";
import { Band } from "./Band";
import { keepPages, pagesIfWanted, pagesOfHangul } from "./pages";
import { drawPages, FileBroken, hangulFile } from "./read";
import { hangulAgain, useReadAgain } from "./readingFollows";
import { keepPictures, noPictures, pictureOfPage } from "./pictures";
import { download, renamedAfter } from "./download";
import { editorAddress } from "./kinds";
import { leftHere, same } from "./leftSaves";
import { lockName } from "./lockName";
import { reachFile } from "./offline";
import { sayLeft } from "./leftTold";
import { apartAsItIs, keepApart, LEFT, onceAgain, openAgain, openApart, openedAgain, savesFirst } from "./reopen";
import { VersionHistory, type Reading } from "./VersionHistory";
import { holdStudio, isHwpx, madeToDownload, openStudio, printPages, readPages, savedBytes, tellPassword, type Studio, type ToldByStudio } from "./hangul";
import { askFor, type Asked } from "./sealed";
import { t, type MessageKey } from "./i18n";
import { HangulStage, type Phase } from "./HangulStage";
import { waitsForPages } from "./Waiting";
import { hangulLeaves } from "./hangulLeaves";
import { standAsStudio } from "./hangulPlace";
import { studioSeesTheSame } from "./hangulSeen";
import { pictured } from "./pictured";
import { answered, studioHasKeys } from "./hangulKeys";
import { sawFile } from "./api";
import { scrolledOn } from "./scrolledOn";
import { followSeen } from "./seen";
import { SignedOut, signInAgain } from "./SignedOut";
import { askForAccess, driveFacts, editsFile, LockedElsewhere, NewerVersion, NotOpened, onlySeen, onPhone, whyNotEdited, type DriveFacts } from "./wopi";
import { Said, saidOf } from "./refusals";
import { useComing } from "./coming";
import { begunOpening } from "./firstLook";
import { watchPages } from "@leafen/shared-web/hangulAhead";
import { useKeptKeys } from "./useKeptKeys";
import { useStanding } from "./useStanding";
import { useHolding } from "./useHolding";
import { brokenReading, heldReading, type HeldReading } from "./heldReading";
import { useFilePage } from "./useFilePage";
import { useHangulMenus } from "./menus/useHangulMenus";
import { useReadingMenus } from "./menus/reading";
import "./first-look.css";

/** A file up to this is written out once as it opens, an HWP looked at for whether that has all of it: a moment. A larger one would hold those who only read it. */
const onceUpTo = 256 << 10;

export function HangulEditor({ fileId: first, session, language }: { fileId: string; session: Session; language: string }) {
  // The file being edited: the one opened, or what one made on this device became in the drive.
  const [fileId, setFileId] = useState(first);
  const stage = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLElement>(null);
  const [openedAs, setPhase] = useState<Phase>({ kind: "loading" });
  // Till the studio has the file, its pages are drawn to read by rhwp's core, which comes and starts sooner (firstLook.ts's
  // way), and how much of the studio has come is said in the head where that takes more than a moment (coming.tsx).
  // With the file in it, the studio is drawn under them first, and they go once it is ("under").
  const [opening, setOpening] = useState<boolean | "under">(true);
  const [looked, setLooked] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const coming = useComing();
  // Shown while the opening waits for what a page left here to go to the drive, too (leftSaves.ts).
  const holding = (openedAs.kind === "editing" && Boolean(opening)) || (openedAs.kind === "loading" && looked);
  // Pressed and typed on them meanwhile, it goes in there (hangulAhead.js). What is typed over one a password keeps shut
  // isn't kept on this device, where anyone could read it.
  const [sealed, setSealed] = useState(false);
  const keys = useKeptKeys(stage, holding, coming.held, session.user.id, first, answered, sealed);
  const [name, setName] = useState("");
  const [openedWith, setFacts] = useState<DriveFacts | null>(null), { facts, heard: keptHeard, openings } = useKeptSince(openedWith);
  const { state, failing, told } = useSaveState();
  // What is saved is on this device, the drive not reached (offline.ts).
  const [away, setAway] = useState(false);
  const [banner, setBanner] = useState<MessageKey | null>(null);
  // Why the studio gave way to reading, kept on the page for whoever looks into it.
  const [failure, setFailure] = useState("");
  const [holder, setHolder] = useState<Holder | null | undefined>(undefined);
  const [free, setFree] = useState(false);
  const [released, setReleased] = useState(false);
  // Left untouched with changes it couldn't save: the file kept, and a way to save again.
  const [unsavedAtIdle, setUnsavedAtIdle] = useState(false);
  const saveAgain = useRef<() => void>(() => undefined);
  // The copy what was changed here before the file was opened again is in (reopen.ts openedAgain).
  const [apart, setApart] = useState<string | null>(null);
  const takeHere = useRef<() => Promise<boolean>>(async () => false);
  // Gives the drive the open file's pages where it wants them (pages.ts), asked again once the share window closes.
  const wantedPages = useRef<() => void>(() => undefined);
  const [naming, setNaming] = useState(false);
  // What stands beside the file, one at a time: its comments, or one of the drive's panes for it (DrivePane.tsx).
  const [beside, setBeside] = useState<"comments" | DrivePaneKind | null>(null);
  // The studio, once the file is open in it to be changed: the menus run its commands.
  const [studioOpen, studioStands, letStudioGo] = useStanding<Studio>();
  // The password the file open in the studio was opened by, which what its menus write of it is shut by again (sealed.tsx).
  const [password, setPassword] = useState<string>();
  const named = useCallback((next: string) => {
    setName(next);
    document.title = `${next} — ${t("app.name")}`;
  }, []);
  // The editor's version history over the page, the versions drawn by rhwp, and a version restored.
  const [versions, setVersions] = useState(false);
  const [readingAs, setReadingAs] = useState<Reading | null>(null);
  // Why it is read though the person may edit it: its maker holds it back, or some of it can't be read (heldReading.ts).
  const [kept, setKept] = useState<HeldReading | null>(null);
  // One that may not be taken is read only, its print keys printing nothing (printHeld.ts).
  const restore = useRef<((version: string) => Promise<void>) | null>(null);
  const { latest, leaving, held, toLeave, settle, letGo, end } = useHolding(stage);
  // Read and not edited, it is read again as the drive has a newer version of it (readingFollows.ts).
  const { heard: readAgain, follow } = useReadAgain();
  // The sign-in it was opened with ended with something unsaved here, and what the last save that failed had.
  const [signedOut, setOut] = useState(false);
  const [unsent, setUnsent] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  // The screen's language as a file opens: a language read later (the account's, as the tab comes
  // back) redraws the screen's own words at once, and the open file takes it at its next opening —
  // it isn't closed and opened again, which would lose its undo and what is on its way to be saved.
  const languageAtOpen = useRef(language);
  languageAtOpen.current = language;
  useEffect(() => {
    const language = languageAtOpen.current;
    let live = true;
    let watch = 0;
    let release: () => unknown = () => undefined;
    let heard: (event: MessageEvent) => void = () => undefined;
    let stopWatch: () => void = () => undefined;
    let stopIdle: () => void = () => undefined;
    let stopSaves: () => void = () => undefined;
    let stopReach: () => void = () => undefined;
    let letEdit: () => void = () => undefined;
    let unplace: () => void = () => undefined;
    let unwatchPages: () => void = () => undefined;
    const readOn = scrolledOn(() => pages.current);
    (async () => {
      const [base, known, openIt] = await begunOpening(first, true);
      if (!base) return live && setPhase({ kind: "message", key: "editor.noHangul" });
      setReadingAs({ kind: "hwp", base });
      if (!live) return;
      // One to be seen and not taken is never handed to the page: its pages are the server's pictures (seen.ts).
      if (onlySeen(known)) {
        const named = known.name ?? "";
        setName(named);
        document.title = `${named} — ${t("app.name")}`;
        setFacts(known);
        sawFile(first);
        setPhase({ kind: "reading" });
        if (pages.current) await followSeen(first, pages.current, null, () => live, (waits) => setBanner(waits ? "refused.previewPending" : null), follow);
        return;
      }
      let drawn: ReturnType<typeof readPages> | null = null;
      // Drawn where the studio will show them (hangulPlace.ts), and shown once there are pages: till then it says it opens.
      const stand = (at: HTMLElement) => {
        unplace();
        unwatchPages();
        unplace = standAsStudio(at);
        unwatchPages = watchPages(at, (place) => keys.current?.press(place));
      };
      // What a page of the person's left of it here, while that goes to the drive, which the opening waits for.
      const left = known.capabilities?.canEdit === false || onPhone() ? Promise.resolve(null) : leftHere(session.user.id, first).catch(() => null);
      let shownLeft: Uint8Array | null = null;
      let open = false;
      void left.then((bytes) => {
        if (!bytes || open || !live || !pages.current) return;
        shownLeft = bytes;
        named(known.name ?? "");
        setFacts(known);
        stand(pages.current);
        drawn = readPages(base, bytes, pages.current);
        void drawn.then(() => live && setLooked(true), () => undefined);
      });
      const { opened, file, here } = await openIt();
      open = true;
      const again = live ? openedAgain(first, session.user.id) : null;
      if (again?.copy != null) setApart(again.copy);
      // Its information; what the drive keeps of it was read as the opening began (known), not asked again.
      const info = await file.info();
      if (!live) return;
      let current = info.BaseFileName;
      setName(current);
      setFacts(known);
      document.title = `${current} — ${t("app.name")}`;
      latest.current = await file.content();
      const { bytes } = latest.current;
      // One a password keeps shut opens by it, asked for before anything is drawn or held (sealed.tsx).
      const shut = await hangulShut(bytes);
      if (shut === "distribution") throw new Said(t("sealed.distribution"));
      if (shut && live) setSealed(true);
      const unsealed = shut ? await askFor(base, bytes, (now) => live && setAsked(now)) : null;
      if (unsealed) drawn = null;
      // The file edited here: one made on this device becomes another in the drive.
      let fileNow = first;
      // The file as it is, where what was left here was drawn first and it is another.
      if (shownLeft && !same(shownLeft, bytes)) drawn = (await (drawn as ReturnType<typeof readPages> | null)?.catch(() => undefined), null);
      // Once, and anew after it failed: what failed for a file of the engine's that came broken is read again whole.
      const draw = () => {
        const drawing = (drawn ??= unsealed ? Promise.resolve(drawPages(unsealed.doc, pages.current!).all) : readPages(base, bytes, pages.current!));
        void drawing.catch(() => drawn === drawing && (drawn = null));
        return drawing;
      };
      const heldAs = (now: HeldReading | null) => (setKept(now), (restore.current = now?.restore ?? null));
      const read = async (why: MessageKey | null) => {
        if (!live || !pages.current) return;
        setBanner(why);
        setPhase({ kind: "reading" });
        unplace();
        await draw().catch((error: unknown) => {
          // Broken, as only its engine could tell: said and gone back from as one whose broken parts were found.
          if (live && error instanceof FileBroken && !restore.current) (setBanner(null), heldAs(brokenReading(file, known)));
          throw error;
        });
        follow(hangulAgain({ fileId: first, opened, base, facts: known, language, root: () => pages.current, live: () => live, latest, asked: setAsked, held: heldAs }));
      };
      // One saved for distribution, or broken, is read by everyone: what an editor saves of it would hold nothing back, or leave out what it couldn't read.
      const distributed = await heldReading(base, bytes, file, known, language);
      if (distributed && live) {
        heldAs(distributed);
        (wantedPages.current = distributed.givePages)();
        return read(again?.said ?? null);
      }
      if (!opened.canWrite || !info.UserCanWrite) return read(whyNotEdited(known));
      if (onPhone()) return read("editor.onPhone");
      if (unsealed?.short) return read("sealed.short");
      const lock = await lockName(first, new Promise((done) => (letEdit = done)));
      const locked = await file.lock(lock);
      // An opening left meanwhile (another file, signed out) lets go of what it took.
      if (!live) {
        letEdit();
        if (locked) void file.unlock(lock);
        return;
      }
      if (!locked) {
        letEdit();
        takeHere.current = takenForHere(first, file, lock);
        setHolder(here ? besideThis : opened.editing);
        stopWatch = watchHolder(first, (now) => (setFree(!now), now && setHolder(now)), here);
        return read("editor.lockedElsewhere");
      }
      // Held while edited (hold.ts): renewed, taken back after a sleep, its ticket renewed.
      const held: Held = holdFile(first, opened, file, lock, {
        lost: () => changedUnder("taken"),
        seen: () => latest.current?.version ?? "",
        unsaved: () => saves.now() !== "saved",
        newer: () => changedUnder("newer"),
        signedOut: signInAgain(() => saves, (now) => live && setOut(now)),
      });
      const reach = reachFile({
        user: session.user.id, fileId: () => fileNow, held, lock, here, away: (now) => live && setAway(now),
        again: () => (saves.changed(), saves.soon()),
        changed: () => void reopen("newer").catch(() => undefined),
        became: (id, version) => {
          fileNow = id;
          if (latest.current) latest.current = { ...latest.current, version, changed: true };
          window.history.replaceState(window.history.state, "", editorAddress("hwp", id));
          if (live) (setFileId(id), void driveFacts(id).then((facts) => live && setFacts(facts), () => undefined));
        },
      });
      stopReach = reach.stop;
      // Let go of as the page is left, and taken back as it is shown again, by the holding itself (hold.ts).
      release = () => held.stop(true);
      if (!live || !stage.current || !pages.current) return;
      setPhase({ kind: "editing" });
      // What a page of it left here goes to the drive once the studio has it: till then the head says it is on its way.
      if (latest.current.changed && !here) told("saving");
      if (!shownLeft) stand(pages.current);
      void draw().then(() => live && setLooked(true), () => undefined);
      if (again?.said) setBanner(again.said);
      let studio: Studio;
      // How many changes the studio counts in what is saved: as it opened the file, before what was typed meanwhile goes in.
      let savedAt: number | undefined, heardAt: number | undefined;
      const changes = async () => (await studio.getSaveProtectionState().catch(() => null))?.changeSeq;
      try {
        studio = await hasLine(openStudio(base, stage.current, language, (bytes) => live && coming.engine(bytes, 0)));
        // The page's bar and toolbar stand in for the studio's own, which go before anything is seen in it.
        await studio.chrome.set({ menu: false, toolbar: false, statusbar: false }).catch(() => undefined);
        tellPassword(studio, unsealed?.password ?? null);
        if (live) setPassword(unsealed?.password);
        await studio.loadFile(bytes.slice().buffer, current);
        if (live) (setOpening("under"), await pictured(() => studio.pageCount()));
        savedAt = await changes();
      } catch (error) {
        // The studio didn't start or open the file: it is read instead, and left for someone else to edit.
        setFailure(saidOf(error));
        (coming.failed(), letEdit());
        release();
        release = () => undefined;
        stage.current?.replaceChildren();
        return read("editor.engineFailed");
      }
      let hwpx = isHwpx(bytes);
      // The file as the drive hasn't got it yet, at the change it was made at; null once it has.
      let ahead: { at?: number; bytes: Uint8Array | null } = { at: savedAt, bytes: null };
      // What it has at the moment the page is left, after what is kept by then, is put on this device too.
      const leaves = hangulLeaves(studio, bytes.length, () => ({ hwpx, password: unsealed?.password }), (left, beside) => {
        saves.changed();
        reach.keepAtOnce(left, { from: latest.current, beside, asks: null });
      }, { user: session.user.id, file: () => fileNow });
      // Writes the file as the studio has it, after any save before it.
      const save = () =>
        saves.handed(async (byItself, here) => {
          const [at, { bytes: out, asHwpx, mark, took }] = await Promise.all([changes(), savedBytes(studio, leaves, hwpx, unsealed?.password, here)]);
          saves.weighs(out.length, took), (heardAt = at), (ahead = { at, bytes: out });
          if (here) return reach.keep(out, { from: latest.current, byItself, asks: null }).then((is) => (is && leaves.kept(mark), is));
          savedAt = at;
          try {
            latest.current = await reach.save(out, { from: latest.current, byItself });
            leaves.kept(mark);
            if (ahead.bytes === out) ahead = { at, bytes: null };
          } catch (error) {
            if (live) setUnsent({ bytes: out, name: asHwpx ? current.replace(/\.hwp$/iu, ".hwpx") : current });
            if (!(error instanceof NewerVersion || error instanceof LockedElsewhere)) throw error;
            await reopen(error instanceof NewerVersion ? "newer" : "taken");
            return true;
          }
          pictures.saved();
          if (asHwpx) {
            // An HWP rhwp couldn't write back whole is HWPX now: the drive gave the file that form's name and type.
            hwpx = true;
            current = (await held.file().info().catch(() => null))?.BaseFileName ?? `${current.replace(/\.hwp$/iu, "")}.hwpx`;
            setName(current);
            document.title = `${current} — ${t("app.name")}`;
            if (!unsealed) await studio.notifySaved(current).catch(() => undefined);
            setBanner("editor.savedAsHwpx");
          }
          return true;
        });
      // Its first page, as the studio lays it out; none of one a password keeps shut, nor its pages, which those without it would see.
      const pictures = unsealed ? noPictures : keepPictures(() => fileNow, async () =>
        pictureOfPage(await studio.getPageSvg(0)), keepPages(() => fileNow, async () => pagesOfHangul(await hangulFile(base, await studio.exportHwpx()))));
      if (!known.hasThumbnail) pictures.saved();
      // Opened by one who may edit it, a file its readers may only see has its pages made at once where the drive asks.
      wantedPages.current = () => unsealed ? undefined : void pagesIfWanted(fileNow, async () => pagesOfHangul(await hangulFile(base, await studio.exportHwpx()))).catch(() => undefined);
      wantedPages.current();
      const saves = keepSaves(save, (now, why) => live && told(now, why));
      const letGo = async (copied = false) => {
        leaves.stop(copied);
        saves.stop();
        reach.stop();
        await pictures.stop();
        await held.stop(true);
      };
      // The file changed under the editor — another version put in the drive
      // outside it, or someone else editing it now: it is opened again as it
      // is, what was changed here and isn't in it kept apart.
      const take = async () => {
        const at = await changes();
        if (at !== undefined && at !== ahead.at) ahead = { at, bytes: (await savedBytes(studio, leaves, hwpx, unsealed?.password)).bytes };
        return ahead.bytes;
      };
      const reopen = onceAgain(async (why) => {
        const copy = await apartAsItIs(take, (now) =>
          keepApart(held.file(), now, current, known.mimeType, session.user.id, undefined, reach.copyId(latest.current), heldHere.now), () => holdStudio(studio));
        if (copy) await reach.copied();
        await letGo(Boolean(copy));
        if (copy === LEFT) return sayLeft(session.user.id, "left", current), openAgain(fileNow, why);
        if (copy && reach.apart()) return openApart("hwp", copy);
        openAgain(fileNow, copy === null ? why : `${why}Copied`, copy || undefined);
      });
      const changedUnder = savesFirst(() => saves, latest, reopen);
      // The studio answers its own while it has the keys; this, the page's head and panes.
      const unwatchKeys = watchSaveKeys(async () => {
        if (saves.now() !== "saved" || (await changes()) !== savedAt) await save();
      });
      stopSaves = () => {
        leaves.stop();
        unwatchKeys();
        saves.stop();
        void pictures.stop();
      };
      const look = async () => {
        const now = await changes();
        if (now !== undefined && now !== savedAt && now !== heardAt) (heardAt = now), saves.changed();
      };
      watch = window.setInterval(() => void look(), 700);
      // The studio's Save, its print and its downloads come to the page through its bridge.
      heard = (event: MessageEvent) => {
        if (event.source !== studio.element.contentWindow) return;
        const data = (event.data ?? {}) as ToldByStudio;
        toldByFrame(data, saves.leaves);
        if (data.leafenStudio === "input") (saves.touched(), data.edit && saves.changed());
        else if (data.leafenStudio === "changed") void look();
        // With nothing changed there is nothing to save, nor a version to make.
        else if (data.leafenStudio === "save") void changes().then((now) => (saves.now() !== "saved" || now !== savedAt ? save() : undefined));
        else if (data.leafenStudio === "print" && Array.isArray(data.pages)) void printPages(data, String(data.title ?? current));
        else if (data.leafenStudio === "download" && data.blob instanceof Blob) {
          const name = renamedAfter(current, String(data.name || current));
          // Of a Hangul file, the studio's own window asked for a password to shut it by, or for none.
          void madeToDownload(studio, data.blob, name).then((made) => download(made, name, /\.hwpx?$/iu.test(name)));
        }
      };
      window.addEventListener("message", heard);
      if (live) await leaves.again();
      if (live) await studioHasKeys(studio, pages.current, keys.current, unsealed ? null : { user: session.user.id, fileId: first }, draw(), async () => void (live && (await studioStands(studio))));
      if (live) await studioSeesTheSame(studio, pages.current, readOn);
      unwatchPages();
      // With the keys, the presses, as in the other editors (useOpenFile.ts): the pages read till then go at once.
      if (live) flushSync(() => (setOpening(false), coming.editable()));
      // Before the person writes in it: what is kept here as they do goes by that look, and by how long the writing took.
      if (live) leaves.opened();
      if (live && bytes.length <= onceUpTo) void savedBytes(studio, leaves, hwpx, unsealed?.password, true).catch(() => undefined);
      void look();
      saveAgain.current = () => void saves.settle();
      // What the drive hasn't is the studio's document as it is now: a save waiting its turn reads it only as it goes.
      const unsaved = async () => {
        const { bytes: out, asHwpx } = await savedBytes(studio, leaves, hwpx, unsealed?.password);
        return { bytes: out, name: asHwpx ? current.replace(/\.hwp$/iu, ".hwpx") : current, id: reach.copyId(latest.current), copied: () => reach.copied() };
      };
      // What the studio counted meanwhile is asked first: it may not have been told of here yet.
      leaving.current = { settle: saves.settle, finish: () => look().then(saves.finish), here: saves.here, sent: saves.sent, file: () => fileNow, letGo, unsaved };
      if (latest.current?.changed && !here) saves.changed();
      // A version restored is the file's newest again under the lock, in the
      // form it has — what is unsaved saved first, as its own version, or
      // nothing is restored — and the editor opens the file again.
      restore.current = async (version: string) => {
        if (!(await saves.finish())) throw new Said(t("versions.unsaved"));
        await held.under((at) => at.restoreVersion(lock, version));
        await letGo();
        openAgain(fileNow, "restored");
      };
      // Left untouched, the editor saves what is unsaved and lets the file go
      // — only once it is saved: a save that fails keeps the file held and
      // the changes in the studio, and says so.
      const idle = async () => {
        if (saves.now() !== "saved") {
          await held.retake();
          await saves.settle();
        }
        if (!live) return;
        if (saves.now() !== "saved") {
          setUnsavedAtIdle(true);
          stopIdle = watchIdle(idle);
          return;
        }
        window.clearInterval(watch);
        leaves.stop();
        saves.stop();
        reach.stop();
        letEdit();
        release();
        release = () => undefined;
        leaving.current = null;
        setReleased(true);
      };
      stopIdle = watchIdle(idle);
    })().catch((error: unknown) => {
      if (!live) return;
      if (error instanceof NotOpened && error.status === 404) return askForAccess(first);
      setPhase(error instanceof NotOpened && error.reason === "domainPolicy" ? { kind: "message", key: "home.off" }
        : { kind: "message", key: "editor.failed", values: { message: saidOf(error) } });
    });
    return () => {
      live = false;
      stopWatch();
      stopIdle();
      letStudioGo();
      readOn.stop();
      unplace();
      end(() => {
        stopSaves();
        stopReach();
        letEdit();
        window.clearInterval(watch);
        window.removeEventListener("message", heard);
        return release();
      });
    };
  }, [first, openings, told, end]);
  const readingPrints = useMemo(() => ({ print: () => void printRead(pages.current), keep: () => undefined, look: async () => null, bytes: () => latest.current?.bytes ?? null }), []);
  const shared = useCallback(() => wantedPages.current(), []);
  // What becomes of the file elsewhere meanwhile — the trash, a new name, the person's access — as the other editors tell it (fileFate.tsx).
  const read = useCallback(async () => {
    const file = held();
    if (!file || !readingAs || !pages.current) throw new Error("there is nothing to read in the studio's place");
    await readPages(readingAs.base, file.bytes, pages.current);
    return () => undefined;
  }, [held, readingAs]);
  const fate = useFileFate({ user: session.user.id, fileId, name, facts, phase: openedAs.kind, released, state, unsent, leaving: toLeave, read,
    onNamed: named, onFile: (now) => (keptHeard(now), stands.heard(now)), pagesWanted: wantedPages });
  // Locked under the studio, the file is read in its place from then on, as one opened locked is.
  const inPlace = fate.reads, phase: Phase = inPlace ? { kind: "reading" } : openedAs, saidOver = inPlace ? "editor.locked" : banner;
  const stands = useFileStands({ fileId, name, facts, readAgain, mark: { mark: "H", kindClass: "kind-hwp" }, reading: phase.kind === "reading", banner: saidOver, open: beside === "approvals", onOpen: () => setBeside("approvals") });
  // Read, it has its comments' parts marked over its pages (partComments.tsx).
  const [writes, setWrites] = useState(0);
  const comment = useCallback((write?: boolean) => (setWrites((now) => (write ? now + 1 : 0)), setBeside("comments")), []);
  const parts = usePartComments({ fileId, on: phase.kind === "reading", root: pages, version: () => held()?.version ?? stands.head, mayComment: stands.may?.canComment !== false, open: comment });
  const ext = /\.hwpx$/iu.test(name) ? "hwpx" : "hwp";
  const { page, over } = useFilePage({
    fileId, name, home: "hwp", facts, session, language, settle, letGo, download,
    onRename: useCallback(() => setNaming(true), []), onVersions: useCallback(() => setVersions(true), []),
    onComment: parts.comment, onPresent: useCallback(() => undefined, []),
    onFullScreen: useCallback(() => void stage.current?.closest(".office-stage")?.requestFullscreen?.().catch(() => undefined), []), onTemplates: null,
    onPane: setBeside, onShared: shared, onNamed: named,
  });
  // The office's menu bar and toolbar over the studio, in place of its own (menus/hangul.ts).
  const menus = useHangulMenus({ studio: released || inPlace ? null : studioOpen, waiting: holding, page, korean: /^ko\b/iu.test(language), hwpx: ext === "hwpx", stem: name, password });
  // Read and not edited, the file has a document viewer's menus (menus/reading.tsx); its pages print as drawn.
  const reads = useReadingMenus({ kind: "hwp", hwpx: ext === "hwpx", page, reading: phase.kind === "reading", taken: facts?.capabilities?.canDownload !== false, held: kept?.held,
    editor: editsFile(facts), comments: stands.may?.canComment !== false, prints: readingPrints, base: null });
  return (
    <div className="office">
      {/* Each apart, as over the other editors' files (Editor.tsx). */}
      <Boxes>
      {fate.shown}
      <EditorHead
        fileId={fileId}
        name={name}
        format={name ? { mark: "H", kindClass: "kind-hwp", ext, home: "hwp" } : null}
        facts={facts}
        state={phase.kind === "editing" ? (away && state === "saved" ? "away" : state) : phase.kind === "reading" ? "readOnly" : null}
        failing={fate.lost ? null : failing}
        session={session}
        leaving={toLeave}
        menus={<Boxes>{menus.bar ?? reads.bar}</Boxes>}
        naming={naming}
        onNaming={setNaming}
        onNamed={named}
        onDetails={page.details} onLimits={() => page.pane("restrictions")}
        detailsShown lock={stands.lock("head")}
        onComments={() => parts.begin() || (beside === "comments" ? setBeside(null) : comment())}
        onVersions={() => setVersions(true)}
        onShared={shared}
        coming={phase.kind === "reading" ? null : coming.mark}
      />
      {versions && (
        <VersionHistory fileId={fileId} name={name} parent={facts?.parents?.[0]} reading={readingAs} held={held} language={language}
          canRestore={(phase.kind === "editing" ? !released : kept !== null) && restore.current !== null}
          onRestore={(version) => restore.current ? restore.current(version) : Promise.reject(new Said(t("versions.cantRestore")))}
          onClose={() => setVersions(false)} />
      )}
      </Boxes>
      <div>
      <Boxes>
      {menus.tools}
      <Band fileId={fileId} failing={released || fate.lost ? null : failing}
        free={free} banner={stands.banner} said={kept?.said} holder={holder} apart={apart} failure={failure} onHere={() => takeHere.current()} onClose={() => (setBanner(null), setApart(null))} />
      {stands.band}
      </Boxes>
      </div>
      <Boxes>
      {unsavedAtIdle && !fate.lost && (
        <Apart onClose={() => setUnsavedAtIdle(false)}><UnsavedAtIdle onKeep={() => setUnsavedAtIdle(false)} onSave={() => (setUnsavedAtIdle(false), saveAgain.current())} /></Apart>
      )}
      {released && !fate.lost && <Released />}
      {signedOut && <SignedOut email={session.user.email} unsent={unsent} held={facts?.capabilities?.canDownload === false} />}
      {over}{parts.over}
      {menus.over}
      </Boxes>
      <BoxFaultSaid part="Office" className="toast" />
      <div className={`office-body${beside ? " with-comments" : ""}`}>
      <HangulStage fileId={fileId} phase={phase} asked={asked} pagesWaited={waitsForPages(saidOver)} looked={looked} opening={opening} stage={stage} pages={pages} />
      <Boxes>
      {beside === "comments" ? <CommentsPanel fileId={fileId} mayComment={stands.may?.canComment !== false} writes={writes} parts={parts.parts} onClose={() => setBeside(null)} />
        : beside && <DrivePane key={beside} fileId={fileId} which={beside} {...(beside === "approvals" ? stands.pane : {})} onClose={() => setBeside(null)} />}
      </Boxes>
      </div>
    </div>
  );
}
