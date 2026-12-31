// The editor's engine as the server's Office Editor package carries it: its
// page host (craft-host.js) and its fit to Leafen (engine-fit.js), loaded
// from the address the server gives for the package it trusts. The engines'
// own code is the package's, never changed here.
import type { PrintedPart } from "./printing";
import { printPdf } from "./printPdf";
import { mendPackage, mendQuietFiles, openPageAgainWhole } from "@leafen/shared-web/packageFiles";
import type { Coming } from "@leafen/shared-web/wholeFiles";
import { readEngineFile } from "@leafen/shared-web/engineFiles";
import { drawnImage, topOf } from "./pictures";
import { officeFile } from "./shutFiles";
import { drawsToRead } from "./read";
import type { Paged } from "./pages";
import { lettersOf } from "./columnLetters";
import { pagesOfWorkbook } from "./sheetPages";
import { pictureOfWorkbook } from "./sheetPicture";
import { readSheetProtections, readSheetShows } from "./menus/sheetShows";
import { bookBeside, copyBeside } from "./menus/carriedCells";
import { formatNumber } from "./i18n";
import type { Shows } from "./engineShows";
import { pageEngine, type PageEngine } from "./pageEngine";
import { openInRow } from "./pageRow";
import { followWorkbook, lightRegion, ownLocale } from "./menus/sheetLocale";
import { editingLocaleOf } from "./sheetFileLocale";
import { fieldFonts, type FieldFonts } from "./fieldLetters";
import { forEngine } from "./packages";
import { tellUnlike, type Unlike } from "./openedUnlike";
import { handsAtOnce, type AtOnce } from "./atOnce";
import { putBack, whoseNow, writersAre, type WhoseAsKnown, type WhoseIs, type Writer } from "./commentWriters";
import type { Spot } from "./chosenCells";

export type Kind = "docx" | "xlsx" | "pptx";

