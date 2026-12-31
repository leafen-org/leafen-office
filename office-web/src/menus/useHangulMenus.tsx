// The Hangul editor's menu bar and toolbar at work over rhwp-studio, in place
// of the studio's own (its menu bar, toolboxes and status line hidden — its
// commands and keys stay): a line runs the studio's command through its
// automation surface, and what the studio's toolbox does without a command,
// the clipboard, a picture picked and the rulers go to the office's script in
// its frame (studio-menus.js), which also says where the person is, for what
// the bar and the toolbar show.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { copyParts, readPaste } from "@leafen/shared-web/copyParts";
import type { KeptCopy } from "@leafen/shared-web/keptClipboard.js";
import { reloadKeys } from "../aboutToLeave";
import { pictureBase64 } from "../base64";
import { download, downloadedAs } from "../download";
import { goesOpen } from "../goesOut";
import { writtenAs, type Studio } from "../hangul";
import { t, type MessageKey } from "../i18n";
import { goneWithKeysBack, keysBackTo, keysToDocument } from "../keysBack";
import { Reading, type Watch } from "../screenReader";
import { inHangul, nothingRead, type Read } from "../screenReaderReads";
import { keptInFrame, tellCopies } from "../keptIn";
import { followOut } from "../mayDraw";
import { toastFor } from "../motion";
import { saidWhyNot } from "../protectedSheet";
import { AskWindow } from "./AskWindow";
import { hangulMenus } from "./hangul";
import { countHangul } from "./hangulCount";
import { hangulFound } from "./hangulSearch";
import { viewOf } from "./hangulLines";
import { hangulTools } from "./hangulTools";
import { pressed } from "./keys";
import { MenuBar } from "./MenuBar";
import { MenuSearch } from "./MenuSearch";
import { usePictureWindows } from "./pictureWindows";
import { useLineBoxes } from "./useLineBoxes";
import { ToolBar } from "./ToolBar";
import type { Ask, Do, Doing, Here, Line, Menu, Page, Tool } from "./types";
import "./menubar.css";

