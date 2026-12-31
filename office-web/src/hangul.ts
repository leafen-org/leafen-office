// The Hangul editor: rhwp's studio from the server's built-in Hangul
// Documents app, the documents' own, in a frame with no origin of its own as
// their app runs it, talked to through rhwp's editor bridge; and rhwp's core
// to read a file's pages where it isn't edited. The studio's and rhwp's code
// are the app's, never changed here.
import { withPreview } from "@leafen/shared-web/hangulPreview";
import { mendQuietFiles, openPageAgainWhole } from "@leafen/shared-web/packageFiles";

import { keptIn } from "./keptIn";
import { openStudioFrame } from "./hangulFrame";
import type { HangulLeaves, Mark } from "./hangulLeaves";
import { drawnPage } from "./pictures";
import { drawnInto } from "./hangulFaces";
import { svgOf } from "./mayDraw";
import { fontsAt, RHWP_VERSION as VERSION, vendor } from "./read";
/** How long nothing may come of a studio that doesn't answer: not while its engine still comes, on a slow line. */
const STUDIO_WAIT_MS = 30_000;
/** How long a print waits at most for the pictures on its pages. */
const PICTURES_WAIT_MS = 15_000;
/** How long a studio says nothing at all before its files are looked at for one cut short. */
const STUDIO_SILENT_MS = 5_000;

/**
 * What its scripts tell the page (the package's studio-bridge.js, studio-changes.js): a press, a change counted, words of
 * a memo not put in yet, its page being left next, and what it prints, saves or downloads.
 */
export type ToldByStudio = {
  leafenStudio?: string;
  edit?: boolean;
  how?: string;
  holds?: boolean;
  keys?: string;
  pages?: { svg: string; width: number; height: number }[];
  /** The fonts it has for them, by the file's names. */
  fonts?: string[];
  title?: string;
  blob?: Blob;
  name?: string;
};

export type Studio = {
  element: HTMLIFrameElement;
  loadFile: (buffer: ArrayBuffer, name: string) => Promise<unknown>;
  exportHwpx: () => Promise<Uint8Array>;
  exportHwp: () => Promise<Uint8Array>;
  /** What the file is kept shut by, and how many changes the studio has counted (the package's studio-changes.js); the file written shut by a password as it is at that change. */
  getSaveProtectionState: () => Promise<{ documentEpoch: number; changeSeq: number }>;
  exportPasswordProtectedDocument: (request: {
    schemaVersion: 1; format: "hwp" | "hwpx"; password: string; expectedDocumentEpoch: number; expectedChangeSeq: number;
  }) => Promise<{ bytes: Uint8Array }>;
  exportHwpVerify: () => Promise<{ recovered?: boolean; pageCountBefore?: number; pageCountAfter?: number }>;
  notifySaved: (name?: string) => Promise<unknown>;
  /** A page as SVG, counted from 0. */
  getPageSvg: (page: number) => Promise<string>;
  /** How many pages the studio lays the file out on. */
  pageCount: () => Promise<number>;
  /** The studio's own commands, as its menus run them (its automation surface): the page's menus run them by these. */
  commands: {
    list: () => Promise<{ id: string; label: string; enabled: boolean }[]>;
    execute: (id: string, params?: object, options?: { allowDialog?: boolean }) => Promise<{ ok: boolean; reason?: string }>;
  };
  /** Shows or hides the studio's own menu bar, toolboxes and status bar; its commands and keys stay. */
  chrome: { set: (shown: { menu?: boolean; toolbar?: boolean; statusbar?: boolean }) => Promise<unknown> };
};

// Where the Hangul Documents app's files are (packages.ts).
export { hangulBase } from "./packages";

/**
 * Opens the studio (startStudio). Where it fails by a file this browser kept
 * cut short — the page reads the studio's files for its frame
 * (hangulFrame.ts) —, that is fetched anew and the page opens the file again
 * by itself: no one could write in it yet. The studio starts without its
 * engine, which fails only as it opens the file: that is the same. Those of
 * its files that fail nowhere, cut short (its style, its fonts, its
 * pictures), are measured once the file is open, and come whole the next
 * time.
 */
export async function openStudio(base: string, host: HTMLElement, language: string, come?: (bytes: number) => void): Promise<Studio> {
  let opened = false;
  const mend = () => openPageAgainWhole(base, { opened: () => opened });
  const silent = window.setTimeout(() => void mend(), STUDIO_SILENT_MS);
  try {
    const studio = await startStudio(base, host, language, (bytes) => (window.clearTimeout(silent), come?.(bytes)));
    opened = true;
    const load = studio.loadFile.bind(studio);
    studio.loadFile = async (buffer, name) => {
      const loaded = await load(buffer, name).catch(async (error: unknown) => {
        await openPageAgainWhole(base);
        throw error;
      });
      const idle = window.requestIdleCallback ?? ((then: () => void) => window.setTimeout(then, 1_000));
      idle(() => void mendQuietFiles(base, (path) => path.startsWith(`${base}vendor/rhwp-studio-${VERSION}/`)), { timeout: 5_000 });
      return loaded;
    };
    return studio;
  } catch (error) {
    await mend();
    throw error;
  } finally {
    window.clearTimeout(silent);
  }
}

