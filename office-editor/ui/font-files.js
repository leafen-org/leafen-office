// The fonts an engine is handed for a file (fonts.js says which): read from
// ui/vendor, told as they come, and handed over by the engine's own command.
import { commonFile } from "./common-letters.js";
import { commonOf, lackedBy } from "./east-asian.js";
import { lineIsDear, linksAhead, readAheadOnce, readThrough, unpacked, vendor } from "./engine-files.js";
import { lettersIn } from "./file-letters.js";
import { waiting } from "./waiting-face.js";
import { handFont } from "./font-handed.js";
import { fieldFaces } from "./field-fonts.js";
import { cellFaces, cellsEast, facesWrittenIn, familyOf, filesWritten, fontsRead, joined, joinedFiles, kindsOf, koreanOf, lettersOf, namesFor, sheetFacesOf, sheetNames, stylesOf, twinsOf } from "./fonts.js";
import { renamed, underNames } from "./face-names.js";
import { joinedFont } from "./joined-font.js";
import { cellFace, onCellLines } from "./cell-face.js";

/**
 * A font of ui/vendor. One whose reading broke off is read once more past the browser's copy: a browser that keeps what
 * it reads in memory alone (a private window) cuts off a request that shares a copy it couldn't keep — the light view's,
 * which reads the same fonts meanwhile —, and the file's text was drawn in another. The second reading's bytes count as
 * come, not as more to come.
 */
async function bytesRead(file, counted) {
  const read = async (one) => {
    const blob = async (count, init) => (await unpacked(one, "font/sfnt", count, init)).blob();
    return blob(counted).catch(() => blob(counted && { there: () => undefined, come: counted.come }, { cache: "reload" }));
  };
  return file.startsWith(joined) ? joinedOf(file, read) : read(file);
}
/** Bytes as the engines take a font in: written by the browser's own reader, aside from the page's work. */
const inBase64 = async (bytes) => {
  const address = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(bytes);
  });
  return address.slice(address.indexOf(",") + 1);
};
/** A font of ui/vendor as the engines take one, with its bytes changed by `change` where they are to be. */
async function encoded(file, counted, change) {
  const bytes = await bytesRead(file, counted);
  return { name: file.split("/").at(-1), data: await inBase64(change ? new Blob([change(new Uint8Array(await bytes.arrayBuffer()))]) : bytes) };
}

/** A face with the Latin letters it lacks put in from the one as wide as Arial (fonts.js joined). */
async function joinedOf(file, read) {
  const bold = /-Bold\./u.test(file);
  const [face, latin] = await Promise.all([file.slice(joined.length), `liberation-2.1.5/LiberationSans-${bold ? "Bold" : "Regular"}.ttf`].map(async (one) => new Uint8Array(await (await read(one)).arrayBuffer())));
  return new Blob([joinedFont(face, latin, familyOf(file), bold)]);
}

/**
 * What the spreadsheet's engine knows a face for cells by, one for each file: a face with East Asian letters takes the
 * place of the one without them, which says it is lighter. Not the font's own name, which some keep for what is unchanged.
 */
const cellFamilies = [];
function cellFamily(file) {
  if (!cellFamilies.includes(file)) cellFamilies.push(file);
  return `Leafen Cells ${cellFamilies.indexOf(file) + 1}`;
}

/**
 * A font of ui/vendor for the engine of a file (`to`, the one open): with the names of the fonts it draws (fonts.js), of
 * those the file names too, which the spreadsheet takes beside it and the others in it. One of `to.common` has the most
 * used letters alone.
 */
function handed(to, file, counted) {
  if (to.kind === "xlsx") return encoded(file, counted, (bytes) => renamed(bytes, cellFamily(file), "Light")).then((font) => ({ ...font, names: sheetNames(file) }));
  if (readied(to, file)) return to.ready.font;
  const names = namesFor(file, to.named);
  return encoded(to.common.has(file) ? commonFile(file) : file, counted, names.length ? (bytes) => underNames(bytes, names) : undefined);
}

