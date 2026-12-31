// Reading a file without editing it: a Hangul file's pages drawn by rhwp's
// core from the Hangul Documents app, a Word, Excel or PowerPoint file in the
// Office Editor package's light view. The one module both the office's
// screens and the drive's preview draw with — the build gives it at
// /office/read.js — so what a file someone else uploaded may draw on a page
// of the server's own origin is judged in one place (mayDraw.ts).
import { mendPackage, mendQuietFiles, watchPackage } from "@leafen/shared-web/packageFiles";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { officeReadingWords } from "@leafen/shared-web/officeReadingWords";
import { keptLocale, lightRegion, type LightRegion } from "./menus/sheetLocale";
import { readEngineFile } from "@leafen/shared-web/engineFiles";
import { lineFree, readBehind } from "@leafen/shared-web/filesComing";
import { dressSheets } from "./sheetLooks";
import { noneOfIts, withoutBroken } from "./brokenParts";
import { again, withPackage } from "./packageMended";
import { readOnce } from "./readOnce";
import { FileShut, given, officeFile } from "./shutFiles";
import { formulaFont, formulaFontAt } from "./formulaFont";
import { facesAt, facesHere, inItsFaces } from "./hangulFaces";
import { holdBack } from "./heldBack";
import { brokenIn } from "@leafen/shared-web/brokenFile";
import { linkBoxes, type LinkBoxes } from "@leafen/shared-web/linkBoxes";
import { drawPage, readPage, textOf, type HangulPages, type Read } from "@leafen/shared-web/hangulWords";
import { pickFromBeside } from "@leafen/shared-web/pickedBeside";
import { hangulLinks, layLinks, type HangulLink, type HangulLinked, type HangulPlace } from "./hangulLinks";
import { followLinks, leadsOut, svgOf } from "./mayDraw";
import { onItsPaper, printsWhole, type PaperKind } from "./readingPaper";
export { drawAgain } from "./readingPlace";

/** rhwp's version as the Hangul Documents app carries it. */
export const RHWP_VERSION = "0.9.3";

/** A file of a package's vendor folder, at the address the server gives the package. */
export const vendor = (base: string, path: string) => new URL(`${base}vendor/${path}`, window.location.origin).href;

export type HangulFile = HangulPages & HangulLinked & {
  pageCount: () => number; renderPageSvg: (page: number) => string;
  /** What the file holds besides its words, as JSON: a formula is an "eqed". */
  getControls?: () => string;
};

type Rhwp = { HwpDocument: { new (bytes: Uint8Array): HangulFile; openWithPassword: (bytes: Uint8Array, password: string) => HangulFile } };

// rhwp's core, by the package's address: its code and its WebAssembly compiled once, however many files it reads.
const cores = new Map<string, Promise<Rhwp>>();

/**
 * rhwp's core, come and compiled: once, and anew after it failed. Asked for
 * as soon as the page knows where the package is (begin.ts), it comes while
 * the file does.
 */
function core(base: string): Promise<Rhwp> {
  const had = cores.get(base);
  if (had) return had;
  const coming = withPackage(base, async (from) => {
    const rhwp = (await import(/* @vite-ignore */ vendor(from, `rhwp-core-${RHWP_VERSION}/rhwp.js`))) as Rhwp & {
      default: (options: { module_or_path: string | Response | Promise<Response> }) => Promise<unknown>;
    };
    // Its WebAssembly is no module of the page's: whole again, it is read where it was — the
    // studio's own, which the editor's studio asks for meanwhile and has from the same request.
    await rhwp.default({ module_or_path: readOnce(vendor(base, `rhwp-studio-${RHWP_VERSION}/assets/rhwp_bg.wasm`)) });
    return rhwp;
  });
  cores.set(base, coming);
  void coming.catch(() => cores.delete(base));
  return coming;
}

/** Has rhwp's core come and compile while a Hangul file still comes, to draw it the moment it has. */
export function readyHangul(base: string): void {
  void core(base).catch(() => undefined);
}