type Engine = { app: string; /** The PDF it makes, asked as `asked` says, with what it can't draw put in. */ printable?: (pdf: Uint8Array, control: Control, asked?: object) => Promise<Uint8Array> };
/** The engine as the page asks it (pageEngine.ts). */
export type EngineControl = PageEngine<Control>;
export type DrawUnseen = <T>(work: () => Promise<T>) => Promise<T>;
/** From 1.0.149: what a person types or presses while a paste, a copy or a cut is on its way comes after it (the package's keys-held.js). */
export type Pastes = {
  /** Has what comes after now wait for `work`, and answers it; `put` does it with no answer waited for, the page left before. */
  wait: <T>(work: Promise<T>, put?: () => void) => Promise<T>;
  /** Hands an event to the engine now, whatever waits: a paste on its way itself. */
  tell: (target: EventTarget, event: Event) => void;
  /** Whether an event is one that waits, and comes again in its turn. */
  holds: (event: Event) => boolean;
  /** Does `again` in the turn of what comes now, instead. */
  keep: (again: () => void) => void;
  /** Whether anything waits, which the document hasn't till the engine is given it. */
  waiting: () => boolean;
  /** Till it has been given all of it. */
  settled: () => Promise<void>;
  /** Has it given that now, with no answer waited for, as the page is left. */
  now: () => Promise<void>;
  /** When the document was last given any of it, a paste or what was written behind one. */
  gaveAt?: () => number;
  /** What waits as it was typed, in its order: words, a key, null for anything else; and who is told of each that comes. */
  typed?: () => (string | KeyboardEvent | null)[];
  typedTo?: (tell: () => void) => void;
};
/** `at` where the caret stood as a comment was put on the word around it, by the count before that: an older package doesn't go back there. */
export type PastMark = (made: { id: number; at?: Spot } | { name: string }) => Promise<void>;
/** What an engine says of itself and of what it shows. */
export type Inspected = {
  documents?: { path?: string; title?: string }[]; showing?: unknown; backstage?: unknown; dialog?: unknown; dialogs?: unknown[];
  dialogRect?: unknown; window?: unknown;
  ui?: { backstage?: unknown; ribbonCollapsed?: boolean };
};
type Control = {
  pastes?: Pastes;
  /** From 1.0.154: does `work` with the engine drawing all the while, its page seen or not (the package's unseen.js). */
  drawUnseen?: DrawUnseen;
  /** A presentation's, in the package beside the box its notes are written in (notes-pane.js): what is chosen in it, and the Edit menu's work there. */
  inBox?: { words: () => string; all: () => void; remove: () => void; paste: (words: string) => void; overChosen?: () => Promise<boolean> };
  /** A later package's, for a presentation (its notes-steps.js): has what is written in its notes in it, as the step done last, and whether the notes have the keys. */
  notesIn?: () => Promise<boolean>;
  inNotes?: () => boolean;
  /** A later package's, in a document: puts the caret past a comment just made, or chooses the words of a bookmark again (its comment-marks.js). */
  pastMark?: PastMark;
  execute: (command: string, params?: object) => Promise<unknown>;
  request: (method: string, params?: object) => Promise<unknown>;
  uiInspect: () => Promise<Inspected>;
  shows?: Shows<Inspected>;
  /** A later package's: whether an event of the mouse is on a bar the file is scrolled by, which takes the keys from nothing (its bars.js). */
  onBar?: (event: MouseEvent) => boolean;
  /** From 1.0.129: has what draws words that may be written next read ahead. */
  wordsSoon?: (words: string) => void;
};
/** Hands an engine what draws the fonts its text is set in by now; `chosen`, for the spreadsheet, which doesn't tell which: those its person has set cells in. */
type More = (control: Control, chosen?: string[]) => Promise<void>;
/** The fonts a file is drawn with, as they come. */
type Fonts = { all: Promise<unknown[]>; soFar: () => unknown[]; more: More; /** From 1.0.28. */ failed?: () => number };
type Host = {
  engines: Record<Kind, Engine>;
  canDraw: () => boolean | Promise<boolean>;
  startEngine: (engine: Engine, canvas: HTMLCanvasElement, on: Record<string, (...detail: never[]) => void>) => Promise<unknown>;
  /** From 1.0.44: fetches and compiles an engine ahead of its start, which then takes it; from 1.0.45 more than one hears it come. */
  prepareEngine?: (engine: Engine) => { listen?: (to: (come: number, there: number) => void) => unknown } | undefined;
  // A package before 1.0.21 has the second, which hands every file the same Hangul font.
  readFonts?: (kind: Kind, bytes: Uint8Array) => Promise<{ first: unknown[]; more: More }>;
  /** A package from 1.0.24: the fonts as they come, with how much of them has (`progress`); from 1.0.25 by the screen's language too. */
  readFontsAsTheyCome?: (kind: Kind, bytes: Uint8Array, progress?: (come: number, there: number) => void, language?: string) => Promise<Fonts>;
  readHangulFonts?: (engine: Engine) => Promise<unknown[]>;
  addFonts: (control: Control, fonts: unknown[]) => Promise<void>;
  /** From the package whose engines have their pictures seldom while the page draws a file to be read (read.ts). */
  drawsSeldomWhile?: (is: () => boolean) => void;
  openFile: (engine: Engine, canvas: HTMLCanvasElement, name: string, bytes: Uint8Array) => void;
  /** From 1.0.84: has the engines and the fonts read by the page's own way. */
  readFilesWith?: (read: (address: string, init?: RequestInit) => Promise<Response>) => void;
  opened: (control: Control, name: string) => Promise<void>;
};
/** What an engine is fitted to: the screens' language, their theme, the person's name, and (from 1.0.106) a workbook's own locale. */
type Fitted = { locale: string; theme: string; author: string; region?: string };
type OneDocument = (() => void) & { there?: () => Promise<boolean>; was?: () => boolean };
type Fit = {
  fitEngine: (control: Control, kind: Kind, context: Fitted) => Promise<void>;
  /** From 1.0.106: the spreadsheet's language and the region it draws in, again as they change. */
  fitLanguage?: (control: Control, kind: Kind, context: Pick<Fitted, "locale" | "region">) => Promise<void>;
  /** From the package whose spreadsheet works a workbook out in its own locale: gives the open one another, and says which it has. */
  giveLocale?: (control: Control, tag: string) => Promise<void>;
  ownLocaleOf?: (control: Control) => Promise<string>;
  /** From 1.0.139 it leaves what the page opened itself (`beside`), and says whether the file's own document is in front (`there`). */
  keepOneDocument: (control: Control, canvas: HTMLCanvasElement, kind: Kind, name: () => string, told: () => void, beside?: () => boolean)
    => OneDocument | void;
  /** From 1.0.85 to 1.0.92: what an engine took only with a document open, which fitEngine sets from 1.0.93. */
  fitDocument?: (control: Control, kind: Kind) => Promise<void>;
  // A package before 1.0.16 has none.
  nameInAddress?: (kind: Kind, context: { author: string }) => () => void;
};
/** From the package that names what of a workbook its engine doesn't take, answers that; one before it leaves the engine's own line of it. */
type Opening = { closeOpeningMessage: (control: Control, canvas: HTMLCanvasElement) => Promise<Unlike | void> };
type CellEditing = {
  watchCellEditing: (watched: { control: Control; canvas: HTMLCanvasElement; saving: { typing: (typing: boolean) => void } }) => (byItself?: boolean) => Promise<unknown>;
  /** From the package whose spreadsheet saves under what is being typed, leaving it as it is. */
  savesUnderDraft?: boolean;
};