/** Whether a face is the one read before it is wanted (readyHindi), by the names it is to go by now: a font may be named since. */
const readied = (to, file) => to.ready?.file === file && to.ready.names === String(namesFor(file, to.named));

/**
 * The file open in the page: its kind, the fonts' files its engine was handed, those of them with their most used letters
 * alone (`common`), the letters it has and those written in it since, the fonts it names, the languages its person reads,
 * the screens' first, and with them those the file is in;
 * of a workbook the face of its East Asian letters (fonts.js cellsEast), and the fonts whose cells are drawn with it (`cells`).
 */
let open = null;
const opens = (kind, { files, letters, languages, serif, named = [], common = [] }, language) => {
  const person = [language, ...(navigator.languages ?? [])].filter(Boolean);
  open = { kind, had: new Set(files), common: new Set(common), failed: new Map(), letters, serif, named, person, languages: [...person, ...languages] };
  if (kind === "xlsx") Object.assign(open, { east: cellsEast(letters, named, person), cells: new Set() });
  return open;
};

/**
 * Hands an engine files of ui/vendor a file wasn't handed. The regular faces go first, as soon as they are read
 * (`regular` hands them over): what is written is drawn in them while the bold ones still come. One that can't be read
 * leaves its text in another, and is read again as it is next asked for. They are those with the most used letters
 * alone where these are all of `letters`, which they are to draw.
 */
async function hand(control, file, files, letters, regular = (give) => give()) {
  for (const one of files) file.had.add(one);
  if (file.kind !== "xlsx") for (const one of commonOf(files, letters)) file.common.add(one);
  const bold = (one) => /-Bold(?:Italic)?\./u.test(one);
  const some = async (these) => (await Promise.all(these.map((one) => handed(file, one)
    .catch(() => (file.had.delete(one), file.failed.set(one, Date.now()), null))))).filter(Boolean);
  const fonts = await some(files.filter((one) => !bold(one)));
  await regular(() => addFonts(control, fonts));
  await addFonts(control, await some(files.filter(bold)));
}

/**
 * Hands an engine the whole of faces it has with their most used letters alone, their regular and bold ones together.
 * Those say they are a little heavier than these (build-common-fonts.mjs), so an engine takes these beside them under the
 * same names and draws in them from then on, as the nearer to what a text is set in: what is on the page stays as it is.
 * `over` hands them over. One that can't be read leaves the first as it is.
 */
async function handWhole(control, file, files, over = (give) => give()) {
  for (const one of files) file.common.delete(one);
  const read = await Promise.all([...new Set(files.map(familyOf))].map((family) => {
    const faces = files.filter((one) => familyOf(one) === family);
    // Both or none, else the one's text would change its weight.
    return Promise.all(faces.map((one) => handed(file, one))).catch(() => faces.forEach((one) => (file.common.add(one), file.failed.set(one, Date.now()))));
  }));
  await over(() => Promise.allSettled(read.flatMap((fonts) => fonts ?? []).map((font) => handFont(control, font))));
}
/** Those of a file's faces with their most used letters alone that lack some of these, but one that couldn't be read just now. */
const lacking = (file, letters) => lackedBy([...file.common], letters).filter((one) => !failedNow(file, one));

/** The fonts being read and handed over now, and how long what is made of the file waits for them, in milliseconds. */
const handing = new Set(), HANDED_MS = 15_000;
const tillHanded = (work) => {
  handing.add(work);
  const over = () => handing.delete(work);
  work.then(over, over);
  return work;
};

/**
 * Once what draws the fonts chosen and the words written by now is handed over, undefined where nothing is being: a PDF
 * or a picture made of the file sooner had the words in the font they were in before, or in a regular face made bold.
 */
export const fontsHanded = () => (handing.size
  ? Promise.race([Promise.allSettled([...handing]), new Promise((resolve) => setTimeout(resolve, HANDED_MS))]) : undefined);