/** What rhwp says of one kept shut, in its own words; null for an error that is another's. */
const shutBy = (error: unknown): FileShut["why"] | null => {
  const said = String(error);
  if (said.includes("비밀번호가 필요한")) return "asked";
  if (said.includes("비밀번호가 일치하지 않")) return "wrong";
  if (said.includes("HWPX_DISTRIBUTION_UNSUPPORTED")) return "distribution";
  return /지원하지 않는 암호화 방식|DRM/u.test(said) ? "unknown" : null;
};

/** Whether rhwp couldn't open one for the file's own sake, as it says in its own words; not one whole, of a form it reads some of. */
const brokenBy = (error: unknown, bytes: Uint8Array) => String(error).includes("유효하지 않은 파일") && noneOfIts("hwp", bytes);

/** Opens a file by the password given for it, else by those the page keeps, once it is found to be kept shut. */
function opened({ HwpDocument }: Rhwp, bytes: Uint8Array, password?: string): HangulFile {
  try {
    return new HwpDocument(bytes);
  } catch (error) {
    const why = shutBy(error);
    if (!why) throw error;
    if (why === "unknown" || why === "distribution") throw new FileShut(why);
  }
  for (const each of password === undefined ? given : [password]) {
    try {
      return HwpDocument.openWithPassword(bytes, each);
    } catch (error) {
      const why = shutBy(error);
      if (why !== "wrong") throw why ? new FileShut(why) : error;
    }
  }
  throw new FileShut(password === undefined ? "asked" : "wrong");
}

/** Nothing of a file could be read, some of it being broken: it is no blank document. */
export class FileBroken extends Error {
  override readonly name = "FileBroken";
}
/** What a page has drawn on its paper. */
const drawnOn = /<(?:text|image|path|line|poly\w+|ellipse|circle|use)\b/u;
const nothingDrawn = (doc: HangulFile) =>
  Array.from({ length: doc.pageCount() }, (_, page) => page).every((page) => !textOf(readPage(doc, page)).trim() && !drawnOn.test(doc.renderPageSvg(page)));

/** Where the fonts its pages are drawn in here are. */
export function fontsAt(base: string): void {
  const fonts = vendor(base, `rhwp-studio-${RHWP_VERSION}/fonts/`);
  facesAt(fonts);
  formulaFontAt(`${fonts}LeafenFormula.woff2`);
}

/** A Hangul file read by rhwp's core, which draws a section it can't read as a blank page; one kept shut by a password, by it. */
export async function hangulFile(base: string, bytes: Uint8Array, password?: string): Promise<HangulFile> {
  const context = document.createElement("canvas").getContext("2d")!;
  // rhwp lays text out by widths the page measures.
  (globalThis as unknown as { measureTextWidth: (font: string, text: string) => number }).measureTextWidth = (font, text) => {
    if (context.font !== font) context.font = font;
    return context.measureText(text).width;
  };
  const rhwp = await core(base);
  let doc: HangulFile;
  try {
    doc = opened(rhwp, bytes, password);
  } catch (error) {
    throw !(error instanceof FileShut) && (brokenBy(error, bytes) || (await brokenIn(bytes)).length) ? new FileBroken("the file is broken") : error;
  }
  fontsAt(base);
  inItsFaces(doc);
  if (doc.getControls?.().includes('"eqed"')) await formulaFont();
  if (nothingDrawn(doc) && (await brokenIn(bytes)).length) throw new FileBroken("the file is broken");
  return doc;
}

/**
 * What a file is drawn in reads as the file says, whatever language the screen around it is in: its pages, a sheet's first
 * column and a slide's words start at the left, and what the file itself has read from the right does. A screen in Arabic
 * else had every table, sheet and slide turned over, and its pages where no editor draws them.
 */
export const asTheFileReads = (root: HTMLElement): void => void (root.dir = "ltr");

