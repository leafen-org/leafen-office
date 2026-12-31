// The text of the spreadsheet's PDF pages set by its cells: each block found its cell (pdf-book.js) and set in the faces
// the cell is drawn in on the screen (pdf-set.js), read here as a print needs them, with what is left to
// pdf-fonts.js: the text of no cell — a chart's, a page's head and foot — in the faces as wide as the standard fonts.
import { its } from "./cell-face.js";
import { cellsOf, readBook } from "./pdf-book.js";
import { textBlocks } from "./pdf-blocks.js";
import { settled, styleOf } from "./pdf-set.js";
import { shapeIn } from "./pdf-shaping.js";

const bare = (text) => text.replace(/\s+/gu, "");
/** Whether a letter is drawn in a Latin face where an East Asian one is put under it (cell-face.js). */
const latin = (code) => its.some(([first, last]) => code >= first && code <= last);

/** The faces as wide as the standard fonts, by the start of their names, each regular, bold, italic and both. */
const asWide = { Helvetica: "LiberationSans", Times: "LiberationSerif", Courier: "LiberationMono" };
const standInFor = (standard) => {
  const family = asWide[/^[A-Za-z]+/u.exec(standard)[0]], style = `${/Bold/u.test(standard) ? "Bold" : ""}${/Oblique|Italic/u.test(standard) ? "Italic" : ""}`;
  return family && `liberation-2.1.5/${family}-${style || "Regular"}.ttf`;
};

/** The file of a face's style among `files`: regular and bold, and the italic of each where there are four. */
const styled = (files, bold, italic) => files[(bold ? 1 : 0) + (italic && files.length > 2 ? 2 : 0)];

/** The faces a print sets text in, each read once as it is first wanted (`load`, of a file of ui/vendor), under a name of its own on the pages. */
function facesFrom(load) {
  const faces = new Map();
  return async (file) => {
    if (!faces.has(file)) {
      const at = faces.size + 1;
      faces.set(file, load(file).then((font) => font && {
        file, font, glyphs: new Map(), name: `LeafenCells${at}`, isBold: /-Bold/u.test(file), leans: /Italic\./u.test(file), kern: null,
      }));
    }
    return faces.get(file);
  };
}

/**
 * What the cells of `asks` are set in: of each a font's name, whether bold and italic, and its letters. `drawn` says a
 * font's faces on the screen (font-files.js cellsDrawnIn), and `others` are those for the letters these lack.
 */
async function kitFor(asks, face, { drawn, others }) {
  const made = new Map(), keyOf = ({ font, bold, italic }) => `${font}\n${bold}\n${italic}`;
  const files = drawn([...new Set(asks.map(({ font }) => font))]);
  const read = async (list) => (await Promise.all(list.map(async (way) => way.file && { ...way, face: await face(way.file) }))).filter((way) => way?.face);
  await Promise.all(asks.map(async (ask) => {
    const { latin: own, east } = files.get(ask.font), leans = ask.italic && own?.length > 2, only = own && east ? latin : null;
    const ways = await read([own && { file: styled(own, ask.bold, ask.italic), only, leans }, east && { file: styled(east, ask.bold) }].filter(Boolean));
    const plain = await read([own && { file: own[0], only }, east && { file: east[0] }].filter(Boolean));
    // The regular ones where those can't be read, thickened and slanted.
    if (!ways.length) ways.push(...plain);
    const has = (letter) => !letter.trim() || ways.some((way) => way.face.font.glyphOf(letter.codePointAt(0)));
    if (![...ask.letters].every(has)) ways.push(...await read(others.map((list) => ({ file: styled(list, ask.bold) }))));
    made.set(keyOf(ask), { ways, plain, letters: new Map() });
    for (const way of [...ways, ...plain]) (way.face.wanted ??= new Set(), ask.letters.forEach((letter) => way.face.wanted.add(letter)));
  }));
  const all = new Set([...made.values()].flatMap(({ ways, plain }) => [...ways, ...plain].map((way) => way.face)));
  for (const one of all) one.kern = one.font.kerning?.(one.wanted) ?? null;
  const of = (way) => made.get(keyOf(way));
  return {
    faces: [...all],
    ways: (way) => of(way).ways,
    // A letter no face of the screen's has is taken for as wide as it is high, as the browser's East Asian fonts have it.
    onScreen(way, letter) {
      const { plain, letters } = of(way), code = letter.codePointAt(0);
      if (!letters.has(letter)) {
        const has = plain.filter((one) => one.face.font.glyphOf(code)), one = has.find(({ only }) => !only || only(code)) ?? has[0];
        const glyph = one?.face.font.glyphOf(code);
        letters.set(letter, one ? { face: one.face, glyph, width: one.face.font.advance(glyph) } : { face: null, glyph: 0, width: 1000 });
      }
      return letters.get(letter);
    },
  };
}