/** The engine with a file open in it (openInEngine). */
type OpenedEngine = {
  control: EngineControl;
  /** Asks the engine for its save; saving by itself, false where it won't now (cell-editing.js). */
  save: (byItself?: boolean) => Promise<unknown>;
  /** Whether a save by itself leaves what is being typed in a cell as it is, and need not wait for it. */
  underDraft: boolean;
  keep: (bytes: Uint8Array) => Promise<Kept>;
  /** The file as it is at this moment, as `keep` would have it, with nothing waited for: as the page is left (atOnce.ts). */
  now: AtOnce["now"];
  picture: (saved: Uint8Array) => Promise<HTMLCanvasElement | null>;
  /** The file as it stands, saved or not, as a PDF: all of it, or of a workbook the sheet shown alone. */
  pdf: (what?: PrintedPart) => Promise<Uint8Array>;
  /** A file the engine makes of the one open, by a command handing it over as a save under `path` (a web page the word processor writes). */
  made: (path: string, command: string, params?: object) => Promise<Uint8Array>;
  /** Its pages for someone who may see it and not take it (pages.ts): a workbook's each sheet as a table, of `saved`'s looks and the words shown now. */
  pages: (saved: Uint8Array) => Promise<Paged>;
  fonts: () => Promise<void>;
  ran: () => void;
};

/** A cell whose formatting on part of its text the engine can't keep: where it is, and where it was in the file opened (a package before 1.0.20 doesn't say). */
export type LostCell = { sheet: string; ref: string; was?: string };
/**
 * A save as it goes to the drive: with what the engine doesn't write kept,
 * and what can't be — where it could be judged at all. An unjudged save may
 * lose any of it, so it is never taken as one that loses nothing.
 */
export type Kept = { bytes: Uint8Array; lost: LostCell[]; judged: boolean };
// A package before 1.0.17 has none.
/** From 1.0.223. */
type TheirComments = { keepTheirs: (control: Control, kind: Kind, on: { whose: WhoseIs; kept: (author: string) => void }) => () => void };
type KeepParts = {
  /** From 1.0.223. */
  whoseAsKnown?: WhoseAsKnown;
  keepParts: (file: { ext: Kind; original: Uint8Array; person: Writer }) => {
    seen: (bytes: Uint8Array) => void;
    keep: (bytes: Uint8Array) => Promise<Kept>;
    /** The account of each of the file's comments that says one, and a save that says them with nothing waited for: none of an older package. */
    writers?: Promise<Map<string, string>>;
    unsigned?: Promise<Set<string>>;
    now?: (bytes: Uint8Array) => Uint8Array;
  };
};

export type Saved = { name?: string; bytes?: ArrayBuffer | Uint8Array; export?: boolean };

/** How long the engine has to hand over its save of the file untouched. */
const untouchedWait = 30_000;

// Where the package's engines are (packages.ts).
export { engineBase } from "./packages";

/**
 * Fetches and compiles the engine for a kind while the page still opens the
 * file, so that it has come by the time the file has: where the package can.
 * `heard` hears its bytes come and there are as they come, the first time in
 * a browser. Nothing is said of what fails here — the engine's start says it.
 */
export function prepareEngine(base: string, kind: Kind | null, heard?: (come: number, there: number) => void): void {
  if (!kind) return;
  void (import(/* @vite-ignore */ `${base}craft-host.js`) as Promise<Host>)
    .then((host) => {
      host.readFilesWith?.(readEngineFile);
      host.drawsSeldomWhile?.(drawsToRead);
      const coming = host.prepareEngine?.(host.engines[kind]);
      if (heard) coming?.listen?.(heard);
    })
    .catch(() => undefined);
}

/**
 * What an editor can't start without, of the package. Where it fails by a
 * file this browser kept cut short, that is fetched anew and the page opens
 * the file again by itself: no one could write in it yet.
 */
const needed = <Part>(base: string, part: Promise<Part>, coming?: Coming): Promise<Part> =>
  part.catch(async (error: unknown) => {
    await openPageAgainWhole(base, { coming });
    throw error;
  });
const partOf = <Part>(base: string, name: string) => needed(base, import(/* @vite-ignore */ `${base}${name}`) as Promise<Part>);

/** Where the person pressed while the file was read first, shown in the editor (pressed-place.js). */
export type PressedPlace = {
  watchPresses: (kind: Kind, light: HTMLElement, tabs: HTMLElement, press: (place: object | null) => void) => Presses;
  showPressed: (kind: Kind, control: EngineControl, canvas: HTMLCanvasElement, place: object) => Promise<boolean>;
  pressCanvas: (canvas: HTMLCanvasElement, x: number, y: number) => Promise<void>;
};
export type Presses = { down: () => boolean; stop: () => void };
export const pressedPlace = (base: string) => partOf<PressedPlace>(base, "pressed-place.js");