/**
 * Hands an engine what draws the fonts its text is set in by now, as wide or of their kind (fonts.js twinsOf, koreanOf).
 * The spreadsheet doesn't tell which those are: it is handed what draws `chosen`, those its person has set cells in.
 */
const handNamed = (control, file, chosen) => tillHanded(named(control, file, chosen));
async function named(control, file, chosen = []) {
  if (file.kind === "xlsx") {
    file.east ??= cellsEast(file.letters, chosen, file.person);
    return file.east ? drawCells(control, file, [...file.named, ...chosen]) : hand(control, file, sheetFacesOf(chosen).filter((one) => !file.had.has(one)), file.letters);
  }
  const fonts = file.kind === "docx" ? (await control.execute("font.missing", {})).missing.map(({ font }) => font) : await control.execute("font.used", {});
  file.named.push(...fonts);
  const files = [...koreanOf(fonts, file.letters, file.had), ...twinsOf(fonts, file.letters, file.kind)], whole = lacking(file, file.letters).filter((one) => files.includes(one));
  await Promise.all([hand(control, file, files.filter((one) => !file.had.has(one)), file.letters), whole.length && handWhole(control, file, whole)]);
}

/**
 * Hands the spreadsheet the faces with East Asian letters that cells in these fonts are drawn with (fonts.js cellFaces),
 * one after another, each made here (cell-face.js) where its own letters are another's. Without them the browser draws
 * those letters in the computer's font, which looked bold beside the others. A font whose cells have one is let be.
 */
async function drawCells(control, file, fonts) {
  const read = new Map(), had = (name) => file.cells.has(name.trim().toLowerCase());
  const bytesOf = (one) => read.get(one) ?? read.set(one, bytesRead(one).then(async (bytes) => new Uint8Array(await bytes.arrayBuffer()))).get(one);
  for (const { file: east, latin, names } of cellFaces(fonts.filter((name) => !had(name)), file.east)) {
    const own = latin ?? east, fresh = names.filter((name) => !had(name)), lower = fresh.map((name) => name.trim().toLowerCase());
    // The engine keeps one face of a family: handed again for a font named since, it goes by another's name.
    const family = file.cells.has(own) ? `${cellFamily(own)} ${file.cells.size}` : cellFamily(own);
    for (const one of [own, ...lower]) file.cells.add(one);
    try {
      const [face, letters] = await Promise.all([bytesOf(east), latin && bytesOf(latin)]);
      const data = await inBase64(new Blob([letters ? cellFace(face, letters, family) : renamed(onCellLines(face), family, "Regular")]));
      if (file !== open) return;
      await addFonts(control, [{ name: own.split("/").at(-1), data, names: fresh }]);
    } catch {
      // Left as it was, and tried again as a font is next chosen.
      for (const name of lower) file.cells.delete(name);
    }
  }
}

/**
 * The faces the open workbook's cells in each of these fonts are drawn in, for what is made of it (pdf-kit.js): by the
 * font's name, the Latin face's files and the East Asian one's, each its styles, regular first, or null.
 */
export function cellsDrawnIn(fonts) {
  const east = open?.kind === "xlsx" ? open.east : null;
  return new Map(fonts.map((font) => {
    const [{ latin, file }] = cellFaces([font], east);
    return [font, { latin: latin && stylesOf(latin), east: file && stylesOf(file) }];
  }));
}

/**
 * Reads the fonts a file is to be drawn with (fonts.js), which are handed to
 * its engine before it opens, and answers them with `more`: to be called
 * once something may have been set in another font, it hands the engine what
 * draws that one too, told in a spreadsheet the fonts chosen since.
 */
export async function readFonts(kind, bytes, language) {
  const found = await fontsRead(kind, bytes, language), file = opens(kind, found, language);
  const first = await Promise.all(found.files.map((one) => handed(file, one).catch(() => null)));
  return { first: first.filter(Boolean), more: (control, chosen) => handNamed(control, file, chosen) };
}