/**
 * What pdf-fonts.js puts on `pages` (its pagesOf) for the text of their cells: by page, each block's text by where it
 * begins (`done`), and what it is set in, the collections (`used`) and the faces (`set`); and the faces for the other
 * text, by the standard font it is in (`standIns`). `control` is the engine, `asked` what it was asked to print, and
 * `tools` read a face (`load`) and say which are a font's (`drawn`) and which come after those (`others`). Text whose
 * cells aren't found — a print the engine tells otherwise of now — is left as any other.
 */
export async function setByCells(pages, control, asked, tools) {
  const face = facesFrom(tools.load), read = pages.map((page) => (page.content ? textBlocks(page.content.data, page) : null));
  const book = await readBook(control, pages.length, asked).catch(() => null);
  const found = read.map((one, index) => (one && book ? cellsOf(one, book.pages[index], book.sheets.get(book.pages[index].sheet)) : new Map()));
  // What is in a cell's fonts, by font, weight and slant: those its parts may be in, for the letters of all of it.
  const asks = new Map();
  for (const cells of found) {
    for (const [block, { style, runs }] of cells) {
      const strings = block.objects.flatMap((object) => object.strings), text = strings.map((string) => string.text).join("");
      const drawn = strings.filter((string) => string.face).map((string) => styleOf(string.face));
      for (const font of [style.font, ...(runs ?? []).map((run) => run.font).filter(Boolean)]) {
        for (const { bold, italic } of [styleOf(null, font), ...drawn]) {
          const key = `${font.name}\n${bold}\n${italic}`;
          if (!asks.has(key)) asks.set(key, { font: font.name, bold, italic, letters: new Set("0123456789.-+E,") });
          for (const letter of text) asks.get(key).letters.add(letter);
        }
      }
    }
  }
  const standards = new Set(pages.flatMap((page, index) => (read[index] ? standardsLeft(page, found[index]) : [])));
  const inks = pages.map((page) => ({ name: page.name, used: new Set(), set: new Set() }));
  const [kit, standIns] = await Promise.all([
    kitFor([...asks.values()], face, tools),
    Promise.all([...standards].map(async (standard) => [standard, await face(standInFor(standard)).catch(() => null)])).then((list) => new Map(list.filter(([, one]) => one))),
  ]);
  await shapeIn(kit.faces, pages);
  const done = await Promise.all(found.map(async (cells, index) => {
    const made = new Map();
    for (const [block, cell] of cells) {
      const text = await shownText(block, cell, control, book.pages[index].sheet);
      made.set(block.from, { to: block.to, runs: block.runs, text: settled(block, cell, { ...kit, ink: inks[index] }, { point: book.point, text }) });
    }
    return made;
  }));
  return { standIns, pages: done.map((one, index) => ({ done: one, used: inks[index].used, set: inks[index].set, left: read[index] ? runsLeft(pages[index], one) : 0 })) };
}

/** The standard fonts named on a page after its cells' text is taken out. */
function standardsLeft({ content, standard, extended }, cells) {
  let from = 0;
  const parts = [];
  for (const block of [...cells.keys()].sort((a, b) => a.from - b.from)) (parts.push(content.data.slice(from, block.from)), (from = block.to));
  const text = parts.join("") + content.data.slice(from);
  return [...new Set([...text.matchAll(/(\/[^\s/]+)\s+[\d.]+\s+Tf/gu)].map(([, name]) => standard.get(name) ?? extended.get(name)).filter(Boolean))];
}

/** Whether a page has strings in the engine's Chinese-collection font outside its cells' text. */
function runsLeft({ content, name }, done) {
  const all = content.data.split(`/${name} `).length - 1;
  let inside = 0;
  for (const [from, { to }] of done) inside += content.data.slice(from, to).split(`/${name} `).length - 1;
  return all > inside;
}

/** A cell's text as it is shown, asked of the engine where it is broken into rows and isn't what the workbook holds: a date, a number in a format; undefined where it isn't wanted. */
async function shownText(block, { style, value, row, column }, control, sheet) {
  if (!style.align.wrap || new Set(block.objects.map(({ matrix }) => matrix[5])).size < 2) return undefined;
  const drawn = bare(block.objects.flatMap(({ strings }) => strings.map((string) => string.text)).join(""));
  if (value.t === "Text" && bare(value.v) === drawn) return undefined;
  const letters = (at) => (at >= 26 ? letters(Math.floor(at / 26) - 1) : "") + String.fromCharCode(65 + (at % 26)), at = `${letters(column)}${row + 1}`;
  const read = await control.execute("sheet.read", { sheet, range: `${at}:${at}`, formatted: true }).catch(() => null), text = read?.values?.[0]?.[0];
  return typeof text === "string" && bare(text) === drawn ? text : undefined;
}
