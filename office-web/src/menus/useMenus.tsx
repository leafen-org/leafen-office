// The menu bar and the toolbar at work over an engine: what a line's doing
// is given to do with — the engine's commands, the clipboard, a picture from
// the computer, a small window —, and where the person is, for what they show.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { clipboardEvent } from "@leafen/shared-web/clipboardEvent";
import { keepCopiedCells } from "@leafen/shared-web/copiedCells";
import { readPaste } from "@leafen/shared-web/copyParts";
import { pictureBase64 } from "../base64";
import { downloadedAs, madeToDownload } from "../download";
import { afterLetter, drawn, endLetter, endWriting } from "../composing";
import { isLook } from "../cellLooks";
import { givenBack, keysWait, pastesOf, tellPaste } from "../held";
import type { Control } from "../engineCalls";
import type { EngineControl, Kind } from "../engine";
import { useEngineRefuses } from "../engineRefuses";
import { useEngineWindows } from "./engineWindows";
import { t, type MessageKey } from "../i18n";
import { goneWithKeysBack, keysBackTo } from "../keysBack";
import { toastFor } from "../motion";
import { rowsByTab } from "../newCells";
import { atWork } from "../askedFirst";
import { asOne } from "../pageEngine";
import { PrintSettings } from "../PrintSettings";
import type { PrintedPart } from "../printing";
import { printPdf } from "../printPdf";
import { ProtectedSheet, saidWhyNot, whyNot } from "../protectedSheet";
import { onPutBack } from "../commentWriters";
import { RowsComing } from "./RowsComing";
import { ScreenReader } from "../screenReader";
import { EditorMargin } from "../EditorMargin";
import { LiveWordCount } from "./LiveWordCount";
import { AskWindow } from "./AskWindow";
import { nowhere, watchHere, type Watched } from "./here";
import { changesChosen, copyInBox, cutInBox, inItsBox } from "./itsBox";
import { keepSlidesBeside } from "./besidePage";
import { restoreView } from "./viewKept";
import { firstOfTwo, pressed } from "./keys";
import { MenuBar } from "./MenuBar";
import { didSomething, idleHere } from "./foundRuns";
import { foundShows } from "./foundShows";
import { MenuSearch } from "./MenuSearch";
import { rtlShown, withDirections } from "./direction";
import { useMenusFold } from "./MenusFold";
import { FindBox, finding as findIn } from "./FindBox";
import { LinkBox } from "./LinkBox";
import { NoteBox } from "./NoteBox";
import { pictureTypes, usePictureWindows } from "./pictureWindows";
import { PicturePlaces } from "./PicturePlaces";
import { useSlideDrawing } from "./SlideDrawing";
import { SlideRail } from "./SlideRail";
import { FindReplace } from "./FindReplace";
import { copyCells, pressedCells, type CopiedCells } from "./carriedCells";
import { watchCopyKeys, wordless } from "./clipboardKeys";
import { copyDocument, cutPlace } from "./cutPlace";
import { copiedSoon, ontoClipboard } from "./ontoClipboard";
import { cellPasting, type CellPasting } from "./pasteCells";
import { regionShown } from "./wordsRead";
import { equationEnd, equationTools, useEquationBar } from "./equationBar";
import { keysTo, looksForCells, looksNowhere, objectChosenIn } from "./sheetObjects";
import { useContextMenu } from "./context/ContextMenu";
import { useFilterBox } from "./filterBox/useFilterBox";
import { useTabName } from "./tabName/useTabName";
import { useChipWindows } from "./useChipWindows";
import { usePressedLinks } from "./links/usePressedLinks";
import { useSteps } from "./useSteps";
import { useLineBoxes } from "./useLineBoxes";
import { ColumnMarks } from "./ColumnMarks";
import { ContentsEdge } from "./contents/ContentsEdge";
import { useEditorOutline } from "./useEditorOutline";
import "./menubar.css";
import { followEngineLocale } from "../sheetFileLocale";
import { sheetKeys, sheetMenus, sheetTools } from "./sheets";
import { slideMenus, slideToolsAt } from "./slides";
import { StageFoot } from "./StageFoot";
import { ToolBar } from "./ToolBar";
import type { Ask, Chosen, Do, Doing, Here, Line, Menu, OwnKeys, Page, Tool } from "./types";
import { whoseKey } from "./whoseKeys";
import { wordKeys, wordMenus, wordModes, wordPreviewTools, wordTools } from "./word";