/**
 * `readFonts` that doesn't wait for the fonts: answers as soon as it knows
 * which a file needs, with `all`, which they are once all are read, `soFar`,
 * those read by now (a page that waited long enough opens the file with
 * them, and hands the rest over as `all` comes), `failed`, how many of them
 * couldn't be read (a server that couldn't reach a font's maker has none of
 * it), and `more`. While they are
 * read, `progress` is told the bytes come and the bytes there are, as their
 * answers say them (each kept compressed). `language` is the screen's, whose
 * script a file is handed too.
 */
export async function readFontsAsTheyCome(kind, bytes, progress, language) {
  const found = await fontsRead(kind, bytes, language), file = opens(kind, found, language);
  const got = [];
  let failed = 0;
  const counted = progress && countBytes(progress);
  const all = Promise.all(found.files.map((one) => handed(file, one, counted).then((font) => (got.push(font), font), () => ((failed += 1), null))))
    .then((fonts) => fonts.filter(Boolean));
  return {
    all,
    soFar: () => [...got],
    failed: () => failed,
    more: (control, chosen) => handNamed(control, file, chosen),
  };
}

/** How long nothing new is written before the fonts it is set in are asked for, and how long one that couldn't be read is let be, in milliseconds. */
const WRITING_MS = 1200, AGAIN_MS = 10_000;
const failedNow = (file, one) => Date.now() - file.failed.get(one) < AGAIN_MS;
let later = 0;

/**
 * Hands an engine what draws words written since the file opened, where nothing it was handed does (fonts.js
 * filesWritten): at once a plain face, or the whole of one it has with its most used letters alone, and once the writing
 * rests, for letters of a script the file had none of, the kind the fonts they are set in are.
 */
export async function drawWritten(control, words) {
  const file = open;
  if (!file) return;
  const files = filesWritten(file.kind, words, file.had, file).filter((one) => !failedNow(file, one)), letters = lettersIn(words);
  // What is ready goes at once, before the letters are drawn.
  const ready = files.length > 0 && files.every((one) => /-Bold\./u.test(one) || (readied(file, one) && file.ready.there));
  const whole = lacking(file, letters), coming = lackedBy(file.coming?.files ?? [], letters).length > 0;
  const fresh = [...letters].filter((letter) => !file.letters.includes(letter)).join("");
  if (fresh) {
    const kinds = kindsOf(file.letters);
    file.letters += fresh;
    if (kindsOf(file.letters) !== kinds) {
      clearTimeout(later);
      later = setTimeout(() => void handNamed(control, file).catch(() => undefined), WRITING_MS);
    }
  }
  if (!files.length && !whole.length && !coming) return;
  // Blank till they come, not boxes (waiting-face.js).
  file.wait ??= waiting(control, file.kind, () => drawnAgain(control));
  const { begun, over } = file.wait, give = (work) => (begun(), tillHanded(work()));
  await Promise.all([
    ready ? tillHanded(hand(control, file, files, letters)) : files.length && give(() => hand(control, file, files, letters, over)),
    whole.length && give(() => handWhole(control, file, whole, over)),
    coming && give(() => file.coming.work.then(() => over(async () => undefined))),
  ]);
}

/**
 * Looks through a file its engine made for letters its faces lack, while it has some with the most used letters alone:
 * one the engine writes itself, as a list's number, is told by no key. Not where all of them were there before.
 */
export async function drawSaved(control, bytes) {
  const file = open, letters = file?.common.size ? await lettersOf(file.kind, bytes.slice()) : "";
  if (letters && file === open && lacking(file, letters).length) await drawWritten(control, letters);
}

/**
 * The fonts a field written since the file opened is drawn in (field-fonts.js), those joined for its words handed over
 * first; null where its text's own have all its letters. `own` and `eastAsian` are as fieldFaces takes them.
 */
export async function fieldWritten(control, words, own, eastAsian) {
  if (open?.kind !== "docx") return null;
  const faces = fieldFaces(words, { own, eastAsian, serif: open.serif }), files = joinedFiles(words).filter((one) => !open.had.has(one)), whole = lacking(open, words);
  if (files.length) await hand(control, open, files, words);
  if (whole.length) await tillHanded(handWhole(control, open, whole));
  return faces;
}