/**
 * Opens the studio in host, in its embed profile — the page holds the one
 * file, so it opens, makes or takes in no other one its Save would write
 * over the file — with no origin of its own: its bridge takes the handshake
 * from any origin, and everything after travels on the handshake's ports.
 * `come` hears how many bytes of its engine have come while they do.
 */
async function startStudio(base: string, host: HTMLElement, language: string, come: (bytes: number) => void): Promise<Studio> {
  // What it draws is taken as a picture and printed here.
  fontsAt(base);
  const { RhwpEditor } = (await import(/* @vite-ignore */ vendor(base, `rhwp-editor-${VERSION}/index.js`))) as {
    RhwpEditor: new (frame: HTMLIFrameElement, transport: unknown) => Studio & { _waitReady: () => Promise<void> };
  };
  const { EditorTransport } = (await import(/* @vite-ignore */ vendor(base, `rhwp-editor-${VERSION}/transport.js`))) as {
    EditorTransport: new (frame: HTMLIFrameElement, address: string, options: object) => { _targetOrigin: string; connect: () => Promise<void>; destroy: () => void };
  };
  const address = new URL(vendor(base, `rhwp-studio-${VERSION}/index.html`));
  address.searchParams.set("renderer", "canvas2d");
  address.searchParams.set("chrome", "embed");
  address.searchParams.set("lang", language.toLowerCase().startsWith("ko") ? "ko" : "en");
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts allow-forms");
  frame.className = "studio";
  // Leafen's own editor, which the keys go to as it says (keysBack.ts).
  frame.dataset.ownFrame = "";
  frame.allow = "clipboard-read; clipboard-write";
  host.append(frame);
  await openStudioFrame(frame, address);
  const transport = new EditorTransport(frame, address.href, {});
  transport._targetOrigin = "*";
  let timer = 0;
  let fail: (error: Error) => void = () => undefined;
  const late = new Promise<never>((_, reject) => (fail = reject));
  const wait = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fail(new Error("the editor didn't start in time")), STUDIO_WAIT_MS);
  };
  const coming = (event: MessageEvent) => {
    const told = event.data as { leafenStudio?: string; bytes?: number } | null;
    if (event.source !== frame.contentWindow || told?.leafenStudio !== "coming") return;
    wait();
    come(told.bytes ?? 0);
  };
  window.addEventListener("message", coming);
  wait();
  try {
    return await Promise.race([
      (async () => {
        await transport.connect();
        const editor = new RhwpEditor(frame, transport);
        await editor._waitReady();
        return editor;
      })(),
      late,
    ]);
  } catch (error) {
    transport.destroy();
    frame.remove();
    throw error;
  } finally {
    window.clearTimeout(timer);
    window.removeEventListener("message", coming);
  }
}

/** An HWPX file starts as a zip does; an HWP doesn't. */
export const isHwpx = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

/**
 * A file the studio wrote for a person to have, with the preview of itself it keeps made of what is in it now. `soon`,
 * as the page may be gone in a moment, its words alone: its first page takes longer to draw than all the rest.
 */
const withPreviewNow = (studio: Studio, bytes: Uint8Array, soon = false): Promise<Uint8Array> =>
  withPreview(bytes, soon ? null : () => studio.getPageSvg(0), drawnPage);

/** A file the studio makes to be downloaded: a Hangul one with its preview too, any other as it is. */
export const madeToDownload = async (studio: Studio, blob: Blob, name: string): Promise<Uint8Array | Blob> =>
  /\.hwpx?$/iu.test(name) ? withPreviewNow(studio, new Uint8Array(await blob.arrayBuffer())) : blob;

/** The document in one of its formats, shut by the password it was opened by. */
export const writtenAs = async (studio: Studio, format: "hwp" | "hwpx", password?: string): Promise<Uint8Array> =>
  withPreviewNow(studio, await written(studio, format, password));
const written = (studio: Studio, format: "hwp" | "hwpx", password?: string): Promise<Uint8Array> =>
  password !== undefined ? shutAgain(studio, format, password) : format === "hwpx" ? studio.exportHwpx() : studio.exportHwp();

/**
 * Whether an HWP has all of the document, which has the changes of `mark`: rhwp reads its own writing back, which holds
 * the studio ten times as long as writing it does.
 */