/** Draws a file's pages to read, as they come near, what its maker holds back held back (heldBack.ts); answers how to draw them all, to print them. */
export async function readPages(base: string, bytes: Uint8Array, root: HTMLElement, password?: string): Promise<() => void> {
  holdBack(root, bytes);
  return drawPages(await hangulFile(base, bytes, password), root).all;
}

/** Draws the pages of a file read, as they come near; answers how to draw them all, and one there, drawn. */
export function drawPages(doc: HangulFile, root: HTMLElement): { all: () => void; page: (at: number) => HTMLElement } {
  asTheFileReads(root);
  pickFromBeside(root);
  const pages = Array.from({ length: doc.pageCount() }, (_, index) => {
    const page = document.createElement("div");
    page.className = "hwp-page";
    page.dataset.page = String(index);
    return page;
  });
  root.replaceChildren(...pages);
  // A page's words as rhwp lays it out, read once: ahead for a page not drawn yet, kept for its drawing.
  const reads = new Map<number, Read>();
  const readAt = (at: number): Read => {
    const read = reads.get(at) ?? readPage(doc, at);
    reads.set(at, read);
    return read;
  };
  // Where the file's links stand, asked once the first page's words are read.
  let links: Map<number, HangulLink[]> | null = null;
  const draw = (page: HTMLElement) => {
    if (page.dataset.drawn) return;
    page.dataset.drawn = "1";
    page.style.minHeight = "";
    const at = Number(page.dataset.page);
    const drawing = svgOf(doc.renderPageSvg(at)) as SVGSVGElement;
    onItsPaper(page, drawing);
    drawPage(doc, at, page, drawing, () => {
      const read = readAt(at);
      reads.delete(at);
      layLinks(drawing, (links ??= hangulLinks(doc)).get(at) ?? [], go);
      return read;
    });
  };
  // A place in the file a link leads to, at the top of what is seen.
  const go = ({ page: at, down }: HangulPlace) => {
    const page = pages[at], mark = document.createElement("span");
    if (!page) return;
    draw(page);
    page.style.position = "relative";
    const height = Number(page.querySelector("svg")?.viewBox.baseVal.height) || 1;
    mark.style.cssText = `position: absolute; top: ${(down / height) * 100}%; scroll-margin-top: 24px;`;
    page.append(mark);
    mark.scrollIntoView({ block: "start" });
    mark.remove();
  };
  const near = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) draw(entry.target as HTMLElement);
    }
  }, { rootMargin: "1200px 0px" });
  for (const page of pages) near.observe(page);
  sayAhead(pages, readAt);
  const all = () => pages.forEach(draw);
  printsWhole(root, "hwp", all, facesHere);
  return { all, page: (at) => (draw(pages[at]), pages[at]) };
}

/**
 * Has each page not drawn yet hold its words meanwhile, unseen — what its words say once it is drawn —, read a few at
 * a time while the browser has nothing else to do: a find finds them on every page, before the page comes near.
 */
function sayAhead(pages: HTMLElement[], readAt: (at: number) => Read): void {
  // WebKit has no idle callback: a slice of 10 ms every 50.
  const idle = window.requestIdleCallback ?? ((then: IdleRequestCallback) => window.setTimeout(() => {
    const end = performance.now() + 10;
    then({ didTimeout: false, timeRemaining: () => Math.max(0, end - performance.now()) });
  }, 50));
  let next = 0;
  const say = (time: IdleDeadline) => {
    // The pages were put away (another version shown, the preview closed).
    if (!pages[0]?.isConnected) return;
    do {
      const page = pages[next++];
      if (page.dataset.drawn || page.firstChild) continue;
      const unseen = document.createElement("span");
      unseen.hidden = true;
      unseen.textContent = textOf(readAt(Number(page.dataset.page)));
      if (unseen.textContent) page.append(unseen);
    } while (next < pages.length && time.timeRemaining() > 4);
    if (next < pages.length) idle(say);
  };
  if (pages.length) idle(say);
}

/** The ways a document is drawn as if its suggested changes were settled (from the Office Editor 1.0.127; drawn marked by one before, and shown or hidden by reading-doc.css). */
export type Settled = "accepted" | "rejected";