/** The names of what an engine command needs that the screens have words for (param.*). */
const worded = new Set([
  "name", "text", "path", "index", "style", "page", "x", "y", "to", "value", "color", "kind", "percent", "field", "range", "size", "char", "width",
  "height", "type", "layout", "word", "from", "count", "rows", "cols", "target", "start", "end", "level", "url", "degrees", "heading", "id", "with",
  "points", "props", "preset", "code", "pos", "anchor", "focus", "before", "after", "toX", "toY", "locale", "moves", "what", "shift", "ids", "D1",
  "instr", "action", "x0", "y0", "x1", "y1", "record", "delivery", "dx", "dy", "factor", "replaceText", "styles", "date", "window", "input", "Type",
  "angle", "format", "D", "sheet", "location", "rule", "latex", "keys", "groupBy", "columns", "unfreezes", "element", "palette", "commands", "major",
  "minor", "objective", "by", "mode", "source", "set", "changing", "sources", "rect", "colors", "smoothing", "vertical", "family", "pt", "on",
  "option", "effect", "col", "row", "at", "shape", "slides", "data", "delta", "fill", "items", "lang", "password", "variables",
]);
const menus: Record<Kind, Menu[]> = { docx: wordMenus, xlsx: sheetMenus, pptx: slideMenus };
const wordMenusRtl = withDirections(wordMenus);
/** A kind's menus, a document's with the right-to-left controls where the homes' Settings show them. */
const menusOf = (kind: Kind): Menu[] => (kind === "docx" && rtlShown() ? wordMenusRtl : menus[kind]);
/** The bar's first: the menus' search (Alt+/). */
const searchTool: Tool = { icon: "search", label: "menu.searchMenus", keys: "Alt+/", do: (doing) => doing.search() };
/** The toolbar where the person is: a presentation's changes with what is picked. */
const wordBar: Tool[] = [searchTool, ...wordTools];
/** A document's while Review suggested edits shows it as if all were accepted or rejected: a short one. */
const wordPreviewBar: Tool[] = [searchTool, ...wordPreviewTools];
const sheetBar: Tool[] = [searchTool, ...sheetTools];
const toolsAt: Record<Kind, (here: Here) => Tool[]> = {
  docx: () => wordBar,
  xlsx: () => sheetBar,
  pptx: (here) => [searchTool, ...slideToolsAt(here)],
};
/** A document's mode at the bar's end: the mark of the one it is in, its list under it. */
const modeTool = (here: Here, page: Page): Tool => here.view.readMode || page.mode?.now() === "viewing" ? { icon: "viewing", label: "mode.viewingNow", lines: wordModes }
  : here.view.trackChanges ? { icon: "suggesting", label: "mode.suggestingNow", lines: wordModes } : { icon: "editing", label: "mode.editingNow", lines: wordModes };

/** The lines whose keys the page answers (Line.own), in the menus and the lists under them, and the toolbar's buttons that are. */
function ownLines(menus: Menu[], tools: Tool[]): OwnKeys[] {
  const owned: OwnKeys[] = [];
  const walk = (lines: Line[]) => {
    for (const line of lines) {
      if (line === "line") continue;
      if (line.own && line.keys && line.do) owned.push({ keys: line.keys, do: line.do, when: line.ownWhen, waits: line.waits, opens: line.opens });
      if (line.own && line.alsoKeys && line.do) owned.push({ keys: line.alsoKeys, do: line.do, when: line.ownWhen, opens: line.opens });
      if (Array.isArray(line.sub)) walk(line.sub);
    }
  };
  for (const menu of menus) walk(menu.lines);
  for (const tool of tools) if (tool !== "line" && "own" in tool && tool.own && tool.keys) owned.push({ keys: tool.keys, do: tool.do });
  return owned;
}