async function seesWhole(studio: Studio, leaves: HangulLeaves, mark: Mark | null): Promise<boolean> {
  const verify = await studio.exportHwpVerify().catch(() => null);
  const whole = Boolean(verify?.recovered && verify.pageCountBefore === verify.pageCountAfter);
  leaves.seen(mark, whole);
  return whole;
}

/**
 * What a save writes: an HWPX file as HWPX; an HWP as HWP only when rhwp
 * reads its own writing back whole, else as HWPX, which `asHwpx` says. One
 * opened by a password is shut by it again. `soon`, for one kept on this
 * device as it is typed in, it has no picture of its first page, and is an
 * HWP by the last look at that where letters alone were typed since: the next
 * would wait for another. `mark` says what it has at least, and `took` how
 * long the writing alone held the studio (ms).
 */
export async function savedBytes(studio: Studio, leaves: HangulLeaves, hwpx: boolean, password?: string, soon = false) {
  const mark = await leaves.mark();
  const whole = !hwpx && ((soon && mark?.whole) || (await seesWhole(studio, leaves, mark)));
  const { done, held: took } = await leaves.holding(() => written(studio, whole ? "hwp" : "hwpx", password));
  return { bytes: await withPreviewNow(studio, done, soon), asHwpx: !hwpx && !whole, mark, took };
}

/** The file shut by its password: at the change it is at, asked again where another was made meanwhile. */
async function shutAgain(studio: Studio, format: "hwp" | "hwpx", password: string): Promise<Uint8Array> {
  for (let tries = 0; ; tries += 1) {
    const { documentEpoch, changeSeq } = await studio.getSaveProtectionState();
    try {
      return (await studio.exportPasswordProtectedDocument({ schemaVersion: 1, format, password, expectedDocumentEpoch: documentEpoch, expectedChangeSeq: changeSeq })).bytes;
    } catch (error) {
      if (tries >= 9 || (error as { code?: string } | null)?.code !== "STALE_SAVE_REVISION") throw error;
    }
  }
}

/** Keeps the keys and the pointer from the studio, the letter being put together in it ended, until the answer is called. */
export function holdStudio({ element }: Studio): () => void {
  const had = document.activeElement === element;
  element.blur();
  element.inert = true;
  return () => {
    element.inert = false;
    if (had) element.focus({ preventScroll: true });
  };
}

/** Tells the studio the password of the file it is given next, which its own window, under the pages, would wait for. */
export const tellPassword = (studio: Studio, password: string | null): void =>
  studio.element.contentWindow?.postMessage({ leafenStudio: "password", password }, "*");

// Reading a file's pages is the one reading module's (read.ts).
export { readPages } from "./read";

/** The font a page's drawing brings along for its formulas (the package's studio-formulas.js). */
const brought = /<style>(@font-face\{[^<]*)<\/style>/u;

/**
 * Prints the pages the studio laid out, each its drawing on a sheet of its size, in the faces it is edited in: those are
 * the frame's, for all of them, where a picture of each would hold them all. Each stands in a tree of its own, as every
 * page names its parts the same.
 */
export async function printPages({ pages = [], fonts = [] }: ToldByStudio, title: string): Promise<void> {
  if (keptIn()) return;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position: fixed; width: 0; height: 0; border: 0; visibility: hidden;";
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.title = title;
  const style = doc.createElement("style");
  style.textContent = pages
    .map((page, at) => `@page p${at} { size: ${page.width}mm ${page.height}mm; margin: 0; } .p${at} { page: p${at}; width: ${page.width}mm; height: ${page.height}mm; }`)
    .join("\n") + "\nbody { margin: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact; } div { break-after: page; }";
  doc.head.append(style);
  const pictures: Promise<unknown>[] = [];
  const had = new Set(fonts);
  for (const [at, page] of pages.entries()) {
    const font = brought.exec(page.svg)?.[1];
    if (font && !style.textContent.includes(font)) style.append(font);
    const drawing = doc.importNode(svgOf(await drawnInto(frame.contentWindow as Window & typeof globalThis, page.svg.replace(brought, ""), had)), true) as SVGSVGElement;
    drawing.setAttribute("style", "display: block; width: 100%; height: 100%;");
    const sheet = doc.createElement("div");
    sheet.className = `p${at}`;
    sheet.attachShadow({ mode: "open" }).append(drawing);
    doc.body.append(sheet);
    // Its pictures are its own bytes, and still have to be read.
    for (const picture of drawing.querySelectorAll("image")) pictures.push(new Promise((done) => ["load", "error"].forEach((how) => picture.addEventListener(how, done))));
  }
  await Promise.race([Promise.all([...pictures, doc.fonts.load('16px "Leafen Formula"').catch(() => undefined)]), new Promise((done) => window.setTimeout(done, PICTURES_WAIT_MS))]);
  frame.contentWindow?.print();
  window.setTimeout(() => frame.remove(), 60_000);
}