/** Has the browser read a font's files ahead of their use, kept for it. */
const ahead = (files) => files.forEach((one) => void (linksAhead() ? readAheadOnce : readThrough)(new URL(one, vendor).href));

/** Has the browser read ahead what will draw words about to be written, as an emoji's window opens: nothing is handed over yet. */
export const readForWords = (words) => open && ahead(filesWritten(open.kind, words, open.had, open));

/**
 * Reads the regular face of Hindi for a document that has none, small as it is, and has it ready to hand over: its letters
 * can't all be blank till it comes, as another script's are (waiting-face.js), and showed as boxes. Not on a line that
 * saves data or is slow.
 */
function readyHindi(file) {
  const [face] = filesWritten(file.kind, "\u0915", file.had);
  if (!face || lineIsDear()) return;
  const names = String(namesFor(face, file.named)), ready = { file: face, names, font: handed(file, face), there: false };
  file.ready = ready;
  ready.font.then(() => (ready.there = true), () => (file.ready = null));
}

/**
 * Once a file is open: a workbook has its cells' East Asian letters drawn in a face of ours, not waited for as it opens
 * (drawCells). In another, has the face its person may write in read ahead, for it to be drawn at once — that of a Korean,
 * Japanese or Chinese screen where the file is in another's letters, else the regular one of the first of these
 * languages their browser is set to. It isn't handed over: a font handed brings the view back to the caret.
 *
 * Then the whole of the faces it has with their most used letters alone, for a letter of the others to be drawn at once
 * too: read ahead for a document, and handed to a presentation, whose slides' small pictures aren't drawn again as a face
 * comes. Not on a line that saves data or is slow, where they are read as they are wanted.
 */
export function readOwnAhead() {
  if (open?.east) void tillHanded(drawCells(open.control, open, open.named));
  if (!open || open.kind === "xlsx") return;
  if (open.kind === "docx") readyHindi(open);
  const missing = (codes) => facesWrittenIn(codes).filter((one) => !open.had.has(one));
  const own = missing(open.person.slice(0, 1)), first = own.length ? own : missing(open.person).slice(0, 1);
  ahead(first.map((one) => (commonOf([one], "").length ? commonFile(one) : one)));
  const file = open, files = [...file.common];
  if (lineIsDear() || !files.length) return;
  if (file.kind === "docx") return ahead(files);
  file.coming = { files, work: tillHanded(handWhole(file.control, file, files)).finally(() => (file.coming = null)) };
}

/** Counts what responses bring and how much they say they have, telling `progress` (come, there) as it changes. */
function countBytes(progress) {
  let come = 0, there = 0;
  return {
    there: (bytes) => ((there += bytes), progress(come, there)),
    come: (bytes) => ((come += bytes), progress(come, there)),
  };
}

/**
 * Hands the engine the fonts read. A font it refuses leaves its text as it was. They are handed over together, in their
 * order: an engine answers as it draws its next frame, however much it was asked.
 */
export async function addFonts(control, fonts) {
  if (open) open.control = control;
  if (!fonts.length) return;
  await Promise.all(fonts.map((font) => handFont(control, font).catch(() => undefined)));
  if (control === globalThis.deckcraft) await drawnAgain(control).catch(() => undefined);
}

/**
 * Has the presentations draw the slide again in the fonts just handed over: they keep a slide's picture till the slide
 * or its size changes, so what was typed stayed boxes till the next letter. Its size goes off by a hair for one frame —
 * each answer comes with the next one drawn — and is what it was again. Before a file is open there is no slide.
 */
async function drawnAgain(control) {
  const { canvasScale, documents = [], ui } = await control.uiInspect();
  if (!documents.length || !canvasScale || ui?.view !== "normal") return;
  await control.request("ui.set", { zoom: canvasScale * 1.004 });
  await control.request("ui.set", { zoom: ui.zoom ?? null });
}