export function useMenus({ control, kind, page: filePage, stem, download, pdf, made, ran, hold, bytes, onPanel, waiting = false }: {
  /** The engine, once it has the file open to be changed. */
  control: EngineControl | null;
  /** The editor still comes, the file drawn to read meanwhile: the bar and the toolbar stand where they will, off. */
  waiting?: boolean;
  kind: Kind | null;
  page: Page;
  /** The file's whole name, which files kept from it are named after (download.ts). */
  stem: string;
  download: (bytes: Uint8Array, name: string) => unknown;
  /** The file as a PDF, of a workbook the sheet shown alone or all of them. */
  pdf: (what: PrintedPart) => Promise<Uint8Array>;
  /** Another file the engine makes of it, handed over under `path` (engine.ts). */
  made: (path: string, command: string, params?: object) => Promise<Uint8Array>;
  /** After a command: another font may be in use, or the file saved in another format. */
  ran: () => void;
  /** Keeps the editor from saving by itself while what is in the file is only being tried, what is unsaved before it taken first; given what takes it back, null once it is settled. */
  hold: (takeBack: (() => Promise<void>) | null) => Promise<void>;
  /** The file as last saved, or as it opened. */
  bytes: () => Uint8Array | null;
  /** One of the menus' own side sheets is being opened: what else stands beside the file makes room for it. */
  onPanel?: () => void;
}): { bar: ReactNode; tools: ReactNode; over: ReactNode; panel: ReactNode } {
  const [here, setHere] = useState(nowhere);
  const hereNow = useRef(here);
  hereNow.current = here;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [searching, setSearching] = useState(false);
  const [stepsHere, askSteps] = useSteps(control, here, searching);
  const [finding, setFinding] = useState(false);
  const [linking, setLinking] = useState<{ chosen: Promise<boolean | null>; now: string } | null>(null);
  const [noting, setNoting] = useState<{ x: number; y: number; may: Promise<boolean> } | null>(null);
  // Where the file was last pressed: the cell chosen, whose note box opens beside it (NoteBox.tsx).
  const pressedAt = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const press = (event: PointerEvent) => {
      if (event.target instanceof HTMLCanvasElement) pressedAt.current = { x: event.clientX, y: event.clientY };
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, []);
  const [replacing, setReplacing] = useState<string | null>(null);
  // A sheet's Print settings (PrintSettings.tsx), what is chosen in them in the file till they are closed: to print, or,
  // as File › Download › PDF opens them, to keep as a PDF.
  const [printing, setPrinting] = useState<"print" | "keep" | null>(null);
  const equationBar = useEquationBar();
  // A line's words, or the words a window's work failed with.
  const [told, setTold] = useState<MessageKey | { words: string; undo?: () => void; done?: true } | null>(null);
  const pictures = usePictureWindows(() => setTold("menu.notHere"));
  useEngineRefuses(control, setTold);
  const { drivePicture, cameraPicture, urlPicture, driveFile } = pictures;
  const { draw, sheet: drawingSheet } = useSlideDrawing(kind === "pptx" ? control : null);
  // Whether the sheet shown takes what a window is to be opened for, told where it doesn't before anything is written in it.
  const takes = useCallback(async (command: string) => Boolean(await control?.takes(command)) || (setTold("menu.protectedSheet"), false), [control]);
  const { emoji, split, boxes } = useLineBoxes({ kind, control, takes, tell: setTold, again: useCallback(() => again.current(), []) });
  const again = useRef<() => void>(() => undefined);
  const watching = useRef<Watched | null>(null);
  const filterBox = useRef<NonNullable<Doing["filterBox"]>>((_, orElse) => orElse().then(() => undefined));
  const sheetName = useRef<ReturnType<typeof useTabName>["open"]>(() => Promise.resolve());
  const looked = useCallback(() => again.current(), []);
  const failed = useCallback((error: unknown) => setTold({ words: saidWhyNot(error) }), []);
  // A document's outline sidebar beside the page (useEditorOutline.tsx), which View's line folds and unfolds.
  const editorOutline = useEditorOutline({ control, kind, here, again: useCallback(() => again.current(), []) });
  const page = useMemo(() => (editorOutline.outline ? { ...filePage, outline: editorOutline.outline } : filePage), [filePage, editorOutline.outline]);
  // What had the keys before a window of ours opened over the page.
  const before = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!control || !kind) return;
    pastesOf(control);
    const watched = watchHere(control, kind, setHere);
    again.current = watched.again;
    watching.current = watched;
    // What the person keeps of the View, put back in the file just opened.
    const restored = restoreView(kind, control).then(() => watched.again(), () => undefined);
    const letSlides = kind === "pptx" ? keepSlidesBeside(control, restored, watched.again) : () => undefined;
    return () => (letSlides(), watched.stop());
  }, [control, kind]);
  const chipWindows = useChipWindows({ control, reads: ["viewing", "commenting"].includes(page.mode?.now() ?? ""), kind, here, bytes, made, onPanel, again: useCallback(() => again.current(), []),
    ask: useCallback((wanted: Ask) => ((before.current = document.activeElement as HTMLElement | null), setAsk(wanted)), []) });
  // Read only while previewed so: the page's keys change nothing in it, but finding in it and printing it.
  const asIf = chipWindows.asIf;
  const asIfNow = useRef(asIf);
  asIfNow.current = asIf;
  useEffect(() => {
    if (!told) return;
    const timer = window.setTimeout(() => setTold(null), toastFor);
    return () => window.clearTimeout(timer);
  }, [told]);
  // A workbook's own ways to paste (pasteCells.ts), told of what is copied.
  const cells = useRef<CellPasting | null>(null);
  // What a line does it does by an engine of its own (pageEngine.ts): all of it is one undo, however many commands it takes.
  const lineDoing = useMemo(() => {
    if (!control || !kind) return null;
    return (engine: Control): Doing => {
      // A box of a presentation's engine that the keys are in, its notes': the Edit menu's lines are its then, not the slide's.
      const boxed = async () => kind === "pptx" && Boolean(control.inBox && (await watching.current?.now())?.boxed);
      const run = async (command: string, params: object = {}) => {
        // A file's path ("*.pdf", named for the file); a paragraph's path, a list of numbers, goes as it is.
        const given = (params as { path?: unknown }).path;
        const path = typeof given === "string" ? given : undefined;
        if ((command === "edit.selectAll" || (command === "edit.delete" && !("ids" in params))) && (await boxed())) {
          return inItsBox(control, (box) => (command === "edit.selectAll" ? box.all() : box.words() && box.remove()));
        }
        // What stays chosen on the slide is none of theirs meanwhile: its looks and its place stay (itsBox.ts).
        if (changesChosen.test(command) && !("ids" in params) && (await boxed())) return undefined;
        // Nor is a look for the cells the one's behind a picture chosen over them (sheetObjects.ts).
        if (kind === "xlsx" && isLook(command) && !(await looksForCells(control, watching.current?.taken()))) return setTold("menu.notHere"), undefined;
        // With nothing chosen on a slide, its engine would take away the slide itself.
        if (kind === "pptx" && command === "edit.delete" && !("ids" in params) && (await watching.current?.now())?.nothing !== false) return undefined;
        try {
          if (command === "edit.undo" || command === "edit.redo") {
            const stepped = await control.step(command === "edit.undo" ? "undo" : "redo");
            if (kind === "xlsx") await followEngineLocale();
            return stepped;
          }
          return await engine.execute(command, path?.startsWith("*") ? { ...params, path: `${stem}${path.slice(1)}` } : params);
        } catch (error) {
          setTold(whyNot(error));
          return undefined;
        } finally {
          again.current();
          if (path || /font/iu.test(command)) ran();
        }
      };
      return {
        run,
        still: control.still,
        page,
        here: () => hereNow.current,
        tell: (words, undo) => setTold({ words, undo, done: true }),
        // Each of these is there with the press or the keys that open it, and has the keys: what is typed right after them is
        // in it, and never in the document. It is seen once the engine has said what it waits to know, or goes again.
        ask: (wanted) => {
          before.current = document.activeElement as HTMLElement | null;
          const { runs, before: reads } = wanted;
          setAsk(runs ? { ...wanted, before: Promise.all([takes(runs), reads]).then(([may, read]) => (may ? read : null)) } : wanted);
        },
        note: () => {
          before.current = document.activeElement as HTMLElement | null;
          const canvas = document.querySelector(".office-stage canvas")?.getBoundingClientRect();
          const pressed = pressedAt.current;
          // Beside the cell pressed (its right edge is a little past the press), else at the sheet's top left.
          setNoting({ ...(pressed ? { x: pressed.x + 36, y: pressed.y - 10 } : { x: (canvas?.left ?? 0) + 160, y: (canvas?.top ?? 0) + 160 }), may: takes("review.newNote") });
        },
        emoji: () => emoji(run),
        split,
        filterBox: (heading, orElse) => filterBox.current(heading, orElse),
        sheetName: (press) => sheetName.current(press),
        link: (now = "") => {
          if (kind === "pptx" && watching.current?.chosen()?.boxed) return;
          before.current = document.activeElement as HTMLElement | null;
          const chosen = async () => {
            if ((await boxed()) || !(await takes("insert.link"))) return null;
            // What is chosen stays the link's words; with nothing chosen the link brings its own.
            const at = kind === "docx" ? ((await control.execute("document.selection").catch(() => null)) as { anchor?: unknown; focus?: unknown } | null) : null;
            return at !== null && JSON.stringify(at.anchor) !== JSON.stringify(at.focus);
          };
          setLinking({ chosen: chosen(), now });
        },
        findReplace: (text = "") => {
          before.current = document.activeElement as HTMLElement | null;
          setFinding(false);
          setReplacing(text);
        },
        made: (path, command, params) => made(path, command, params).catch(() => (setTold("menu.notHere"), null)),
        give: (bytes, ending) => download(bytes, downloadedAs(stem, ending)),
        stem,
        bytes,
        keep: async (command, params, ending) => {
          const made = await madeToDownload(run, stem, command, params, ending);
          if (made) download(made[1], made[0]);
        },
        asPdf: (way) => {
          if (kind === "xlsx") {
            before.current = document.activeElement as HTMLElement | null;
            return setPrinting(way);
          }
          endWriting().then(() => pdf(way === "print" ? "active" : "all"))
            .then((made) => (way === "print" ? printPdf(made) : download(made, downloadedAs(stem, "pdf"))), () => setTold("menu.notHere"));
        },
        drivePicture,
        driveFile,
        cameraPicture,
        urlPicture,
        keysTo: kind === "xlsx" ? () => keysTo(control, watching.current?.taken()) : undefined,
        takes,
        draw: (drawn) => draw(drawn, run),
        chips: chipWindows.chips ? { ...chipWindows.chips, engine: engine.execute } : undefined,
        picture: async (then) => {
          if (!(await takes("insert.picture"))) return;
          const input = document.createElement("input");
          input.type = "file";
          input.accept = pictureTypes.join(",");
          input.onchange = async () => {
            const file = input.files?.[0];
            if (file) void then({ name: file.name, mime: file.type, base64: await pictureBase64(file) });
          };
          input.click();
        },
        // What is chosen goes to the clipboard first, and a cut takes it out of the file only once it is there; where
        // the browser won't take it the person is told to use the keys, and nothing is taken out. Nor is anything else
        // than what was copied, chosen since (cutPlace.ts); a sheet's cut has its cells by name.
        copied: async (cut) => {
          const place = kind !== "xlsx" ? cutPlace(control, kind) : null;
          const inSheet = kind === "xlsx" ? pressedCells(engine, watching.current?.taken()) : null;
          // A chart, a picture or a shape chosen in a sheet is what is copied, not the cell behind it (sheetObjects.ts).
          const thing = inSheet ? objectChosenIn(control, watching.current?.taken()) : Promise.resolve(null);
          // What a cell holds beyond the words that show, and the cells themselves, go to other workbooks opened here, and not to the clipboard: nowhere of a file kept in its page.
          const user = page.takes ? (loadSession()?.user.id ?? "") : null;
          const keep = (made: CopiedCells) => made.text && (cells.current?.copied(made), keepCopiedCells(user === null ? undefined : made.record, user ?? ""));
          // What is chosen now, not as it was before the last key or press: slides, where they are, whatever is pressed on the slide after.
          const chosen = kind === "pptx" ? (watching.current?.now() ?? Promise.resolve(null)) : Promise.resolve(null);
          const slides = (now: Chosen | null) => (now?.picked === false ? { scope: "slides" } : {});
          // What a protected sheet wouldn't let go of isn't cut, and what was copied before stays on the clipboard.
          const copying = (inSheet ? Promise.all([inSheet, thing]).then(async ([of, one]) => {
            if (cut && !(await (one ? control.takes("object.move") : control.takes("edit.cut", of.told)))) throw new ProtectedSheet();
            return one ? cells.current?.object(one, cut) : copyCells(control.under, of, { html: true, record: true }, user, keep);
          })
            : place && kind === "docx" ? copyDocument(engine, place, watching.current?.taken())
              : chosen.then((now) => {
                if (now?.boxed && control.inBox) return copyInBox(control);
                if (now?.nothing !== false) return {};
                void place?.copying(now.picked === false);
                return engine.execute("edit.copy", slides(now)) as Promise<CopiedCells | null>;
              }))
            .then((made) => made ?? {}).catch((error: unknown): CopiedCells => (setTold(whyNot(error)), {})).finally(() => again.current());
          const object = async () => (await place?.object()) ?? false;
          const takeOut = async () => ((await chosen)?.boxed && control.inBox ? cutInBox(control)
            : !(await thing) && (!place || (await place.still())) ? run("edit.cut", inSheet ? (await inSheet).told : slides(await chosen)) : undefined);
          const putting = ontoClipboard(copying, object, cut ? takeOut : undefined).finally(() => place?.stop());
          // What is pressed on at once finds what was chosen copied, or cut, and doesn't take it from under that.
          void keysWait<unknown>(cut ? putting : copying);
          const done = await putting;
          if (done === "refused") setTold(cut ? "menu.cutByKeys" : "menu.copyByKeys");
        },
        search: () => {
          before.current = document.activeElement as HTMLElement | null;
          setSearching(true);
        },
        // What is typed on at once goes in after it.
        paste: (plain) => keysWait((async () => {
          const soon = copiedSoon();
          const held = (soon && (await soon)) ?? (await readPaste());
          if (!held) return setTold("menu.pasteByKeys");
          const alone = held.getData("text/plain");
          if (await boxed()) return inItsBox(control, (box) => alone && alone !== wordless && box.paste(alone));
          // A picture goes in as the keys' paste puts one in, which tells one from the words it may come with (the Office Editor's pasting.js).
          if (!plain && held.files.length) {
            return tellPaste(document.querySelector(".office-stage canvas"), clipboardEvent("paste", held));
          }
          const html = held.getData("text/html") || undefined;
          const words = held.getData("text/plain") || undefined;
          if (cells.current) return void (await cells.current.paste(held));
          // Nothing the computer's clipboard can hold: what the engine itself copied, a shape or a slide.
          const text = words === wordless ? undefined : words;
          if (plain) await run("edit.pasteText", text ? { text } : {});
          else await run("edit.paste", { ...(text ? { text } : {}), ...(html ? { html } : {}) });
        })()),
        pasteSpecial: kind === "xlsx" ? (special) => cells.current && keysWait(cells.current.special(special)) : undefined,
      };
    };
  }, [control, kind, page, stem, bytes, download, pdf, made, ran, drivePicture, driveFile, cameraPicture, urlPicture, draw, chipWindows.chips, takes, emoji, split]);
  const doing = useMemo(() => (control && lineDoing ? lineDoing(control) : null), [control, lineDoing]);
  const act = useCallback((what: Do): unknown => {
    const done = control && lineDoing && what(lineDoing(asOne(control)));
    // A workbook's, of several steps each asked of the engine in turn, is waited for by its keeping, and asked about by a tab that closes.
    return kind === "xlsx" ? atWork(done) : done;
  }, [control, lineDoing, kind]);
  useEngineWindows(kind === "xlsx" ? control : null, act, setTold);
  const filtering = useFilterBox({ control, kind, here: () => hereNow.current, chosen: () => watching.current?.chosen() ?? null, page, act, failed });
  filterBox.current = filtering.open;
  const naming = useTabName(kind === "xlsx" ? control : null, act, setTold);
  sheetName.current = naming.open;
  useEffect(() => {
    if (!control || !doing || kind !== "xlsx") return;
    const pasting = cellPasting({ control, run: doing.run, region: () => regionShown(control), tell: setTold });
    cells.current = pasting;
    const stop = pasting.watch(() => hereNow.current, () => watching.current?.chosen() ?? null);
    return () => (stop(), (cells.current = null), undefined);
  }, [control, doing, kind]);
  useEffect(() => control?.typed(() => again.current()), [control]);
  useEffect(() => onPutBack(setTold), []);
  useEffect(() => (control && kind === "docx" ? rowsByTab(control, (step) => asOne(control, step), () => hereNow.current.inTable) : undefined), [control, kind]);
  useEffect(() => doing && kind ? watchCopyKeys(kind, kind === "pptx" && Boolean(control?.inBox), () => watching.current?.chosen() ?? null, (cut) => doing.copied(cut)) : undefined, [control, doing, kind]);
  // The page's own keys, over the engine's: its own ⌘P opens a page of its whole menu, and on a Mac ⌥/ types ÷.
  useEffect(() => {
    if (!doing || !kind || !control) return;
    const owned: OwnKeys[] = [...ownLines(menusOf(kind), toolsAt[kind](nowhere)), ...(kind === "xlsx" ? sheetKeys : kind === "docx" ? wordKeys : [])];
    const press = (event: KeyboardEvent) => {
      const whose = whoseKey(event);
      if (whose === "away" || givenBack(event)) return;
      if (asIfNow.current && !pressed("Mod+F", event) && !pressed("Mod+P", event)) return;
      // Undo and redo as the page has them, over the file itself, once something the page did as one is there to undo — by Ctrl
      // on a Mac too, as the engines know them —; and a presentation's ⌘⇧Z, which its engine doesn't. In a box of its the box's, but for its notes, where what is typed next comes after it.
      const way = ["Mod+Z", "Ctrl+Z"].some((keys) => pressed(keys, event)) ? "undo" : ["Mod+Y", "Mod+Shift+Z", "Ctrl+Y", "Ctrl+Shift+Z"].some((keys) => pressed(keys, event)) ? "redo" : null;
      const pages = control.holds() || (kind === "pptx" && pressed("Mod+Shift+Z", event));
      // Over a slideshow what the page would do isn't done, nor what the browser would by the same keys.
      if (whose === "show") {
        if (!way && !["Mod+K", "Mod+F"].some((keys) => pressed(keys, event)) && !owned.some((one) => pressed(one.keys, event) || firstOfTwo(one.keys, event))) return;
        event.preventDefault();
        return event.stopImmediatePropagation();
      }
      if (way && pages && (!hereNow.current.boxed || control.inNotes?.()) && event.target instanceof Element && event.target.closest(".office-stage")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return void afterLetter(() => doing.run(`edit.${way}`), kind === "pptx");
      }
      // One the spreadsheet's engine takes itself may give the workbook another locale, or take it back.
      if (way && kind === "xlsx") void drawn().then(followEngineLocale).then(() => again.current());
      // ⌘K opens the page's link box (LinkBox.tsx), not the engine's own window.
      if (pressed("Mod+K", event) && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return void doing.link();
      }
      // ⌘F opens the page's find box (FindBox.tsx), not the engine's own pane.
      if (pressed("Mod+F", event) && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        return setFinding(true);
      }
      const line = owned.find((line) => pressed(line.keys, event) && (!line.when || line.when(hereNow.current, watching.current?.chosen() ?? null)));
      if (!line) return void (owned.some((one) => firstOfTwo(one.keys, event)) && (event.preventDefault(), event.stopImmediatePropagation()));
      event.preventDefault();
      event.stopImmediatePropagation();
      // A letter being put together is the document's first, as the window opened takes the keys; and what was typed right
      // before, where what is typed after waits for it: an engine does what it is asked before it takes any of that.
      // One that opens a window is done at once: what is typed next is the window's.
      const ended = line.waits ? drawn().then(endLetter) : endLetter();
      const done = line.opens ? act(line.do) : ended.then(() => act(line.do));
      if (line.waits) void keysWait(Promise.resolve(done));
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [doing, kind, control, act]);
  // Before the menu of the right button, which keeps the press and the keys it opens with from all that hear them later: a link's box goes with those too.
  usePressedLinks({ control, kind, act });
  const context = useContextMenu({ control, kind, here, page, onDo: act, again: useCallback(() => again.current(), []) });
  const { picked, boxed } = here;
  // A presentation's toolbar is another while its theme builder is open, with the theme itself or a layout chosen (slides.ts).
  const master = here.view.master === true;
  const theme = master && (here.view.built as { layout?: unknown } | undefined)?.layout === null;
  const shownTools = useMemo(
    () => (kind ? toolsAt[kind]({ ...nowhere, picked, boxed, view: master ? { master, built: { layout: theme ? null : "" } } : {} }) : null), [kind, picked, boxed, master, theme]);
  // A command found by its name that has no line of the menus: run as it is where it needs nothing, else what it needs
  // is asked for first, by its own names of it. It is never tried without: an engine may take it so and do it with
  // values of its own, changing the file with what the person never chose. Where nothing came of it, that is said.
  const runFound = useCallback((command: string, needs: string[], name: string) => {
    if (!control || !kind) return;
    if (kind === "pptx" && hereNow.current.boxed && changesChosen.test(command)) return setTold("search.nothing");
    if (kind === "xlsx" && isLook(command) && looksNowhere(hereNow.current)) return setTold("menu.notHere");
    // A number, true or false as such; a list or a set of settings written as JSON as what it says.
    const json = (value: string): unknown => {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    };
    const asIs = (value: string): unknown =>
      /^-?\d+(\.\d+)?$/u.test(value) ? Number(value) : value === "true" ? true : value === "false" ? false : /^[[{]/u.test(value) ? json(value) : value;
    const shows = foundShows[command];
    if (shows && doing) return act(shows);
    if (!needs.length) return void didSomething(control, kind, command).then((did) => (did ? again.current() : setTold("search.nothing")), (error) => setTold(whyNot(error)));
    before.current = document.activeElement as HTMLElement | null;
    doing?.ask({
      runs: command,
      title: "menu.searchMenus",
      told: [["search.command", name]],
      // Each in the screen's words where it has them, else as the engine calls it.
      fields: needs.map((name) => (worded.has(name) ? { name, label: `param.${name}` as MessageKey } : { name, label: "search.value", text: name })),
      then: (values) => control.execute(command, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, asIs(value)])))
        .then(() => again.current(), (error) => setTold(whyNot(error))),
    });
  }, [control, kind, doing, act]);
  // The box searches again only as what is sought changes, not as the page draws anew.
  const fold = useMenusFold(kind, Boolean(doing));
  const findInFile = useCallback((text: string) => (control && kind ? findIn(kind, control, text) : Promise.resolve({ count: 0, first: -1, go: async () => undefined })), [control, kind]);
  if (!kind || (!doing && !waiting)) return { bar: null, tools: null, over: null, panel: null };
  const closed = (goes: () => void) => goneWithKeysBack(goes, () => keysBackTo(before.current));
  const bar = <MenuBar menus={menusOf(kind)} here={stepsHere} page={page} onDo={act} onOpen={askSteps} />;
  const toolBar = asIf ? <ToolBar tools={wordPreviewBar} after={fold} here={here} page={page} onDo={act} />
    : <ToolBar tools={shownTools ?? []} end={kind === "docx" ? modeTool(here, page) : undefined} after={fold} here={here} page={page} onDo={act} />;
  // While the editor comes: where they will be, off, so the frame stands round a file from the first.
  const rail = kind === "pptx" && <SlideRail onDo={act} />;
  if (!doing) return { bar: <div className="bars-off" inert>{bar}</div>, tools: <div className="bars-off" inert>{toolBar}{rail}</div>, over: null, panel: null };
  return {
    bar,
    tools: (
      <>
        {toolBar}
        {rail}
        {kind === "docx" && equationBar && <ToolBar tools={equationTools} end={equationEnd} here={here} page={page} onDo={act} />}
        <StageFoot kind={kind} here={here} page={page} onDo={act} />
      </>
    ),
    over: (
      <>
        {context}
        {filtering.node}
        {naming.node}
        {editorOutline.node}
        {control && <ScreenReader control={control} kind={kind} />}
        {control && kind === "pptx" && <PicturePlaces control={control} here={here} page={page} onDo={act} again={looked} />}
        {control && kind === "docx" && <ColumnMarks control={control} here={here} bytes={bytes} />}
        {control && kind === "docx" && <ContentsEdge control={control} here={here} page={page} onDo={act} />}
        {control && kind === "docx" && <EditorMargin control={control} here={here} bytes={bytes} off={Boolean(asIf)} ran={looked} onFailed={failed} />}
        {control && kind === "docx" && <LiveWordCount control={control} here={here} page={page} onDo={act} />}
        {searching && (
          <MenuSearch kind={kind} menus={menusOf(kind)} here={stepsHere} page={page} korean={/^ko\b/iu.test(document.documentElement.lang)} onDo={act} onRun={runFound}
            idle={control ? () => idleHere(control, kind) : undefined}
            onClose={() => closed(() => setSearching(false))} />
        )}
        {noting && control && (
          <NoteBox control={control} at={noting} may={noting.may} onNotHere={() => setTold("menu.notHere")} onClose={() => closed(() => setNoting(null))} />
        )}
        {linking && control && kind && (
          <LinkBox kind={kind} control={control} chosen={linking.chosen} now={linking.now} onClose={() => closed(() => setLinking(null))} />
        )}
        {finding && control && (
          <FindBox kind={kind} find={findInFile} onClose={() => closed(() => setFinding(false))}
            onMore={(text) => doing.findReplace(text)} />
        )}
        {boxes}
        {pictures.windows}
        {control && kind === "xlsx" && <RowsComing act={act} onFailed={failed} />}
        {drawingSheet}
        {chipWindows.over}
        {printing && control && (
          <PrintSettings control={control} pdf={pdf} hold={hold} keeping={printing === "keep"} onPrint={printing === "keep" ? (made) => download(made, downloadedAs(stem, "pdf")) : printPdf}
            onClose={() => closed(() => (setPrinting(null), again.current()))} />
        )}
        {replacing !== null && control && (
          <FindReplace kind={kind} control={control} initial={replacing}
            onClose={() => closed(() => setReplacing(null))} />
        )}
        {ask && <AskWindow key={ask.title} ask={ask} onClose={() => closed(() => setAsk(null))}
          onFailed={failed} />}
        {told && (
          <div className={`toast${typeof told === "object" && told.done ? " mode-toast" : ""}`} role="status">
            {typeof told === "string" ? t(told) : told.words}
            {typeof told === "object" && told.undo && <button type="button" onClick={() => (setTold(null), told.undo?.())}>{t("menu.undo")}</button>}
          </div>
        )}
      </>
    ),
    panel: chipWindows.panel,
  };
}