type Light = {
  showLight: (kind: string, bytes: Uint8Array, say: Record<string, unknown>, where: {
    root: HTMLElement; tabs: HTMLElement; place: (text: string) => void; name: string; editorFonts?: boolean; changes?: boolean | Settled;
    /** From the Office Editor 1.0.106: a workbook's numbers as its region writes them. */
    region?: LightRegion;
    /** From the Office Editor whose light view has light-linked.js: what is told of a sheet's cells and things, and a document's pictures, that link. */
    links?: LinkBoxes & { may: (to: string) => boolean };
  }) => Promise<void>;
};

/** The sheet put in the page, or in another's place, once it has come or failed. */
const worn = (sheet: HTMLLinkElement, put: () => void) => new Promise<void>((done) => {
  sheet.onload = sheet.onerror = () => done();
  put();
});

/**
 * Dresses the page for the light view, once, its style sheet whole before
 * anything is drawn with it: one this browser kept cut short fails nowhere,
 * and a workbook under half of it draws rows without end.
 */
export async function dress(base: string): Promise<void> {
  watchPackage(base);
  if (document.querySelector(`link[data-light="${base}"]`)) return;
  const sheet = document.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = `${base}light.css`;
  sheet.dataset.light = base;
  await worn(sheet, () => document.head.append(sheet));
  if (!(await mendQuietFiles(base, (path) => path === `${base}light.css`))) return;
  const whole = sheet.cloneNode() as HTMLLinkElement;
  whole.href = `${again(base)}light.css`;
  await worn(whole, () => sheet.replaceWith(whole));
}

/**
 * What the light view draws each kind with, as the package's light-ready.js
 * names it (its `drawers`, under vendor/; a module for a deck, scripts else):
 * asked for beside light-ready.js rather than once it has come and named it —
 * a round trip sooner, ahead of what the page's own start asks the server for
 * meanwhile, where a browser has six requests out at once to it (HTTP/1.1).
 * light-ready.js loading the same address takes what came. A package that
 * draws with another leaves this unused, and loads its own as before.
 */
const drawers: Record<string, { paths: string[]; module?: true }> = {
  docx: { paths: ["jszip-3.10.2/jszip.min.js", "docx-preview-0.4.1/docx-preview.min.js"] },
  xlsx: { paths: ["xlsx-0.20.3/xlsx.full.min.js"] },
  pptx: { paths: ["pptx-renderer-1.4.0/aiden0z-pptx-renderer.browser.es.js"], module: true },
};
const drawersAsked = new Set<string>();

/** Asks for what the light view draws a kind with, at a package's address: once. */
function askDrawer(from: string, kind: string): void {
  const drawer = drawers[kind === "csv" ? "xlsx" : kind];
  for (const path of drawer?.paths ?? []) {
    const href = vendor(from, path);
    if (drawersAsked.has(href)) continue;
    drawersAsked.add(href);
    const link = Object.assign(document.createElement("link"), drawer.module ? { rel: "modulepreload", href } : { rel: "preload", as: "script", href });
    link.fetchPriority = "high";
    document.head.append(link);
  }
}

/**
 * Has what the light view draws a kind of file with loaded while the file
 * still comes: its style, its code and what it draws that kind with.
 */
export function readyLight(base: string, kind: string): void {
  void dress(base).catch(() => undefined);
  void withPackage(base, async (from) => {
    askDrawer(from, kind);
    // A package from the Office Editor 1.0.45 has what draws each kind in a module of its own, which imports nothing.
    const ready = import(/* @vite-ignore */ `${from}light-ready.js`) as Promise<{ readyFor?: (kind: string) => Promise<void> }>;
    await Promise.all([import(/* @vite-ignore */ `${from}light.js`), ready.then((module) => module.readyFor?.(kind), () => undefined)]);
  }).catch(() => undefined);
}

/**
 * Has the light view read the editor's faces as the editor does, from what is kept of them here (a package from the
 * Office Editor 1.0.84), which a read asked only of the copies finds (`kept`, a package from the Office Editor 1.0.109).
 */