/** What of an engine is asked to show a place in its file. */
export type Looks = Pick<Control, "execute" | "request" | "uiInspect">;
/** What the person was reading in the file read first, shown in the editor (read-place.js): none in a package before it, where the editor is as it opens. */
export type ReadPlace = {
  lookedAt: (kind: Kind, light: HTMLElement, tabs: HTMLElement, always?: boolean) => object | null;
  lookAt: (kind: Kind, control: Looks, canvas: HTMLCanvasElement, place: object, signal: AbortSignal) => Promise<boolean>;
};
export const readPlace = (base: string) => (import(/* @vite-ignore */ `${base}read-place.js`) as Promise<ReadPlace>).catch(() => null);

/** The fonts `read` reads, those this browser kept cut short fetched anew and read again: a font is none of what breaks for good in a page. */
async function wholeFonts(base: string, read: () => Promise<Fonts>): Promise<Fonts> {
  let fonts = await read();
  const all = fonts.all.then(async (come) => {
    // Those the server reads from their makers aren't compressed, and fail nowhere: the engine would be handed half a font.
    const mended = fonts.failed?.() ? await mendPackage(base) : await mendQuietFiles(base, (path) => /\.[ot]tf$/u.test(path));
    if (!mended) return come;
    fonts = await read();
    return fonts.all;
  });
  return { all, soFar: () => fonts.soFar(), more: (control, chosen) => fonts.more(control, chosen), failed: () => fonts.failed?.() ?? 0 };
}

/**
 * Has the engine keep its ribbon folded: the menu bar and the toolbar over
 * it (menus/) run its commands, and the rows its ribbon leaves are cut away
 * (styles `canvas.menus`). The word processor reads that from its settings
 * as it starts; the others are told once they have.
 */
function foldRibbon(kind: Kind) {
  if (kind !== "docx") return;
  const key = "wordcraft.ui";
  let kept: Record<string, unknown> = {};
  try {
    kept = (JSON.parse(window.localStorage.getItem(key) ?? "{}") ?? {}) as Record<string, unknown>;
  } catch {
    // What can't be read the engine starts anew too.
  }
  window.localStorage.setItem(key, JSON.stringify({ ...kept, ribbonCollapsed: true }));
}

/**
 * Keeps the word processor's mini toolbar from showing over what is chosen
 * with the mouse: the menu bar and the toolbar format it; and its own ribbon folded under them, as
 * the page has a toolbar of its own. Nor does it open its window over a file whose fonts this
 * computer lacks — one Word writes today, in its own Aptos, is — which stood in English over the
 * engine's own screen till it was closed: another font is shown, with nothing said. Word's own
 * options, kept in the engine's settings file, which it reads as it starts (these are read from
 * there, not from wordcraft.ui); a browser it hasn't started in yet is given the lines, the rest
 * its defaults.
 */