/** Where the person is, as the studio's frame tells it (studio-menus.js). */
type Said = {
  char: {
    fontFamily?: string; fontSize?: number; bold?: boolean; italic?: boolean; underline?: boolean; strikethrough?: boolean; superscript?: boolean; subscript?: boolean;
    textColor?: string; shadeColor?: string;
  };
  para: { alignment?: string; headType?: string };
  style: number;
  styles: { id: number; name: string; englishName: string }[];
  enabled: Record<string, boolean>;
  on: Record<string, boolean>;
  ruler: boolean;
  zoom: number;
  inTable: boolean;
  hasSelection: boolean;
  /** Cells of a table chosen whole, which are copied and cut as what is chosen is, though no letters are chosen. */
  cells?: boolean;
  /** Words of a header, a footer or a note chosen, which hasSelection doesn't tell of. */
  aside?: boolean;
  picture: boolean;
  boxed: boolean;
  apart: boolean;
};
const nowhere: Here = { picked: false, view: {} };
/** The studio's highlight where there is none: white. */
const noHighlight = "#ffffff"; // check-colors: data — the studio's own word for no highlight
const colourOf = (value?: string) => (value && /^#[0-9a-f]{6}$/iu.test(value) ? value.slice(1).toUpperCase() : null);

function hereOf(said: Said): Here {
  const { char, para, style, styles, inTable, hasSelection, cells, aside, picture } = said;
  return {
    picked: false, nothing: !hasSelection && !cells && !aside, table: inTable, picture, object: picture,
    bold: char.bold, italic: char.italic, underline: char.underline, strike: char.strikethrough, superscript: char.superscript, subscript: char.subscript,
    font: char.fontFamily, size: char.fontSize ? char.fontSize / 100 : null, style: styles.find(({ id }) => id === style)?.name, align: para.alignment ?? null,
    bullets: para.headType === "Bullet", numbering: para.headType === "Number",
    colours: { text: colourOf(char.textColor), fill: char.shadeColor?.toLowerCase() === noHighlight ? null : colourOf(char.shadeColor) },
    view: { ...said, styleId: style },
  };
}

/**
 * Keys the studio answers itself, pressed in it, though a line of the page's has them: its Print, as before; the
 * browser's own paste without formatting; and its Block Sum in a table, where it has no Save As.
 */
const studioOwn = new Set(["Mod+P", "Mod+Shift+V", "Mod+Shift+S"]);

/** The keys of the lines the page answers itself, in the menus and the lists under them. */
function ownLines(menus: Menu[]): { keys: string; do: Do }[] {
  const owned: { keys: string; do: Do }[] = [];
  const walk = (lines: Line[]) => {
    for (const line of lines) {
      if (line === "line") continue;
      if (line.own && line.keys && line.do) owned.push({ keys: line.keys, do: line.do });
      if (Array.isArray(line.sub)) walk(line.sub);
    }
  };
  for (const menu of menus) walk(menu.lines);
  return owned;
}

const searchTool: Tool = { icon: "search", label: "menu.searchMenus", keys: "Alt+/", do: (doing) => doing.search() };
const pictureTypes = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"];

export function useHangulMenus({ studio, page, korean, hwpx, stem, password, waiting = false }: {
  /** The studio, once it has the file open to be changed. */
  studio: Studio | null;
  /** The studio still comes, the file drawn to read meanwhile: the bar and the toolbar stand where they will, off. */
  waiting?: boolean;
  page: Page;
  /** The file's whole name, which files kept from it are named after (download.ts). */
  stem: string;
  korean: boolean;
  /** Whether the file is HWPX, which its own download is, the other format the studio's. */
  hwpx: boolean;
  /** What a password keeps shut was opened by. In the other Hangul format it is shut by it again; before one no password shuts, the person is told. */
  password?: string;
}): { bar: ReactNode; tools: ReactNode; over: ReactNode } {
  const [here, setHere] = useState(nowhere);
  const hereNow = useRef(here);
  hereNow.current = here;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [searching, setSearching] = useState(false);
  // A line's words, or the words a window's work failed with; those of a link the browser opened no tab for have it to press (`to`).
  const [told, setTold] = useState<MessageKey | { words: string; to?: string } | null>(null);
  const pictures = usePictureWindows(() => setTold("menu.notHere"), pictureTypes);
  const { drivePicture, cameraPicture, urlPicture } = pictures;
  const before = useRef<HTMLElement | null>(null);
  const { emoji, boxes } = useLineBoxes({ kind: "hwp", control: null });
  const menus = useMemo(() => hangulMenus({ korean, hwpx }), [korean, hwpx]);
  const tools = useMemo(() => [searchTool, ...hangulTools(korean)], [korean]);
  const owned = useMemo(() => ownLines(menus), [menus]);
  const doingNow = useRef<Doing | null>(null);
  // Copies asked of the studio, waiting for what it copied.
  const copies = useRef(new Map<number, (copied: { text: string; html: string }) => void>());
  const frame = studio?.element.contentWindow ?? null;
  const tell = useCallback((data: object, transfer: Transferable[] = []) => frame?.postMessage(data, "*", transfer), [frame]);
  useEffect(() => {
    if (!studio || !frame) return;
    const heard = (event: MessageEvent) => {
      if (event.source !== frame) return;
      const data = (event.data ?? {}) as { leafenStudio?: string; here?: Said | null; id?: number; text?: string; html?: string; keys?: string; to?: string };
      if (data.leafenStudio === "here" && data.here) setHere(hereOf(data.here));
      // A link pressed in the document, which its frame can't open (the package's studio-links.js).
      else if (data.leafenStudio === "link") {
        const to = String(data.to ?? ""), kept = followOut(to);
        setTold(kept && (kept === "blocked" ? { words: t("link.blocked"), to } : "link.nowhere"));
      }
      // A key or a paste that would change a protected cell, which the frame keeps as it is (its studio-protected.js): said once, and while more come.
      else if (data.leafenStudio === "protected") setTold({ words: t("menu.protectedCell") });
      else if (data.leafenStudio === "copied") copies.current.get(data.id ?? -1)?.({ text: data.text ?? "", html: data.html ?? "" });
      else if (data.leafenStudio === "key") {
        const line = owned.find((one) => one.keys === data.keys);
        if (line && doingNow.current) void line.do(doingNow.current);
      }
    };
    window.addEventListener("message", heard);
    // The office's bar and toolbar stand in for the studio's own, and its status line has no place here.
    void studio.chrome.set({ menu: false, toolbar: false, statusbar: false }).catch(() => undefined);
    tell({ leafenStudio: "menus", keys: [...owned.map(({ keys }) => keys).filter((keys) => !studioOwn.has(keys)), ...reloadKeys] });
    return () => window.removeEventListener("message", heard);
  }, [studio, frame, owned, tell]);
  // What is copied of a file kept in its page is kept by the frame and the page alike, whichever has it copied or pasted.
  useEffect(() => {
    if (!frame || page.takes) return;
    tell({ leafenStudio: "held", on: true });
    const deaf = tellCopies((kept) => tell({ leafenStudio: "kept", kept }));
    const heard = ({ source, data }: MessageEvent<{ leafenStudio?: string; kept?: KeptCopy } | null>) => {
      if (source === frame && data?.leafenStudio === "kept" && data.kept) keptInFrame(data.kept);
    };
    window.addEventListener("message", heard);
    return () => {
      window.removeEventListener("message", heard);
      deaf();
      tell({ leafenStudio: "held", on: false });
    };
  }, [frame, tell, page.takes]);
  // Where the person is, for a screen reader: the frame says it while that is turned on, and the keys stay in the frame.
  const reads = useCallback<Watch>((read) => {
    let last = nothingRead;
    const heard = ({ source, data }: MessageEvent<{ leafenStudio?: string; read?: Read } | null>) => {
      if (source === frame && data?.leafenStudio === "read" && data.read) read((last = inHangul(data.read, last)));
    };
    window.addEventListener("message", heard);
    tell({ leafenStudio: "reads", on: true });
    return () => {
      window.removeEventListener("message", heard);
      tell({ leafenStudio: "reads", on: false });
    };
  }, [frame, tell]);
  useEffect(() => {
    if (!told) return;
    const timer = window.setTimeout(() => setTold(null), toastFor);
    return () => window.clearTimeout(timer);
  }, [told]);
  const doing = useMemo((): Doing | null => {
    if (!studio) return null;
    let copying = 0;
    const run = async (command: string, given: object = {}) => {
      const params = given as Record<string, unknown>;
      try {
        // What the frame does itself: the rulers, text put in as it is pasted, a picture picked for the studio's Insert › Picture.
        if (command === "ext:leafen-ruler") return tell({ leafenStudio: "ruler", shown: params.shown });
        if (command === "ext:leafen-paste") return tell({ leafenStudio: "paste", text: params.text });
        if (command === "ext:leafen-count") return await countHangul(await studio.exportHwpx(), await studio.pageCount());
        const picked = params.picked as { name: string; mime: string; base64: string } | undefined;
        if (picked) {
          const bytes = Uint8Array.from(atob(picked.base64), (letter) => letter.charCodeAt(0)).buffer;
          return tell({ leafenStudio: "picture", name: picked.name, mime: picked.mime, bytes }, [bytes]);
        }
        const done = await studio.commands.execute(command, params, { allowDialog: true });
        if (!done.ok) setTold("menu.notHere");
        return done;
      } catch {
        setTold("menu.notHere");
        return undefined;
      } finally {
        keysToDocument();
      }
    };
    /** Has the browser's print window keep it as a PDF, once told that it goes open; a file that is downloaded is told of as it goes (download.ts). */
    const asPages = async (command: string) => ((await goesOpen()) ? run(command) : undefined);
    const made: Doing = {
      run: (command, given) => (command === "file:print-to-pdf" ? asPages(command) : run(command, given)),
      page,
      here: () => hereNow.current,
      ask: (wanted) => {
        before.current = document.activeElement as HTMLElement | null;
        setAsk(wanted);
      },
      findReplace: () => void run("edit:find-replace"),
      link: () => void run("insert:hyperlink"),
      note: () => undefined,
      emoji: () => emoji(run),
      // The file in the other Hangul format, as the studio writes it, downloaded at once.
      keep: (format, _params, ending) => {
        void writtenAs(studio, format === "hwp" ? "hwp" : "hwpx", password).then((bytes) => download(bytes, downloadedAs(stem, ending)), () => setTold("menu.notHere"));
      },
      // Download › PDF goes to the browser's print window at once, as Print does, where the page is kept as a PDF with
      // its words; the studio's own Save as PDF, which explains that first, the menus' search finds.
      asPdf: (way) => void (way === "keep" ? asPages("file:print") : run("file:print")),
      picture: (then) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = pictureTypes.join(",");
        input.onchange = async () => {
          const file = input.files?.[0];
          if (file) void then({ name: file.name, mime: file.type, base64: await pictureBase64(file) });
        };
        input.click();
      },
      drivePicture,
      cameraPicture,
      urlPicture,
      // The clipboard is read here, as the press opens it to the page, and the studio pastes it as its keys do.
      paste: async (plain) => {
        const held = await readPaste();
        if (!held) return void setTold("menu.pasteByKeys");
        const text = held.getData("text/plain");
        // The studio puts in a picture before any words: one that comes with words is of them, and is left out.
        const files = plain || text ? [] : [...held.files];
        tell({ leafenStudio: "paste", text, files, ...(plain || files.length ? {} : { html: held.getData("text/html") }) });
        keysToDocument();
      },
      // What the studio copies goes on the clipboard, begun with the press as a browser asks; a cut takes it out only once it is there.
      copied: async (cut) => {
        const id = (copying += 1);
        // A frame that doesn't answer (its script not there) copies nothing.
        const copied = new Promise<{ text: string; html: string }>((answer) => {
          copies.current.set(id, answer);
          window.setTimeout(() => answer({ text: "", html: "" }), 3_000);
        });
        tell({ leafenStudio: "copy", id });
        const words = copied.then(({ text }) => text || Promise.reject(new Error("nothing")));
        const put = await copyParts({ "text/plain": words, "text/html": copied.then(({ html }) => html) });
        copies.current.delete(id);
        if (!put) return void setTold((await words.catch(() => "")) ? (cut ? "menu.cutByKeys" : "menu.copyByKeys") : null);
        if (cut) tell({ leafenStudio: "cut", id: 0 });
        keysToDocument();
      },
      search: () => {
        before.current = document.activeElement as HTMLElement | null;
        setSearching(true);
      },
    };
    return made;
  }, [studio, page, tell, stem, password, drivePicture, cameraPicture, urlPicture, emoji]);
  doingNow.current = doing;
  // The page's own keys over the studio's, where the page has them (the frame sends those pressed in it): Alt+/ is the menus' search.
  useEffect(() => {
    if (!doing) return;
    const press = (event: KeyboardEvent) => {
      const line = owned.find((one) => pressed(one.keys, event));
      if (!line) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void line.do(doing);
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [doing, owned]);
  const act = useCallback((what: Do) => void (doing && what(doing)), [doing]);
  const found = useCallback(async (lines: Parameters<typeof hangulFound>[0]) => hangulFound(lines, korean, viewOf(hereNow.current).enabled), [korean]);
  const bar = <MenuBar menus={menus} here={here} page={page} onDo={act} />;
  const toolBar = <ToolBar tools={tools} here={here} page={page} onDo={act} />;
  if (!doing && waiting) return { bar: <div className="bars-off" inert>{bar}</div>, tools: <div className="bars-off" inert>{toolBar}</div>, over: null };
  if (!doing) return { bar: null, tools: null, over: null };
  const closed = (goes: () => void) => goneWithKeysBack(goes, () => keysBackTo(before.current));
  return {
    bar,
    tools: toolBar,
    over: (
      <>
        {searching && (
          <MenuSearch kind="docx" menus={menus} here={here} page={page} korean={korean} onDo={act} commands={{ found }}
            onRun={(command) => void doing.run(command)} onClose={() => closed(() => setSearching(false))} />
        )}
        <Reading kind="hwp" watch={reads} />
        {boxes}
        {pictures.windows}
        {ask && <AskWindow key={ask.title} ask={ask} onClose={() => closed(() => setAsk(null))} onFailed={(error) => setTold({ words: saidWhyNot(error) })} />}
        {told && (
          <div className="toast" role="status">
            {typeof told === "string" ? t(told) : told.words}
            {typeof told === "object" && told.to && <a href={told.to} target="_blank" rel="noopener noreferrer" onClick={() => window.setTimeout(() => (setTold(null), keysToDocument()))}>{t("context.linkOpen")}</a>}
          </div>
        )}
      </>
    ),
  };
}