type FaceFiles = { readFontFilesWith?: (read: typeof readEngineFile, how?: { kept: boolean }) => void };
export const keptFaces = (from: string) => (import(/* @vite-ignore */ `${from}light-fonts.js`) as Promise<FaceFiles>)
  .then((faces) => faces.readFontFilesWith?.(readEngineFile, { kept: true }), () => undefined);

/** Once all that draws a kind to read has come (a package whose light-ready.js says so); one that doesn't is never said to have. */
const drawersCome = (from: string, kind: string) => (import(/* @vite-ignore */ `${from}light-ready.js`) as Promise<{ allCome?: (kind: string) => Promise<void> }>)
  .then((ready) => ready.allCome?.(kind) ?? new Promise(() => undefined));

/** Has what else the light view reads by the page's own reading kept here too: a workbook's calculator (a package from the Office Editor 1.0.121). */
const keptFiles = (from: string) => (import(/* @vite-ignore */ `${from}light-ready.js`) as Promise<{ readFilesWith?: (read: typeof readEngineFile) => void }>)
  .then((ready) => ready.readFilesWith?.(readEngineFile), () => undefined);

/** The locale the drive keeps with a file (sheetFileLocale.ts), asked of it; "" where it keeps none or can't be asked. */
export async function localeKept(fileId: string): Promise<string> {
  const read = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=appProperties`).catch(() => null);
  return read?.ok ? keptLocale(((await read.json()) as { appProperties?: Record<string, string> }).appProperties) : "";
}

/** How many files are drawn to be read now: an engine in the page has its pictures seldom meanwhile (engine.ts). */
let drawing = 0;
export const drawsToRead = (): boolean => drawing > 0;
/** For no longer than this, should one not come to its end. */
const drawsMost = 5_000;
/** Counts `drawn` among them, from when all that draws it has come: till then nothing of it is drawn. */
function drawsFrom(come: Promise<unknown>, drawn: Promise<unknown>): void {
  let over = false;
  void come.then(async () => {
    if (over) return;
    drawing += 1;
    await Promise.race([drawn, new Promise((done) => window.setTimeout(done, drawsMost))]).catch(() => undefined);
    drawing -= 1;
  }, () => undefined);
  void drawn.catch(() => undefined).then(() => (over = true));
}

/**
 * Draws the file to read with the package's light view — the one the
 * documents' Office Editor reads with where it doesn't edit — as the engines
 * have no way to open a file only to read. kind is docx, xlsx or pptx. A
 * workbook's numbers are written in its locale: the one kept with the drive's
 * file `fileId` names (the drive's preview), else the workbook's here
 * (sheetLocale.ts), as its engine draws them. One kept shut by a password is
 * drawn by the one given, or those the page keeps, and fails as a FileShut.
 * What is read prints alone (readingPaper.ts), but one drawn `beside` what the
 * page is for, to pick from.
 */
export async function readInLight(base: string, kind: string, content: Uint8Array, name: string, language: string,
  root: HTMLElement, tabs: HTMLElement,
  { changes = false, fileId, password, beside = false }: { changes?: boolean | Settled; fileId?: string; password?: string; beside?: boolean } = {}): Promise<void> {
  asTheFileReads(root);
  const dressed = dress(base);
  // A document is drawn with none; what counts a deck's slides is each screen's own.
  const words = kind === "docx" ? {} : officeReadingWords(language);
  const { bytes } = await officeFile(base, kind, content, password);
  const region = kind !== "xlsx" ? undefined : fileId ? localeKept(fileId).then(lightRegion) : Promise.resolve(lightRegion());
  // What links but isn't a link of the browser's shows where it leads in a small box; words that link are the page's (followLinks).
  const links = { ...linkBoxes(() => root, language, true), may: (to: string) => leadsOut(to) !== null };
  const draw = (file: Uint8Array) => withPackage(base, async (from) => {
    const light = (await import(/* @vite-ignore */ `${from}light.js`)) as Light;
    await Promise.all([dressed, keptFaces(from), keptFiles(from)]);
    const say = { ...(await words), slide: () => "" };
    if (kind === "pptx") root.replaceChildren(); // What draws a deck puts it beside what is there.
    // The package has the editor's fonts beside its light view: the file is drawn in the faces the editor draws it with, and
    // with `changes` a document's suggested changes drawn (reading-doc.css, ReadingReview.tsx).
    const drawn = light.showLight(kind, file, say, { root, tabs, place: () => undefined, name, editorFonts: true, changes, region: await region, links });
    drawsFrom(drawersCome(from, kind), drawn);
    await drawn;
  });
  await draw(bytes).catch(async (error: unknown) => {
    // What is whole of a document is read without the rest of it; the page says that some may be missing (brokenHere.ts).
    const left = kind === "docx" ? await withoutBroken(bytes) : null;
    if (left) return draw(left);
    throw noneOfIts(kind, bytes) || (await brokenIn(bytes).catch(() => [])).length ? new FileBroken("the file is broken") : error;
  });
  if (kind === "docx") followLinks(root);
  if (kind === "xlsx") await dressSheets(bytes, root, tabs);
  if (!beside) printsWhole(root, kind as PaperKind);
}

/** How long a screen files are chosen in is left to itself before anything is read ahead. */
const aheadAfter = 3_000;

/**
 * Has the browser read what opening a file needs, where files are chosen to
 * be opened: once the screen has been there a while and the browser has
 * nothing else to do. Of the Office Editor's package, what draws a file of
 * the kinds named to read the moment it comes (its light-ready.js), and (its
 * craft-host.js) the fonts most files in a language need and the engines of
 * the kinds named, the first first, then the others; of the Hangul Documents
 * app's ("hwp" named), rhwp's engine and its studio's code. The first file
 * opened then starts as fast as one opened again; nothing is read twice.
 * What fails by a file kept cut short has it whole for the editor's page.
 * Nothing more is asked for while a file someone opened comes, here or in
 * another tab (shared-web filesComing.ts): it has the line. Where the page
 * goes to the file itself (`leaves`), what is on its way goes on as it does.
 */
export function readAhead(base: string, language: string, kinds?: string[], leaves = false): void {
  const read = async () => {
    watchPackage(base);
    await lineFree();
    void editorsPageAhead().catch(() => undefined);
    if (kinds?.includes("hwp")) return hangulAhead(base, leaves);
    // What draws a file to read the moment it comes, first: a package from the Office Editor 1.0.50 says what it is.
    const light = (await import(/* @vite-ignore */ `${base}light-ready.js`)) as { readAheadFor?: (kinds?: string[]) => void };
    light.readAheadFor?.(kinds?.filter((kind) => kind !== "hwp"));
    const host = (await import(/* @vite-ignore */ `${base}craft-host.js`)) as {
      readAhead?: (language: string, kinds?: string[]) => void; readFilesWith?: (read: typeof readEngineFile) => void;
    };
    // What the page keeps of the engines is looked for, and not read ahead again (a package from the Office Editor 1.0.107).
    host.readFilesWith?.(enginesBehind(leaves));
    host.readAhead?.(language, kinds);
  };
  const idle = window.requestIdleCallback ?? ((then: () => void) => window.setTimeout(then));
  window.setTimeout(() => idle(() => void read().catch(() => mendPackage(base))), aheadAfter);
}

/**
 * How the engines and the fonts are read ahead (craft-host.js, which looks for each among the copies before it has the
 * browser fetch it by a link): one there is no copy of is fetched as it is first looked for, behind what someone waits for
 * (fetchBehind); or by that link, once the line is free, where the page goes to a file itself.
 */
function enginesBehind(leaves: boolean): typeof readEngineFile {
  const looked = new Set<string>();
  return async (address, init) => {
    if (init?.cache === "only-if-cached" && !looked.has(address)) {
      looked.add(address);
      const had = await readEngineFile(address, init).catch(() => null);
      if (had?.ok) return had;
      await (leaves ? lineFree() : fetchBehind(address));
    }
    return readEngineFile(address, init);
  };
}

/**
 * The editors' page's own code and style, as its page names them — its
 * scripts, the modules it reads ahead and its style: a file opened from the
 * drive opens in a page of the office's, whose code the drive's page doesn't
 * have. Asked for as the page asks for them, so the browser keeps them as one.
 */
async function editorsPageAhead(): Promise<void> {
  const page = await (await fetch("/office/document", { credentials: "same-origin" })).text();
  const named = /<(?:script (type="module" crossorigin(?: async)? )?src|link rel="(?:stylesheet|modulepreload)" (crossorigin) href)="(\/office\/assets\/[^"]+)"/gu;
  for (const [, module, crossorigin, address] of page.matchAll(named)) {
    if (!linksAhead()) {
      await readThrough(address);
      continue;
    }
    // A plain script is asked for without an origin, as the page asks for it.
    const link = Object.assign(document.createElement("link"), { rel: "prefetch", href: address, ...(module || crossorigin ? { crossOrigin: "anonymous" } : {}) });
    document.head.append(link);
  }
}

/** rhwp's engine and its studio's code, read one after another where the line is neither saving data nor slow, and not had yet. */
async function hangulAhead(base: string, leaves: boolean): Promise<void> {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (line?.saveData || /2g|3g/u.test(line?.effectiveType ?? "")) return;
  for (const path of ["assets/rhwp_bg.wasm", "assets/index.js", "assets/index.css"]) {
    const href = vendor(base, `rhwp-studio-${RHWP_VERSION}/${path}`);
    // Not the engine where links read nothing ahead: WebKit keeps no answer larger than 10 MB, which it is.
    if (!linksAhead()) await (path.endsWith(".wasm") ? undefined : readThrough(href));
    // Read into the browser's cache, then from there to where the page keeps it apart (engineFiles.ts).
    else if (!(await keptHere(href))) await (leaves ? lineFree().then(() => prefetched(href)) : fetchBehind(href)).then(() => keptHere(href));
  }
}

/** Whether the browser reads a file ahead by a link: WebKit (Safari, the Mac app's window) has the link no meaning. */
const linksAhead = () => document.createElement("link").relList.supports("prefetch");

/**
 * Reads a file through by the page's own request, its bytes let go as they come, where links read nothing ahead: the
 * browser keeps it (WebKit keeps an answer up to 10 MB), and one it keeps already comes from there, the server asked
 * nothing. (Asked only from its cache, WebKit answers a file it hasn't with an error in the
 * console.) Settles once it came or failed.
 */
async function readThrough(href: string): Promise<void> {
  try {
    const reader = (await fetch(href, { cache: "force-cache", credentials: "same-origin" })).body?.getReader();
    while (reader && !(await reader.read()).done);
  } catch {
    // The page asks for it as a file opens.
  }
}

/** Whether the browser keeps a file, or the page does (engineFiles.ts), the server asked nothing and its bytes not read. */
async function keptHere(href: string): Promise<boolean> {
  const answer = await readEngineFile(href, { cache: "only-if-cached", mode: "same-origin" }).catch(() => null);
  void answer?.body?.cancel().catch(() => undefined);
  return Boolean(answer?.ok);
}

/** Has the browser read a file into its cache as the page's own files are asked for, with no origin named, and go on as the page is left; settles once it came or failed. */
const prefetched = (href: string) => new Promise<void>((done) => {
  const link = Object.assign(document.createElement("link"), { rel: "prefetch", as: "fetch", href });
  link.onload = link.onerror = () => done();
  document.head.append(link);
});

/**
 * Has the browser read a file into its cache behind what someone waits for (readBehind), while the page stays: a link's
 * reading goes on however much a file someone opened needs the line.
 */
const fetchBehind = (href: string): Promise<void> => readBehind(() => fetch(href, { credentials: "same-origin", priority: "low" } as RequestInit));
