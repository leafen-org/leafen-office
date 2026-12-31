// What an editor's page opens, holds and saves: the file read through the drive's WOPI host, its lock held while it is
// edited, the engine opened with it, and every save the file's new version, with what the engine doesn't write back kept
// as the file had it (engine.ts `keep`). Where a save would still lose something — formatting on part of a cell's text
// in a cell the person changed, which the spreadsheet engine can't keep — it asks first (savesAsked.ts), as the documents'
// Office Editor does: the changes go in a copy beside the file (and the editor goes on with the copy), over the file,
// whose version before stays in its history, or aren't saved. The page around it is Editor.tsx's.
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Session } from "@leafen/shared-web/authWire.generated";
import { hasLine } from "@leafen/shared-web/filesComing";
import { newId } from "@leafen/shared-web/offlineMade";
import { heldHere } from "./heldHere";
import { goOnWith } from "./goOnWith";
import { holdFile, takenForHere, type Held } from "./hold";
import { besideThis, letGoIdle, watchHolder, type Holder } from "./presence";
import { engineBegun, engineCanDraw, openInEngine, type EngineControl, type Kept, type Kind, type LostCell, type Saved } from "./engine";
import { t, type MessageKey } from "./i18n";
import { sawFile } from "./api";
import { useKeptSince } from "./keptIn";
import { followSeen } from "./seen";
import { lightAgain, useReadAgain } from "./readingFollows";
import { askForAccess, driveFacts, LockedElsewhere, NewerVersion, NotOpened, onlySeen, onPhone, whyNotEdited, type DriveFacts } from "./wopi";
import { download, renamedAfter } from "./download";
import { openedBy, takeOnceOpen, useAsked, type Opened } from "./sealed";
import type { Keeping } from "./EditorDialogs";
import { copyName } from "./copyName";
import { closesUnasked } from "./askedFirst";
import { useKeptKeys } from "./useKeptKeys";
import { answered } from "./menus/editorKeys";
import { useStanding } from "./useStanding";
import { useHolding } from "./useHolding";
import { editorAddress, engineOf, homeOf } from "./kinds";
import { keepSaves, leavingBy, watchEdits } from "./saves";
import { leftBy } from "./leftBy";
import { savesAsked } from "./savesAsked";
import { screenIsGone } from "./screenGone";
import { useSaveState } from "./saveFailure";
import { drawn, unwritten } from "./composing";
import { forEngine } from "./engineAddress";
import { keepEntered } from "./enteredCells";
import { keepTyped } from "./typedIn";
import { keepPages, pagesIfWanted } from "./pages";
import { makeComparison } from "./compare";
import { keepChecklists } from "./menus/checklist";
import { keepPictures, noPictures, type Pictures } from "./pictures";
import { lockName } from "./lockName";
import { readTheme } from "./menus/fileTheme";
import { appearanceRead } from "./appearance";
import { watchCardDraft } from "./drafts";
import { reachFile } from "./offline";
import { localeSaved, takeContentLocale } from "./sheetFileLocale";
import { usePrinting } from "./printing";
import { showWhole, watchWhole } from "./engineWhole";
import { formattedInPart } from "./leftLooked";
import { sayLeft } from "./leftTold";
import { apartAsItIs, keepApart, LEFT, onceAgain, openAgain, openApart, openedAgain, savesFirst } from "./reopen";
import { signInAgain } from "./SignedOut";
import { askForSignatures } from "./signing";
import type { Started } from "./showKeys";
import { showFromFirst } from "./showRun";
import type { Reading } from "./VersionHistory";
import { Said, saidOf } from "./refusals";
import { useComing } from "./coming";
import { brokenSaid, drawnBroken, isBroken, noneSoon, restoreRead } from "./brokenHere";
import { noneOfIts } from "./brokenParts";
import { FileBroken } from "./read";
import { begunOpening, firstLook, looksAt, readyToLook, shownFirst, type Looked } from "./firstLook";

export type Phase =
  | { kind: "loading" }
  | { kind: "editing" }
  | { kind: "reading" }
  | { kind: "message"; key: MessageKey; values?: Record<string, string> };