function wordOptions(kind: Kind) {
  if (kind !== "docx") return;
  const key = "wordcraft/config.toml";
  let kept = window.localStorage.getItem(key) ?? "schema_version = 1\n";
  for (const [name, value] of [["miniToolbar", "false"], ["ribbonCollapsed", "true"], ["fontDownloadNotice", "false"]]) {
    const line = `${name} = ${value}`;
    if (new RegExp(`^${line}$`, "m").test(kept)) continue;
    // A key of the file's top, before its first [section].
    const top = kept.search(/^\[/m);
    kept = new RegExp(`^${name} = `, "m").test(kept) ? kept.replace(new RegExp(`^${name} = .*$`, "m"), line)
      : top < 0 ? `${kept.replace(/\n?$/, "\n")}${line}\n` : `${kept.slice(0, top)}${line}\n${kept.slice(top)}`;
  }
  window.localStorage.setItem(key, kept);
}

let begun = false;
/**
 * Whether an engine was started in this page, which runs one of a kind and no more: started once more it draws a file on
 * another canvas, while what commands it (window.<app>) goes on commanding the first. A file opened so was saved as the
 * one before it was, by who had that open, and what was written in it never was. What opens a file again loads its page anew.
 */
export const engineBegun = () => begun;

/**
 * Starts the engine for a kind on a canvas and opens bytes in it, the
 * person's name as the author of what they comment and change, which the
 * package's fit to Leafen hands the engines that take one. Answers `keep`,
 * which makes each save the engine hands over the one to put in the drive:
 * an engine writes some parts of a file afresh from what it read of them, so
 * the engine saves the file once as it opened, untouched, and what of it a
 * save still writes the same goes back as the file had it (the package's
 * keep-parts.js). That save is had before anyone may change the file: the
 * page lets no key or press through until this is done (`opened` tells when
 * the file is there to be seen). `fonts` hands the engine what draws a font
 * something was set in since, and `ran` is called after a command that may
 * have saved the file under another name or in another format.
 */
export async function openInEngine(base: string, kind: Kind, canvas: HTMLCanvasElement, name: string, content: Uint8Array,
  context: { locale: string; theme: string; author: string; account?: string },
  on: {
    save: (saved: Saved) => void; dirty: (dirty: boolean) => void; typing: (typing: boolean) => void; another: () => void; opened: (control: Looks) => void;
    /** A save wasn't asked of the engine: a document other than the file's own is in front. */
    notOwn?: () => void;
    /** The engine itself while it comes, the first time in a browser: the bytes come and there are. */
    engine?: (come: number, there: number) => void;
    /** The fonts the file needs while they come: the bytes come and there are; told (0, 0) once the file opens with what has come. */
    fonts?: (come: number, there: number) => void;
    /** Some of the file's fonts couldn't be had: it shows in faces like them. */
    fontsMissing?: () => void;
    /** The file opened before all its fonts came (they stopped coming): it shows in faces like them until they do. */
    fontsLate?: () => void;
    /** The fonts the file opened without have all come since, and it is drawn in them. */
    fontsCame?: () => void;
  },
): Promise<OpenedEngine> {
  begun = true;
  tellUnlike(null);
  // One kept shut opens by the passwords the page keeps, or fails: an engine given it so waits without end, or says it is damaged.
  const { bytes } = await officeFile(base, kind, content);
  const host = await partOf<Host>(base, "craft-host.js");
  host.readFilesWith?.(readEngineFile);
  const fit = await partOf<Fit>(base, "engine-fit.js");
  const parts = await partOf<KeepParts>(base, "keep-parts.js").catch(() => null);
  const readied = forEngine(base, kind, bytes, kind === "xlsx" ? lightRegion() : undefined);
  const engine = host.engines[kind];
  const me = { name: context.author, account: context.account ?? "" };
  const keeper = parts?.keepParts({ ext: kind, original: bytes, person: me });
  // Not of one opened beside it to be printed or drawn, in which nobody writes.
  if (context.account) writersAre(parts?.whoseAsKnown, keeper?.writers && keeper.unsigned && { writers: keeper.writers, unsigned: keeper.unsigned }, me);
  // The engine's save of the file untouched goes to the keeping, not the drive;
  // a change the engine tells of before it makes that save no untouched one.
  let untouched: ((saved: Saved) => void) | null = null;
  let changed = false;
  const untouchedIs = (saved: Uint8Array) => keeper && (keeper.seen(saved), atOnce.began(saved, bytes, keeper.keep));
  // That save still to come after it was no longer waited for. Come late it is the file untouched yet, or — changed
  // meanwhile — nobody's: not a save the person made, nor one with what they changed, so the engine is asked anew.
  let owed = false;
  let again: () => void = () => undefined;
  // The word processor and the presentations hand a picture or a PDF over as they do a save, by how its name ends.
  const asides = new Map<string, (bytes: Uint8Array) => void>();
  const aside = async (ending: string, command: string, parameters: object): Promise<Uint8Array> => {
    const made = new Promise<Uint8Array>((resolve) => asides.set(ending, resolve));
    try {
      await control.execute(command, parameters);
      return await made;
    } finally {
      asides.delete(ending);
    }
  };
  const printable = async (pdf: Uint8Array, asked?: object) => (engine.printable ? engine.printable(pdf, control, asked) : pdf);
  let oneDocument: OneDocument | void = undefined;
  const atOnce = handsAtOnce(base, kind, () => control);
  // A document's fields are drawn in fonts that go into no file (fieldLetters.ts).
  const fields = kind === "docx" ? fieldFonts((name) => partOf<object>(base, name)) : null;
  let ownFonts: FieldFonts | null = null;
  void fields?.then((fonts) => (ownFonts = fonts));
  const inOwnFonts = async (detail: Saved): Promise<Saved> =>
    (ownFonts && detail.bytes ? { ...detail, bytes: await ownFonts.inOwnFonts(new Uint8Array(detail.bytes), detail.name ?? "") } : detail);
  const handed = (detail: Saved) => {
    if (atOnce.takes(detail)) return;
    const asked = [...asides].find(([ending]) => detail.name?.toLowerCase().endsWith(ending))?.[1];
    if (asked) return void inOwnFonts(detail).then(({ bytes }) => asked(new Uint8Array(bytes ?? [])));
    if (untouched) return untouched(detail);
    // Whatever it is called: a new document may have the file's name.
    if (!detail.export && oneDocument?.was?.() === false) return on.notOwn?.();
    if (!owed) {
      atOnce.came(detail);
      return detail.export || !detail.name?.toLowerCase().endsWith(`.${kind}`) ? void inOwnFonts(detail).then(on.save) : on.save(detail);
    }
    owed = false;
    if (changed) again();
    else if (detail.bytes) untouchedIs(new Uint8Array(detail.bytes));
  };
  foldRibbon(kind);
  wordOptions(kind);
  const unnamed = fit.nameInAddress?.(kind, context) ?? (() => undefined);
  let ready: () => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const started = new Promise<void>((resolve, reject) => ((ready = resolve), (fail = reject)));
  // Given up once nothing of it has come for a minute, or it has all come and it doesn't start: not while it still
  // comes, which on a slow line takes longer than that.
  let timer = 0;
  const wait = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fail(new Error("the editor didn't start")), 60_000);
  };
  wait();
  const alike = () => Promise.resolve(host.readHangulFonts?.(engine) ?? []).then((first) => ({ first, more: async () => undefined }));
  // The file waits for all its fonts, their progress shown (the user's choice, 2026-12-14), unless they stop
  // coming for fontsStallMost: then it opens with those come, and the engine draws again with the rest as they come.
  // Once it opens, how much of them has come is told no more: the file can be edited, and that some are late is said
  // (fontsLate) till they have come.
  let lastCame = Date.now(), fontsAwaited = true;
  const progress = (come: number, there: number) => ((lastCame = Date.now()), fontsAwaited && on.fonts?.(come, there));
  const fonts = (host.readFontsAsTheyCome
    ? wholeFonts(base, () => host.readFontsAsTheyCome!(kind, bytes, progress, context.locale))
    : (host.readFonts ? host.readFonts(kind, bytes) : alike()).then(({ first, more }) => ({ all: Promise.resolve(first), soFar: () => first, more, failed: () => 0 }))
  ).catch(() => null);
  const fontsWaited = new Promise<null>((done) => {
    const watch = window.setInterval(() => Date.now() - lastCame > fontsStallMost && (window.clearInterval(watch), done(null)), 1000);
    void fonts.then((read) => read?.all).finally(() => window.clearInterval(watch));
  });
  host
    .startEngine(engine, canvas, {
      coming: (come: number, there: number) => (wait(), on.engine?.(come, there)),
      ready: () => ready(),
      failed: (detail: { error?: unknown }) => fail(new Error(String(detail?.error ?? "the editor couldn't start"))),
      dirty: (detail: { dirty?: boolean }) => {
        if (detail?.dirty) changed = true;
        const dirty = atOnce.dirty(Boolean(detail?.dirty)), copying = dirty && copyBeside();
        if (!copying) return on.dirty(dirty);
        // Of the copy alone, or of the file too: changed meanwhile, it is told of no more, so it is asked once the copy is closed.
        void copying.then(() => control.execute("document.inspect")).then((book) => Boolean((book as { dirty?: boolean } | null)?.dirty), () => true)
          .then((own) => own && on.dirty(true));
      },
      save: handed,
      // What the engine prints itself, by its keys or its print page.
      print: (pdf: ArrayBuffer | null) => pdf && void printable(new Uint8Array(pdf)).then(printPdf, () => undefined),
    } as Record<string, (...detail: never[]) => void>)
    .catch(fail);
  try {
    await needed(base, started, on.engine);
  } finally {
    window.clearTimeout(timer);
    unnamed();
  }
  const control = (globalThis as unknown as Record<string, Control>)[engine.app];
  // In the language the screens speak now — the account's may have been read since the page started — and a workbook in
  // its locale (sheetLocale.ts); the spreadsheet again as either changes while it runs, till another engine of its takes its place.
  const fitted = () => ({ ...context, locale: document.documentElement.lang || context.locale, region: kind === "xlsx" ? ownLocale() || undefined : undefined });
  await fit.fitEngine(control, kind, fitted());
  const stop: (() => void) | null = kind === "xlsx" && fit.fitLanguage ? followWorkbook(() => {
    if ((globalThis as unknown as Record<string, Control>)[engine.app] !== control) return stop?.();
    void fit.fitLanguage?.(control, kind, fitted()).catch(() => undefined);
  }) : null;
  const { giveLocale, ownLocaleOf } = fit;
  editingLocaleOf(kind === "xlsx" && giveLocale && ownLocaleOf ? { give: (tag) => giveLocale(control, tag), own: () => ownLocaleOf(control) } : null);
  // Set, not flipped: the spreadsheet keeps its ribbon's state in this browser, so a flip every
  // opening showed its ribbon under the toolbar every other time.
  if (kind !== "docx") await control.request("ui.set", { ribbonCollapsed: true }).catch(() => undefined);
  // The spreadsheet draws a sheet at 100% a fifth smaller than its sizes are (its DISPLAY_SCALE), so its letters were
  // smaller than they are at 100%: all of it larger by as much, its own rows with it, which the cut-away reckons with.
  if (kind === "xlsx") await control.execute("view.interfaceScale", { percent: 125 }).catch(() => undefined);
  // A presentation's slideshow plays alone however it is started: the engine's own presenter window, which it
  // opens beside a show as it starts, is the page's Presenter view instead (PresenterView.tsx). Left on, a
  // browser blocked it and showed a button of the engine's over the slides, and the Leafen app's window, which
  // hands a new window to the browser, ended the show's full screen as the browser came forward.
  if (kind === "pptx") await control.execute("show.presenter", { on: false }).catch(() => undefined);
  const read = await fonts;
  const inTime = read && (await Promise.race([read.all, fontsWaited]));
  const fontsNow = inTime ?? read?.soFar() ?? [];
  await host.addFonts(control, fontsNow);
  fontsAwaited = false;
  on.fonts?.(0, 0);
  if (read && !inTime) {
    on.fontsLate?.();
    void read.all.then((every) => host.addFonts(control, every.filter((font) => !fontsNow.includes(font))))
      .then(() => (read.failed?.() ?? 0) === 0 && on.fontsCame?.()).catch(() => undefined);
  }
  void read?.all.then(() => (read.failed?.() ?? 0) > 0 && on.fontsMissing?.(), () => undefined);
  host.openFile(engine, canvas, name, (await readied) ?? bytes.slice(0));
  // What each sheet's view shows, which View › Show ticks and the engine answers no question of (menus/sheetShows.ts).
  if (kind === "xlsx") void readSheetShows(bytes).catch(() => undefined);
  await host.opened(control, name);
  // What the protections of the sheets the engine has protected allow: read from the file after their cells, and only theirs.
  if (kind === "xlsx") {
    void control.execute("document.inspect", {}).then((book) => {
      const { sheets = [] } = (book ?? {}) as { sheets?: { name: string; protected?: boolean }[] };
      return readSheetProtections(bytes, new Set(sheets.filter((sheet) => sheet.protected).map((sheet) => sheet.name)));
    }).catch(() => undefined);
  }
  // The spreadsheet's message of what it handles differently in the file takes every key until it closes: it closes as
  // the file opens (the package's own, which may wait for the focus), and what it said is said over the sheet (openedUnlike.ts).
  if (kind === "xlsx") {
    const closing = partOf<Opening>(base, "opening-message.js").then((opening) => opening.closeOpeningMessage(control, canvas)).then(tellUnlike);
    await Promise.race([closing.catch(() => undefined), new Promise((done) => window.setTimeout(done, openingMessageWait))]);
  }
  // A document opens at 100%, as every one does, not at the zoom Word kept in it (its own, such as best fit); a view,
  // not a change: the file isn't touched.
  if (kind === "docx") await openInRow(control).catch(() => undefined);
  await fit.fitDocument?.(control, kind);
  on.opened(control);
  // What another said on a cell stays, where the engine's own list of the comments would take it away.
  if (kind === "xlsx" && context.account) {
    void partOf<TheirComments>(base, "their-comments.js").then(({ keepTheirs }) => keepTheirs(control, kind, { whose: whoseNow, kept: putBack })).catch(() => undefined);
  }
  // The page edits its one file: another document the engine opens is closed.
  oneDocument = fit.keepOneDocument(control, canvas, kind, () => name, on.another, bookBeside);
  if (keeper) {
    const handed = new Promise<Saved | null>((resolve) => {
      untouched = resolve;
      window.setTimeout(() => resolve(null), untouchedWait);
    });
    await control.execute("file.save").catch(() => undefined);
    const saved = await handed;
    untouched = null;
    if (saved?.bytes && !changed) untouchedIs(new Uint8Array(saved.bytes));
    owed = !saved;
  }
  const keep = async (saved: Uint8Array): Promise<Kept> => {
    const kept = keeper ? await keeper.keep(saved) : { bytes: saved, lost: [], judged: false };
    if (kept.judged) atOnce.became(saved, kept.bytes);
    return kept;
  };
  // Saving asks the engine for its Save. What is typed in a spreadsheet's cell isn't in its workbook till it is
  // entered: Save pressed enters it first, and one by itself saves the workbook without it, the cell left as it is.
  let underDraft = false;
  // A save is of whatever document is in front, and the drive's file is its own alone: with another there, however it
  // came, the engine isn't asked to save, and what is in the drive stays.
  const ownInFront = async () => {
    for (let tries = 0; (await oneDocument?.there?.()) === false; tries += 1) {
      if (!tries) oneDocument?.();
      if (tries === 20) throw (on.notOwn?.(), new Error("another document is in front of the file's own"));
      await new Promise((done) => window.setTimeout(done, 100));
    }
  };
  const saving: Control = Object.assign(Object.create(control) as Control, {
    execute: (command: string, params?: object) => (command === "file.save" ? ownInFront().then(() => control.execute(command, params)) : control.execute(command, params)),
  });
  let save: (byItself?: boolean) => Promise<unknown> = () => saving.execute("file.save").then(() => undefined);
  if (kind === "xlsx") {
    const cells = await partOf<CellEditing>(base, "cell-editing.js");
    save = cells.watchCellEditing({ control: saving, canvas, saving: { typing: on.typing } });
    underDraft = Boolean(cells.savesUnderDraft);
  }
  again = () => void save().catch(() => undefined);
  const picture = async (saved: Uint8Array): Promise<HTMLCanvasElement | null> => {
    if (kind === "xlsx") return pictureOfWorkbook(saved, (sheet, rows, columns) => shownCells(control, sheet, rows, columns));
    if (kind === "pptx") {
      const { png } = (await control.execute("file.render", { slide: 0, scale: 0.75 })) as { png: string };
      return topOf(await drawnImage(`data:image/png;base64,${png}`));
    }
    const png = await aside("leafen-picture.png", "file.exportPng", { path: "leafen-picture.png", page: 1, scale: 1.2 });
    const address = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
    return drawnImage(address).then(topOf).finally(() => URL.revokeObjectURL(address));
  };
  const pdf = async (what: PrintedPart = "all"): Promise<Uint8Array> => {
    if (kind === "docx") return aside("leafen-pages.pdf", "file.exportPdf", { path: "leafen-pages.pdf" });
    if (kind === "pptx") return aside(".pdf", "app.print", {});
    const asked = typeof what === "string" ? { sheets: what } : what, { base64 } = (await control.execute("file.print", asked)) as { base64: string };
    return printable(Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)), asked);
  };
  const pages = async (saved: Uint8Array): Promise<Paged> => {
    const sheets = kind === "xlsx" ? await pagesOfWorkbook(saved, (sheet, rows, columns) => shownCells(control, sheet, rows, columns)).catch(() => null) : null;
    return sheets ?? { pdf: await pdf() };
  };
  const chosen = new Set<string>();
  const more = () => fonts.then((read) => read?.more(control, [...chosen])).catch(() => undefined);
  const made = (path: string, command: string, params: object = {}) => aside(path, command, { ...params, path });
  const now: AtOnce["now"] = (sure, give, how) => atOnce.now(sure, (left, clean) => {
    const own = left && (ownFonts?.inOwnFontsNow(left) ?? left);
    give(own && (keeper?.now?.(own) ?? own), clean);
  }, how);
  return { control: pageEngine(control, kind, fields, (font) => chosen.add(font)), save, underDraft, keep, now, picture, pdf, made, pages, fonts: more, ran: () => oneDocument?.() };
}