/** Once the file edited here before is let go of, waited for a while at most: loaded anew sooner, its page found it held by who had it open. */
let letGoOf: Promise<unknown> = Promise.resolve();
const letGoMost = 3_000;

/** The file `opened`, as it is read or edited on its page: what the page shows of it, and does with it. */
export function useOpenFile({ opened, session, language }: { opened: string; session: Session; language: string }) {
  // The file being edited: the one opened, or the copy a save went into.
  const [fileId, setFileId] = useState(opened);
  const [canvas, stage] = [useRef<HTMLCanvasElement>(null), useRef<HTMLDivElement>(null)];
  // The engine's own title bar (its home, save, name, undo) is cut away, the
  // page's head standing for it; shown whole while a slideshow plays, its File
  // screen shows or one of its own windows is up (engineWhole.ts).
  const [cropped, setCropped] = useState(true);
  // The engine once the file may be changed in it, which the menu bar and the toolbar run.
  const [control, stand] = useStanding<EngineControl>();
  const ran = useRef<() => void>(() => undefined), printing = usePrinting();
  const present = useRef<(from?: Started, inWindow?: boolean) => void>(() => undefined);
  const askToSign = useRef<(() => Promise<void>) | null>(null);
  const [reading, sheets] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)];
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [name, setName] = useState(""), [kind, setKind] = useState<Kind | null>(null);
  const { state, failing, told } = useSaveState();
  // What is saved is on this device, the drive not reached (offline.ts).
  const [away, setAway] = useState(false);
  const [banner, setBanner] = useState<MessageKey | null>(null);
  const [openedWith, setFacts] = useState<DriveFacts | null>(null), { facts, heard: keptHeard, openings } = useKeptSince(openedWith);
  // Who holds the file while it is read here, then whether they let it go;
  // and whether this editor let it go after sitting untouched.
  const [holder, setHolder] = useState<Holder | null | undefined>(undefined);
  const [free, setFree] = useState(false);
  const [released, setReleased] = useState(false);
  // Left untouched with changes it couldn't save: the file kept, and a way to save again.
  const [unsavedAtIdle, setUnsavedAtIdle] = useState(false);
  const saveAgain = useRef<() => void>(() => undefined);
  // The sign-in it was opened with ended with something unsaved here, and what the last save that failed had.
  const [out, setOut] = useState(false);
  const [unsent, setUnsent] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  // The copy what was changed here before the file was opened again is in (reopen.ts openedAgain).
  const [apart, setApart] = useState<string | null>(null);
  const takeHere = useRef<() => Promise<boolean>>(async () => false);
  // Gives the drive the open file's pages where it wants them (pages.ts): its readers may have been kept from the file itself just now.
  const wantedPages = useRef<() => void>(() => undefined);
  // The versions drawn as the file is read, and a version restored (VersionHistory.tsx).
  const [readingAs, setReadingAs] = useState<Reading | null>(null);
  const restore = useRef<((version: string) => Promise<void>) | null>(null);
  const { latest, leaving, held, toLeave, settle, letGo, end } = useHolding(stage);
  // One a password keeps shut (sealed.tsx): the box asking for it, and what the file holds, open.
  const [asked, setAsked, shut, unlocked] = useAsked();
  const open = useRef<Opened | null>(null);
  // A save that would lose something, waiting for the person's answer.
  const [asking, setAsking] = useState<{ lost: LostCell[]; answer: (how: Keeping) => void } | null>(null);
  // While the engine opens the file nothing is written in it: it is covered,
  // then seen, and touched only once the engine has saved it untouched (engine.ts).
  const [opening, setOpening] = useState<"covered" | "under" | "seen" | null>("covered");
  const coming = useComing();
  // Read and not edited, it is read again as the drive has a newer version of it (readingFollows.ts).
  const anew = useReadAgain();
  const [looked, setLooked] = useState<Looked>(null);
  const untouchable = phase.kind === "editing" && opening !== null;
  const { holding, lightShown } = shownFirst(looked, phase.kind, untouchable, opening);
  const keys = useKeptKeys(stage, holding && !asked, coming.held, session.user.id, opened, kind ? answered[kind] : undefined, shut);
  // The screen's language as a file opens: a language read later (the account's, as the tab comes back) redraws the
  // screen's own words at once, a workbook's engine takes it as it runs (engine.ts), the others at the file's next
  // opening — it isn't closed and opened again, which would lose its undo and what is on its way to be saved.
  // Nor for the person's name, which they may change with it open.
  const atOpen = useRef({ language, author: session.user.name });
  atOpen.current = { language, author: session.user.name };
  useEffect(() => {
    // Someone else signed in, or the same person once more, with a file open here before: its engine is this page's one.
    if (engineBegun()) return void letGoOf.then(() => window.location.reload());
    const { language, author } = atOpen.current;
    let live = true;
    let release: () => unknown = () => undefined;
    let stopWatch: () => void = () => undefined;
    let stopIdle: () => void = () => undefined;
    let stopShown: () => void = () => undefined;
    let stopSaves: () => void = () => undefined;
    let stopReach: () => void = () => undefined;
    let letEdit: () => void = () => undefined;
    (async () => {
      const [base, known, openIt] = await begunOpening(opened, false);
      if (!base) return live && setPhase({ kind: "message", key: "editor.noEngine" });
      if (!live) return;
      const of = (name: string) => {
        setName(name);
        document.title = `${name} — ${t("app.name")}`;
        setFacts(known);
        const engineKind = engineOf(known.mimeType, name);
        setKind(engineKind);
        return engineKind;
      };
      // One to be seen and not taken is never handed to the page: its pages are the server's pictures (seen.ts).
      if (onlySeen(known)) {
        of(known.name ?? "");
        sawFile(opened);
        setPhase({ kind: "reading" });
        if (reading.current) await followSeen(opened, reading.current, sheets.current, () => live, (waits) => setBanner(waits ? "refused.previewPending" : null), anew.follow);
        return;
      }
      // What draws the file to read first comes while the file is opened, and the engine, compiled, where the person may edit it.
      const mayEdit = known.capabilities?.canEdit !== false && !onPhone();
      readyToLook(base, engineOf(known.mimeType, known.name ?? ""), mayEdit, coming.engine);
      const lookAt = looksAt((kind, named, bytes, editor) => (setLooked(editor ? "edit" : "read"),
        firstLook(base, kind, bytes, named, language, () => reading.current, () => sheets.current, editor, () => keys.current)),
      { user: mayEdit ? session.user.id : "", fileId: opened, kind: () => (live ? of(known.name ?? "") : null), name: known.name ?? "" });
      const { opened: editing, file, here } = await openIt();
      const again = live ? openedAgain(opened, session.user.id) : null;
      if (again?.copy != null) setApart(again.copy);
      // The file's bytes come while its information is asked (what the drive keeps of it was read as the opening began, known): it is read whether it is edited here or only seen.
      const content = file.content();
      void content.catch(() => undefined);
      const opening = content.then(({ bytes }) => openedBy(base, engineOf(known.mimeType, known.name ?? "") ?? "", bytes, (now) => live && setAsked(now)))
        .then((file) => (open.current = live ? unlocked(file) : file));
      void opening.catch(() => undefined);
      // One some of which can't be read is never edited: a save would be without it (brokenHere.ts). A large one is looked
      // through while the engine opens it.
      const broken = opening.then(({ bytes }) => isBroken(bytes), () => false);
      const info = await file.info();
      if (!live) return;
      const engineKind = of(info.BaseFileName);
      if (!engineKind) return setPhase({ kind: "message", key: "editor.unsupported" });
      setReadingAs({ kind: engineKind, base });
      // The engine reads the format from the name: one without its ending is given it.
      const engineName = info.BaseFileName.toLowerCase().endsWith(`.${engineKind}`) ? info.BaseFileName : `${info.BaseFileName}.${engineKind}`;
      // Drawn to read the moment it comes, whether it is read or edited here: what an editor waits for comes meanwhile.
      const look = lookAt(engineKind, engineName, async () => (await opening).bytes, editing.canWrite && info.UserCanWrite && !onPhone());
      const read = async (why: MessageKey | null) => {
        latest.current = await content;
        // One its engine couldn't open is broken where nothing of its kind is in it, too.
        const none = (bytes: Uint8Array) => why === "editor.engineFailed" && noneOfIts(engineKind, bytes);
        const hurt = (await broken) || (await opening.then(({ bytes }) => none(bytes), () => false));
        if (!live) return;
        if (hurt) restore.current = restoreRead(file, known);
        setBanner(hurt ? brokenSaid(known) : why);
        setPhase({ kind: "reading" });
        look.back();
        await look.draw().catch((error: unknown) => (hurt ? drawnBroken() : Promise.reject(error)));
        anew.follow(lightAgain({ fileId: opened, opened: editing, base, kind: engineKind, name: engineName, language, root: () => reading.current, tabs: () => sheets.current, live: () => live,
          latest, open, asked: setAsked, hurt, none, broken: (now, file) => ((restore.current = now ? restoreRead(file, known) : null), setBanner(now ? brokenSaid(known) : why)) }));
      };
      // One who only reads reads whatever the browser: the browser is the reason only for one who may edit.
      if (!editing.canWrite || !info.UserCanWrite) return read(whyNotEdited(known));
      if (!(await engineCanDraw(base))) return read("editor.cantDraw");
      if (onPhone()) return read("editor.onPhone");
      const lock = await lockName(opened, new Promise((done) => (letEdit = done)));
      const locked = await takeOnceOpen(base, content, opening, { take: () => file.lock(lock), letGo: () => file.unlock(lock) });
      // An opening left meanwhile (another file, signed out) lets go of what it took.
      if (!live) {
        letEdit();
        if (locked) void file.unlock(lock);
        return;
      }
      if (!locked) {
        letEdit();
        takeHere.current = takenForHere(opened, file, lock);
        setHolder(here ? besideThis : editing.editing);
        stopWatch = watchHolder(opened, (now) => (setFree(!now), now && setHolder(now)), here);
        return read("editor.lockedElsewhere");
      }
      // Held while edited (hold.ts): renewed, taken back after a sleep, its ticket renewed.
      const held: Held = holdFile(opened, editing, file, lock, {
        lost: () => changedUnder("taken"),
        seen: () => latest.current?.version ?? "",
        unsaved: () => saves.now() !== "saved",
        newer: () => changedUnder("newer"),
        signedOut: signInAgain(() => saves, (now) => live && setOut(now)),
      });
      // The file edited here: the opened one, the copy it goes on with, or what one made on this device became.
      let fileNow = opened;
      const reach = reachFile({
        user: session.user.id, fileId: () => fileNow, held, lock, here, away: (now) => live && setAway(now),
        again: () => (saves.changed(), saves.soon()),
        changed: () => void reopen("newer").catch(() => undefined),
        became: (id, version) => {
          fileNow = id;
          if (latest.current) latest.current = { ...latest.current, version, changed: true };
          window.history.replaceState(window.history.state, "", `${editorAddress(homeOf(known.mimeType) ?? "document", id)}${window.location.search}`);
          if (live) (setFileId(id), void driveFacts(id).then((facts) => live && setFacts(facts), () => undefined));
        },
      });
      stopReach = reach.stop;
      // Let go of as the page is left, and taken back as it is shown again, by the holding itself (hold.ts).
      release = () => held.stop(true);
      latest.current = await content;
      if (engineKind === "xlsx") takeContentLocale(latest.current.locale);
      const contents = await opening, { bytes } = contents;
      if (await Promise.race([broken, noneSoon()])) return (stopReach(), release(), (release = () => undefined), letEdit(), read(null));
      if (!live || !canvas.current) return;
      setPhase({ kind: "editing" });
      if (again?.said) setBanner(again.said);
      let current = info.BaseFileName; // The opened file's name, or the copy's.
      // What the engine doesn't write back, kept (engine.ts): until the engine has started, as it hands over.
      let keep = contents.keeping(async (handed): Promise<Kept> => ({ bytes: handed, lost: [], judged: false }));
      let keepsNow: (sure: boolean) => () => boolean = () => () => true;
      let askEngine: (byItself?: boolean) => Promise<unknown> = async () => false; // Not yet, and asked again: said to be asked, it was waited on for a minute.
      let pictures: Pictures | null = null;
      let handFonts: () => Promise<void> = async () => undefined;
      // While a cell is typed in, only what else was changed in the workbook is there to save: what is typed is left as it
      // is, a letter being put together in it too (Korean, Japanese, Chinese), as a document's or a deck's is — whoever
      // stops to think has the last one still being put together, and would have nothing saved for as long as they do. A
      // package before that ends the cell by a save, which then waits for it.
      let typingCell = false, composing = false, bookChanged = false, underDraft = false;
      let keptHere = false; // What was changed is on this device alone, the engine's workbook clean since (saves.ts).
      const mayByItself = () => !printing.trying() && (underDraft ? !typingCell || bookChanged || keptHere : !typingCell && !(composing && engineKind === "xlsx"));
      const entered = engineKind === "xlsx" && !contents.shut ? keepEntered(session.user.id, () => fileNow, latest, printing.trying, reach.names) : undefined;
      const typed = contents.shut ? undefined : keepTyped(engineKind, session.user.id, () => fileNow, () => !bookChanged);
      const saves = keepSaves((byItself) => askEngine(byItself), (now, why) => (typed?.back(now === "unsaved"), live && told(now, why)), mayByItself, entered ?? typed, latest.current.changed && !here,
        // What this device has only in a save isn't kept so while its person may be closing the tab: an engine at a large one hears nothing of that.
        () => mayByItself() && !typingCell && !(entered?.isInSaveAlone() && closesUnasked(bytes.length)), (sure) => keepsNow(sure),
        () => unwritten(engineKind, canvas.current) || Boolean(entered?.isWritten()), async () => (await entered?.now(), await entered?.leaves()) ?? (typingCell ? false : null));
      saves.weighs(bytes.length);
      // Whether the engine's file has changed since it was saved, whatever it has said.
      let askChanged: () => Promise<boolean> = async () => false;
      // Whether a cell is open, whose letters the workbook hasn't yet and saving enters.
      let askWriting: () => Promise<boolean> = async () => false;
      const unwatch = watchEdits(saves, {
        trying: printing.trying, changed: () => askChanged(), writing: () => askWriting(), composing: (now) => (composing = now), save: () => askEngine(),
        after: engineKind === "xlsx" ? 1_500 : 150,
      });
      stopSaves = () => {
        saves.stop();
        (entered?.stop(), typed?.stop(), void pictures?.stop());
        unwatch();
      };
      // The file changed under the editor — another version put in the drive
      // outside it, or someone else editing it now: it is opened again as it
      // is, what was changed here and isn't in it kept apart.
      const copied = () => Promise.all([reach.copied(), entered?.letGo(), typed?.stop(true)]);
      const reopen = onceAgain(async (why) => {
        const locale = await localeSaved(engineKind);
        const copy = await apartAsItIs(saves.takeAll, async (handed) =>
          keepApart(held.file(), (await keep(handed)).bytes, current, known.mimeType, session.user.id, locale, reach.copyId(latest.current), heldHere.now));
        if (copy) await copied();
        await letGo();
        if (copy === LEFT) return sayLeft(session.user.id, "left", current), openAgain(fileNow, why);
        if (copy && reach.apart()) return openApart(homeOf(known.mimeType) ?? "document", copy);
        openAgain(fileNow, copy === null ? why : `${why}Copied`, copy || undefined);
      });
      const changedUnder = savesFirst(() => saves, latest, reopen);
      const letGo = async () => {
        saves.stop();
        reach.stop();
        await pictures?.stop();
        await held.stop(true);
      };
      // The ID of the copy asked for next, the same till it is heard of (wopi.ts saveCopy).
      let copyAs = newId();
      const { goesOut, asks } = savesAsked<{ locale: ReturnType<typeof localeSaved>; name: string }>({
        keep: (handed) => keep(handed),
        // The screen gone, it is asked of no one: a copy has it all, and the file is as it was.
        ask: (lost) => new Promise<Keeping>((answer) => (setAsking({ lost, answer }), void screenIsGone.then(() => answer("copy")))).finally(() => live && setAsking(null)),
        here: async (kept, byItself, { locale, name }, asks) => reach.keep(kept, { from: latest.current, byItself, locale: await locale, name, asks }),
        copy: async (kept, { locale }) => {
          const said = await locale;
          // The copy has the changes; the file, still the one edited here, is left as it was.
          const copy = await held.under((at) => at.saveCopy(kept, copyName(current), said, copyAs));
          copyAs = newId();
          const left = fileNow, gone = await goOnWith(copy, editing, lock, held);
          if (gone) {
            // Known by the version the copy is: what someone else puts there from now on is seen, and never saved over.
            latest.current = { version: copy.version, bytes: kept, locale: said };
            [current, fileNow] = [copy.Name, gone];
            if (live) (setFileId(gone), setName(copy.Name), (document.title = `${copy.Name} — ${t("app.name")}`));
          }
          // Kept on this device to go in the file, it would as the file is next opened.
          await reach.copied(left);
          if (live) setBanner(gone ? "keep.savedAsCopy" : "keep.copyNotOpened");
          return gone !== null;
        },
        over: async (kept, byItself, { locale, name }) => void (latest.current = await reach.save(kept, { from: latest.current, byItself, locale: await locale, name })),
        failed: async (kept, error) => {
          if (live) setUnsent({ bytes: kept, name: current });
          if (!(error instanceof NewerVersion || error instanceof LockedElsewhere)) throw error;
          await reopen(error instanceof NewerVersion ? "newer" : "taken");
        },
        saved: () => (pictures?.saved(), void handFonts()),
      }, { left: latest.current.asks, mayLose: engineKind === "xlsx" && formattedInPart(bytes) });
      const save = (saved: Saved) => {
        if (!saved.bytes) return;
        const handed = String(saved.name ?? "");
        const handedKind = /\.([a-z0-9]+)$/iu.exec(handed)?.[1]?.toLowerCase();
        // Another document in the engine — a new one, or this one under
        // another name — isn't saved over the page's file.
        if (handedKind === engineKind && !saved.export && handed.toLowerCase() !== engineName.toLowerCase()) return setBanner("editor.openElsewhere");
        // An export, or a copy in another format, is the person's to keep: it downloads, one as the file is shut as the file is.
        if (handedKind !== engineKind || saved.export) {
          return void download(new Uint8Array(saved.bytes), renamedAfter(current, handed.split(/[\\/]/u).pop() || engineName));
        }
        const bytes = new Uint8Array(saved.bytes);
        // One save at a time, in the order the engine handed them over.
        const said = { locale: localeSaved(engineKind), name: reach.name() };
        void saves.handed((byItself, here) => ((keptHere = here), goesOut(bytes, said, byItself, here)), bytes);
        // What is being typed in a cell isn't in it.
        if (typingCell) saves.changed();
        // Nor what was put in while the engine wrote it out, as the next of several photos: it had said that its file is
        // changed, and says so once. One that has all of it is told of as such by the next drawing.
        else void drawn().then(async () => bookChanged && (await askChanged()) && live && !printing.trying() && saves.changed()).catch(() => undefined);
      };
      // The engines read the screen's language — as it is now: the account's may have come meanwhile — and theme from the page's address as they start.
      await appearanceRead();
      if (!live) return;
      const theme = document.documentElement.dataset.theme ?? "light";
      const plain = forEngine(document.documentElement.lang || language, theme);
      try {
        void readTheme(engineKind, bytes);
        const engine = await hasLine(openInEngine(base, engineKind, canvas.current, engineName, bytes,
          { locale: language, theme, author: info.UserFriendlyName || author, account: session.user.id },
          {
            save,
            dirty: (dirty) => ((bookChanged = dirty), dirty && !printing.trying() && saves.changed()),
            typing: (typing) => {
              typingCell = typing;
              if (typing) saves.changed();
              else saves.free();
            },
            another: () => setBanner("editor.newElsewhere"),
            notOwn: () => live && setBanner("editor.openElsewhere"),
            // Drawn at once as what was drawn first goes: between the two a press was on neither, and what was typed after it had no place.
            opened: (control) => live && look.takeOver(control, () => live, (now) => flushSync(() => setOpening(now))),
            engine: (come, there) => live && coming.engine(come, there),
            fonts: (come, there) => live && coming.fonts(come, there),
            fontsMissing: () => live && setBanner("editor.fontsMissing"),
            fontsLate: () => live && setBanner("editor.fontsLate"),
            fontsCame: () => live && setBanner((said) => (said === "editor.fontsLate" ? null : said)),
          }).finally(plain));
        if (await broken) throw new FileBroken("the file is broken");
        await look.over();
        keep = contents.keeping(engine.keep);
        ({ underDraft } = engine);
        const inDrive = () => latest.current?.bytes;
        if (!contents.shut) keepsNow = leftBy(engine.now, (kept, beside) =>
          reach.keepAtOnce(kept, { from: latest.current, beside: beside ?? typed?.beside(), asks: asks(kept) }), inDrive, saves.changed, printing.trying, entered);
        askEngine = async (byItself = false) => {
          await Promise.all([printing.takeBack(), entered?.seen(bytes.length)]);
          return typed ? typed.asked(() => engine.save(byItself)) : engine.save(byItself);
        };
        printing.of({
          pdf: engine.pdf,
          made: engine.made,
          take: async () => {
            if (saves.now() === "saved" && ((await askChanged()) || (await askWriting()))) saves.changed();
            await saves.takeNow().then(() => entered?.now());
          },
          settled: () => (entered?.settled(), void askChanged().then((changed) => changed && live && saves.changed(), () => undefined)),
        });
        handFonts = engine.fonts;
        ran.current = () => (engine.ran(), void engine.fonts());
        // The spreadsheet says so in its inspection, the others in their file's facts.
        askChanged = async () => Boolean(((await engine.control.execute(engineKind === "xlsx" ? "document.inspect" : "file.info")) as { dirty?: boolean } | undefined)?.dirty);
        if (engineKind === "xlsx") askWriting = async () => Boolean(((await engine.control.uiInspect()) as { editor?: unknown } | null)?.editor);
        const letCards = watchCardDraft(engine.control, engineKind);
        // A slideshow started from the head ends its full screen with the show, and takes the keys at once.
        const whole = watchWhole(engine.control, () => stage.current, (now) => live && setCropped(now), engineKind);
        stopShown = () => (whole(), letCards());
        present.current = (from = "shown", inWindow = false) => {
          setCropped(false);
          showWhole(stage.current, () => (canvas.current?.focus({ preventScroll: true }), (from === "start" ? showFromFirst(engine.control) : engine.control.execute("show.fromCurrent")).catch(() => undefined)), inWindow);
        };
        askToSign.current = () => askForSignatures(fileNow, saves.finish, engine.pdf);
        // None of one a password keeps shut, nor its pages: those without it would see them.
        const now = () => latest.current?.bytes ?? bytes;
        pictures = contents.shut ? noPictures : keepPictures(() => fileNow, async () => engine.picture(now()), keepPages(() => fileNow, () => engine.pages(now())));
        // Opened by one who may edit it, a file its readers may only see has its pages made at once where the drive
        // asks for them, not only once it is changed: its readers see it without waiting for a change.
        wantedPages.current = () => contents.shut ? undefined : void pagesIfWanted(fileNow, () => engine.pages(now())).catch(() => undefined);
        // A document's checklists kept in step while it is edited (menus/checklist.ts).
        const stopBefore = stopSaves, stopLists = engineKind === "docx" ? keepChecklists(engine.control, () => stage.current) : undefined;
        stopSaves = () => (stopBefore(), stopLists?.());
        saveAgain.current = () => void saves.settle();
        leaving.current = leavingBy(saves, letGo, () => fileNow, async (handed) => ({ bytes: (await keep(handed)).bytes, name: current, id: reach.copyId(latest.current), copied }));
        if (latest.current?.changed && (!here || latest.current.asks)) saves.changed(); // What a page of it left here, not in the drive yet (leftSaves.ts).
        // A version restored is the file's newest again under the lock — what is unsaved saved first, as its own
        // version, or nothing is restored — and the editor opens the file again.
        restore.current = async (version: string) => {
          const of = fileNow;
          if (!(await saves.finish())) throw new Said(t("versions.unsaved"));
          // The save went in a copy: the copy is what is edited now, and the file was left as it was.
          if (fileNow !== of) throw new Said(t("versions.nowCopy"));
          await held.under((at) => at.restoreVersion(lock, version));
          await letGo();
          openAgain(fileNow, "restored");
        };
        stopIdle = letGoIdle(saves, held, {
          live: () => live,
          unsaved: () => setUnsavedAtIdle(true),
          rest: () => {
            saves.stop();
            reach.stop();
            letEdit();
            release();
            release = () => undefined;
            leaving.current = null;
            setReleased(true);
          },
        });
        // The menus stand once what was pressed and typed till now is in its place, and before the keys are let go of.
        if (live) (await typed?.again(engine.control), await (typed ?? entered)?.watch(engine.control));
        if (live) await look.handOver(engine.control, canvas.current, async () => void (live && (await stand(engine.control))), typed ?? entered);
        // With the keys, the presses: one on the cover, still there a moment later, took them from the engine and gave them to nothing.
        if (live) flushSync(() => (setOpening(null), coming.editable()));
        if (!known.hasThumbnail) pictures.saved();
        wantedPages.current();
        // A comparison the person asked for, opened for the first time, has the differences it was made for marked (compare.ts).
        if (engineKind === "docx") void makeComparison(fileNow, session.user.id, engine.control, saves).catch(() => live && setBanner("compare.unread"));
      } catch {
        // The engine didn't start or open the file: it is read instead, and
        // left for someone else to edit, or for a version of it restored here.
        (stopSaves(), stopIdle(), (leaving.current = null));
        release();
        release = () => undefined;
        letEdit();
        coming.failed();
        // Opened from what this device keeps, which may have no room for the engine (offlineKeeping.ts).
        return read(here ? "editor.engineAway" : "editor.engineFailed");
      }
    })().catch((error: unknown) => {
      if (!live) return;
      if (error instanceof NotOpened && error.status === 404) return askForAccess(fileId);
      setPhase(
        // Turned off by the organization, the drive is too: no way to it is offered.
        error instanceof NotOpened && error.reason === "domainPolicy" ? { kind: "message", key: "home.off" }
        : { kind: "message", key: "editor.failed", values: { message: saidOf(error) } });
    });
    return () => {
      live = false;
      stopWatch();
      stopIdle();
      stopShown();
      end(() => {
        stopSaves();
        stopReach();
        letEdit();
        return (letGoOf = Promise.race([release(), new Promise((done) => window.setTimeout(done, letGoMost))]));
      });
    };
  }, [opened, openings, session.user.id, printing, told, end]);
  const named = useCallback((next: string) => (setName(next), void (document.title = `${next} — ${t("app.name")}`)), []);
  const signNow = useCallback(() => askToSign.current?.() ?? Promise.resolve(), []);
  const shared = useCallback(() => wantedPages.current(), []);
  // Another function each time it was read again: what is made of the file's bytes beside it is made anew.
  const bytes = useCallback(() => (open.current?.shut ? open.current.bytes : latest.current?.bytes ?? null), [anew.times]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    fileId, name, kind, facts, phase, control, canvas, stage, reading, sheets, printing, coming,
    // What is said of it: how its saving goes, a banner, who holds it, and what the person is asked.
    state, failing, away, banner, setBanner, holder, free, apart, setApart, released, unsavedAtIdle, setUnsavedAtIdle, out, unsent, asked, asking,
    // How the engine, and what is drawn to read before it, stand in the page.
    cropped, opening, looked, untouchable, lightShown, readingAs,
    ran, present, saveAgain, takeHere, wantedPages, restore, held, toLeave, settle, letGo, named, signNow, shared, bytes, readAgain: anew.heard, keptHeard,
  };
}