/** How long the file's showing waits on the spreadsheet's message closing, in milliseconds. */
const openingMessageWait = 2_000;

/** How long a file's fonts may stop coming, in milliseconds, before it opens with those that have come. */
const fontsStallMost = 30_000;

/** What the spreadsheet shows in a sheet's first cells, and which of them are numbers. */
async function shownCells(control: Control, sheet: number, rows: number, columns: number) {
  const range = `A1:${lettersOf(columns - 1)}${rows}`;
  const read = async (formatted: boolean) => ((await control.execute("sheet.read", { sheet, range, formatted })) as { values: unknown[][] }).values;
  const [words, values] = [await read(true), await read(false)];
  return words.map((row, at) => row.map((word, column) => ({ words: word === null || word === undefined ? "" : String(word), number: typeof values[at]?.[column] === "number" })));
}

/** Whether this browser can draw the engines at all. */
export async function engineCanDraw(base: string): Promise<boolean> {
  const host = await partOf<Host>(base, "craft-host.js");
  return await host.canDraw();
}

// Reading in the light view is the one reading module's (read.ts).
export { readInLight } from "./read";

/** Bytes as megabytes, one place after the point: how much of the engine, or of a file's fonts, has come. */
export const megabytes = (bytes: number) => formatNumber(bytes / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** How much of what there is has come, in whole percent, not 100 before it all has. */
export const percentOf = (come: number, there: number) => (there > 0 ? Math.min(99, Math.floor((come / there) * 100)) : 0);
