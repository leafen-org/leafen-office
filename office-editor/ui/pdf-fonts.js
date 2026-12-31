// Gives the text in a PDF the spreadsheet engine prints or exports fonts that
// have its letters. The engine sets every character its standard fonts lack
// in one font it doesn't embed: a Type0 font of the Adobe-GB1 (Chinese)
// collection, addressed through the UniGB-UTF16-H map, every letter a full em
// wide — so a viewer drew none of the Hangul ("1분기" printed as "1"),
// dropped the kanji and traditional characters outside the simplified set,
// and spaced Cyrillic and Greek a full em apart.
//
// Handed fonts (withEmbeddedLetters — Noto Sans KR, the font the word
// processor and the presentations embed, then Noto Sans, Noto Sans Thai and
// Noto Sans Devanagari for the letters it lacks), each letter of the Chinese
// font's runs is set in the first of them that has it — the part of that
// font the text draws, embedded (pdf-embed.js) — at the font's own width; a
// word of Latin, Greek or Cyrillic letters stays in one font, the first that
// has every letter of it. A line that comes out narrower keeps its place in
// its cell, its underline and strikethrough going with its text
// (pdf-lines.js). Letters are set one after another as the fonts draw them
// on their own, but Devanagari and Thai, whose letters change shape, order
// and place by their neighbours, as the font's rules set them
// (pdf-shaping.js). The letters
// none has, and every letter without the fonts (withLetterFonts), are set in
// the collection of their run's language, through a UTF-16 map and not
// embedded (the viewer draws them with a font of the computer's for that
// language): a run with Hangul in Adobe-Korea1 (Hangul, hanja, kana and the
// Korean symbols), else a run with kana in Adobe-Japan1, as is a Japanese
// kanji the fonts lack. Other runs keep the Chinese font, whose collection
// has the simplified characters the other two lack. Each is full-width at
// the same advance, so that text keeps the engine's layout. Letters of
// scripts neither a font nor such a collection has stay as the engine left
// them, unprinted.
//
// The engine sets those letters in one face, a bold or italic cell's too.
// Where a run is bold (pdf-cells.js), its letters are set in the bold faces
// handed with the fonts, and those without one drawn bold: filled and
// outlined in their colour, a thirtieth of the size wide. Where it is
// italic, its letters are slanted as the engine's oblique faces are, 12°,
// by a text matrix of their own from where the run starts — read from the
// line's start and the widths of what comes before it on the line, so a run
// after a letter of unknown width stays upright.
//
// The fix is an update appended to the file, as PDF allows: the new fonts,
// and each page whose text changed with its content stream and its fonts
// written again. The engine's file is left as it is when it isn't one this
// knows — no such font, a cross-reference stream, a compressed page.

import { standardText, stringBytes } from "./pdf-blocks.js";
import { cellBlocks } from "./pdf-cells.js";
import { allFaces, embeddedObjects, facesOf, subsetOf } from "./pdf-embed.js";
import { byteText, codeUnits, contentTokens, pageOrder, readObject, readTable } from "./pdf-file.js";
import { givenWidth, lineAlong, lineShift, literalBytes, standardWidth } from "./pdf-lines.js";
import { SLANT, boldened, collections, decimal, piecesOf, placeOf, shown, strokeOf, widthOf } from "./pdf-pieces.js";
import { shapeIn } from "./pdf-shaping.js";

/**
 * The content stream of a page (pagesOf) with each `<hex> Tj` in the
 * engine's font `name` set in the embedded font or the collection of its
 * language, the font set back after it, each line that came out narrower kept
 * in its place in its cell with the underline and strikethrough drawn along
 * it, and what it used; null when nothing changed. Literal strings are
 * skipped whole, so what they hold is never read as an operator. `faces`
 * (pdf-embed.js facesOf) collect the embedded fonts' glyphs, and their bold
 * faces'. `styles` says, run by run, which are bold and which italic
 * (pdf-cells.js cellBlocks counts them); a bold one's letters are set in the
 * bold faces, and those without one drawn bold, within the `q` they stand in
 * (which sets the outline back after it); an italic one's are slanted where
 * the line says where it starts. With `cells` (pdf-kit.js), the blocks set by
 * their cells are put in as they are (`done`), the other text in the standard
 * fonts is set in the faces as wide as them (`standIns`), and only the fonts
 * something is still set in are named (`kept`, where they are the engine's).
 */
function setRuns({ content: { data: content }, name, standard, extended, given }, faces, styles, cells) {
  const edits = [], used = new Set(), operands = [], saved = [], set = new Set(), kept = new Set();
  let font = "", size = "", rectangle = null, clip = null, line = null, outlined = false, slanted = false;
  let fill = "0 G", run = -1, ended = [], segment = null, group = null;
  // Where the blocks are set by their cells each string names its own font: the engine's naming of it goes, and what is set as it was is given it.
  const back = (own) => (cells ? "" : `\n${own} ${size} Tf`);
  const keeps = (at, own) => {
    if (!cells) return;
    kept.add(own);
    edits.push([at, at, `${own} ${size} Tf\n`]);
  };
  // A printed line: its text objects — one, or one for each run of a cell formatted in part, each where the one
  // before it ends — moved as one, each as much further as those before it came out narrower.
  const endGroup = () => {
    if (!group) return;
    const { pieces, end } = group, first = pieces[0];
    const whole = lineShift({ x: first.x, clip: first.clip, measured: end.map((x) => x - first.x), narrower: pieces.reduce((sum, one) => sum + one.narrower, 0) });
    let before = 0;
    for (const piece of pieces) {
      piece.shift = whole - before;
      before += piece.narrower;
      if (piece.shift) edits.push([piece.at, piece.at + piece.word.length, decimal(piece.x + piece.shift)]);
      // Each italic run in a matrix of its own, slanted from where it starts, and the line's back after it.
      for (const { before: at, after, from: [least, most], width } of piece.slants) {
        if (most - least > 0.01) continue;
        const x = piece.x + piece.shift + least;
        edits.push([at, at, `1 0 ${decimal(SLANT)} 1 ${decimal(x)} ${piece.y} Tm\n`], [after, after, `\n1 0 0 1 ${decimal(x + width)} ${piece.y} Tm`]);
        slanted = true;
      }
    }
    // The underlines and strikethroughs drawn after its text objects, now that they know where those are set.
    for (const settle of group.drawn) settle();
    group = null;
  };
  const endLine = () => {
    if (line && !line.unknown) {
      const joins = group && group.clip === line.clip && group.y === line.y && line.x >= group.end[0] - 0.05 && line.x <= group.end[1] + 0.05;
      if (!joins) endGroup();
      group ??= { clip: line.clip, y: line.y, pieces: [], end: [line.x, line.x], drawn: [] };
      group.pieces.push(line);
      group.end = [line.x + line.measured[0], line.x + line.measured[1]];
      // The lines the text object drew, for the underline and strikethrough drawn after it.
      ended.push(line);
    }
    line = null;
  };
  const token = contentTokens();
  for (let found = token.exec(content); found; found = token.exec(content)) {
    const word = found[0], own = cells?.done.get(found.index);
    if (own) {
      edits.push([found.index, own.to, `\n${own.text}\n`]);
      run += own.runs;
      token.lastIndex = own.to;
      continue;
    }
    if (/^\s/u.test(word) || word.startsWith("%")) continue;
    const numbers = word === "re" || word === "Tm" ? operands.map((operand) => Number(operand.word)) : [];
    // A straight line being drawn: its `m`, then its one `l` before its `S`.
    const drawn = segment;
    if (/^[A-Za-z]/u.test(word) && word !== "l") segment = null;
    if (word === "q" || word === "Q") {
      endGroup();
      ended = [];
    }
    if (word === "q") saved.push([clip, fill]);
    else if (word === "Q") [clip, fill] = saved.length ? saved.pop() : [null, null];
    else if (word === "re" && numbers.length === 4) rectangle = [Math.min(numbers[0], numbers[0] + numbers[2]), Math.max(numbers[0], numbers[0] + numbers[2])];
    else if (word === "W" || word === "W*") clip = rectangle;
    else if (/^(rg|g|k|sc|scn|cs)$/u.test(word)) fill = strokeOf(word, operands);
    else if (word === "BT" || word === "ET") {
      endLine();
      if (word === "BT") ended = [];
    } else if (word === "m" && operands.length >= 2) segment = { from: operands.slice(-2) };
    else if (word === "l") segment = segment && !segment.to && operands.length >= 2 ? { ...segment, to: operands.slice(-2) } : null;
    else if (word === "S" && drawn?.to && ended.length) {
      // An underline or strikethrough of the text before it: its ends where that text is set now, once its line is.
      const lines = ended, ends = [drawn.from, drawn.to].map((end) => end.map((operand) => Number(operand.word)));
      const settle = () => {
        const along = lineAlong(lines.filter((one) => one.shift || one.narrower), ...ends);
        [drawn.from[0], drawn.to[0]].forEach((operand, index) => {
          if (along && along[index] !== Number(operand.word)) edits.push([operand.at, operand.at + operand.word.length, decimal(along[index])]);
        });
      };
      if (group) group.drawn.push(settle);
      else settle();
    } else if (word === "Tf" && operands.length >= 2) {
      font = operands.at(-2).word;
      size = operands.at(-1).word;
      if (cells) edits.push([operands.at(-2).at, found.index + word.length, ""]);
    } else if (word === "Tm") {
      endLine();
      const [a, b, c, d] = numbers.slice(-6);
      line = numbers.length === 6 && a === 1 && b === 0 && c === 0 && d === 1
        ? { x: numbers[4], y: operands[5].word, size: Number(size), at: operands[4].at, word: operands[4].word, clip, measured: [0, 0], narrower: 0, slants: [] }
        : { unknown: true, measured: [0, 0], narrower: 0 };
    } else if (/^(Td|TD|T\*|TJ|'|"|Tc|Tw|Tz|TL|Ts)$/u.test(word)) {
      if (line) line.unknown = true;
    } else if (word === "Tj" && operands.length >= 1) {
      const string = operands.at(-1), points = Number(size);
      const hex = string.word.startsWith("<") && !string.word.startsWith("<<");
      if (font === `/${name}` && hex) {
        run += 1;
        // A bold run: its faces, and how its letters outside a bold face are drawn bold, inside a `q` whose colour is known.
        const bold = Boolean(styles?.[run]?.bold);
        const outline = bold && saved.length && fill ? boldened(fill, points) : ["", ""];
        const letters = [...String.fromCharCode(...codeUnits(string.word.slice(1, -1)))];
        const pieces = faces ? piecesOf(faces.map((face) => ({ face: bold && face.bold ? face.bold : face })), letters) : [{ letters, glyphs: null }];
        // Where the run starts on the line as it is set now: what the engine measured before it, less what came out narrower.
        const start = line && !line.unknown ? { from: line.measured.map((width) => width - line.narrower), narrower: line.narrower } : null;
        if (line) line.measured = line.measured.map((width) => width + letters.length * points);
        const end = found.index + word.length;
        if (pieces.length === 1 && !pieces[0].glyphs) {
          const where = placeOf(letters, letters, faces);
          if (!where) keeps(string.at, font);
          if (where || outline[0]) {
            edits.push([string.at, string.at, `${where ? `/${where.name} ${size} Tf\n` : ""}${outline[0]}`], [end, end, `${outline[1]}${where ? back(font) : ""}`]);
            if (where) used.add(where);
            outlined ||= Boolean(outline[0]);
          }
        } else {
          // The letters a font has in it, the others where they would go without the fonts.
          const pieceSet = pieces.map((piece) => {
            const where = piece.glyphs ? null : placeOf(piece.letters, letters, faces);
            if (!piece.glyphs && !where) kept.add(font);
            if (line) line.narrower += ((piece.letters.length * 1000 - widthOf(piece)) * points) / 1000;
            return shown(piece, size, { name, where, outline, used, set });
          });
          edits.push([string.at, end, `${pieceSet.join("\n")}${back(font)}`]);
          outlined ||= Boolean(outline[0]);
        }
        if (start && styles?.[run]?.italic) {
          line.slants.push({ before: string.at, after: end, from: start.from, width: letters * points - (line.narrower - start.narrower) });
        }
      } else if (line && (standard.has(font) || given?.has(font))) {
        const codes = hex ? (string.word.slice(1, -1).replace(/\s+/gu, "").match(/../gu) ?? []).map((pair) => Number.parseInt(pair, 16))
          : literalBytes(string.word.slice(1, -1));
        const [least, most] = given?.has(font) ? givenWidth(given.get(font), codes) : standardWidth(standard.get(font), codes);
        line.measured = [line.measured[0] + (least * points) / 1000, line.measured[1] + (most * points) / 1000];
      } else if (line) line.unknown = true;
      if (cells && font !== `/${name}`) {
        // In the face as wide as the standard font it is in, where that is handed and has it all.
        const face = cells.standIns.get(standard.get(font) ?? extended.get(font));
        const pieces = face ? piecesOf([{ face }], [...standardText(stringBytes(string.word), !standard.has(font))]) : [];
        if (pieces.length === 1 && pieces[0].glyphs) edits.push([string.at, found.index + word.length, shown(pieces[0], size, { plain: true, set })]);
        else keeps(string.at, font);
      }
    }
    if (/^[A-Za-z'"*]/u.test(word) && !/^(true|false|null)$/u.test(word)) operands.length = 0;
    else operands.push({ word, at: found.index });
  }
  endLine();
  endGroup();
  if (!cells && !used.size && !set.size && !outlined && !slanted) return null;
  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const parts = [];
  let from = 0;
  for (const [start, end, text] of edits) {
    parts.push(content.slice(from, start), text);
    from = end;
  }
  parts.push(content.slice(from));
  return { content: parts.join(""), used, faces: set, kept };
}

/** A collection's font: its Type0 font, descendant font and descriptor, as objects from `number` on. */
function fontObjects({ base, map, ordering, supplement }, number) {
  return [
    [number, `<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /${map} /DescendantFonts [${number + 1} 0 R] >>`],
    [number + 1, `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (${ordering}) /Supplement ${supplement} >> /FontDescriptor ${number + 2} 0 R /DW 1000 >>`],
    [number + 2, `<< /Type /FontDescriptor /FontName /${base} /Flags 4 /FontBBox [-200 -200 1200 1000] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 93 >>`],
  ];
}

/**
 * The PDF with its Korean and Japanese text in collections that have it, or
 * as it was where it has none of the engine's Chinese-collection text or
 * isn't a file this reads.
 */
export function withLetterFonts(bytes) {
  try {
    const pages = pagesOf(bytes), planned = pages && plan(pages, null, null);
    return planned ? written(planned, null) : bytes;
  } catch {
    return bytes;
  }
}

/**
 * The PDF with the text `fonts` (cff-font.js readFont; one, or several in the
 * order a letter looks for itself in them) have set in them, embedded, and
 * the rest as withLetterFonts sets it; that alone where no font can be used.
 * `weigh`, given each page's cells (pdf-cells.js cellBlocks), may answer
 * which runs are bold or italic and the fonts' bold faces: `{ styles, bold }`,
 * `bold` one face or one for each font in the same order, null where one
 * can't be had. `byCells`, given the pages, may set the text of their cells
 * itself (pdf-kit.js setByCells): `fonts`, a function that reads them, is then
 * called only where a page has other text for them.
 */
export async function withEmbeddedLetters(bytes, fonts, weigh = null, byCells = null) {
  try {
    const pages = pagesOf(bytes);
    if (!pages) return bytes;
    const cells = byCells ? await byCells(pages.pages).catch(() => null) : null, left = (index) => !cells || cells.pages[index].left;
    const list = typeof fonts !== "function" ? [fonts].flat() : pages.pages.some((page, index) => page.content && left(index)) ? await fonts() : [];
    if (!list[0] && !cells) return withLetterFonts(bytes);
    const blocks = () => pages.pages.map((page, index) => {
      if (!page.content || !left(index)) return { blocks: [], styles: [] };
      const read = cellBlocks(page.content.data, page.name, page.standard, page.extended);
      if (!cells) return read;
      // What is set by its cell has its style already.
      const isDone = ({ from }) => cells.pages[index].done.has(from);
      for (const run of read.blocks.filter(isDone).flatMap(({ runs }) => runs)) read.styles[run] ??= { bold: false, italic: false };
      return { ...read, blocks: read.blocks.filter((block) => !isDone(block)) };
    });
    const weighed = weigh && list[0] ? await Promise.resolve().then(() => weigh(blocks())).catch(() => null) : null;
    const bolds = [weighed?.bold ?? null].flat();
    const faces = facesOf(...[list, bolds].map((given) => given.filter((_, index) => list[index])));
    await shapeIn(faces, pages.pages);
    const planned = plan(pages, faces.length ? faces : null, weighed, cells);
    if (!planned) return bytes;
    const streams = new Map();
    for (const face of planned.faces) streams.set(face, await subsetOf(face));
    return written(planned, streams);
  } catch {
    return withLetterFonts(bytes);
  }
}

/**
 * The file's parts a change needs, and its pages in the order they print:
 * each with its Chinese-collection font's name, its standard fonts and its
 * content where it has text this can change; null where the file has no
 * such font or isn't one this reads.
 */
function pagesOf(bytes) {
  const text = byteText(bytes);
  if (!text.includes("/UniGB-UTF16-H")) return null;
  const last = /startxref\s+(\d+)\s+%%EOF\s*$/u.exec(text);
  if (!last) return null;
  const table = readTable(text, Number(last[1]));
  if (!table) return null;
  const size = Number(/\/Size\s+(\d+)/u.exec(table.trailer)?.[1]);
  const root = /\/Root\s+\d+\s+\d+\s+R/u.exec(table.trailer)?.[0];
  if (!size || !root) return null;
  // The engine's Chinese-collection fonts, its standard ones, and the widths of the simple fonts it gives them of
  // (its Helvetica for the letters outside the standard encoding), by object number.
  const chinese = new Set(), standards = new Map(), extended = new Map(), widths = new Map();
  for (const [number] of table.offsets) {
    const object = readObject(text, table.offsets, number);
    if (!object || object.dictionary || !/\/Type\s*\/Font\b/u.test(object.body)) continue;
    if (/\/Subtype\s*\/Type0\b/u.test(object.body) && /\/Encoding\s*\/UniGB-UTF16-H\b/u.test(object.body)) chinese.add(number);
    const standard = /\/BaseFont\s*\/((?:Helvetica|Times|Courier)[-A-Za-z]*)/u.exec(object.body);
    if (standard && /\/Subtype\s*\/Type1\b/u.test(object.body) && !/\/FontDescriptor\b/u.test(object.body)) standards.set(number, standard[1]);
    // Its Latin Extended-A letters (ā, ă, ő …), set in the same standard face by a /Differences from 128.
    else if (standard && /\/Subtype\s*\/Type1\b/u.test(object.body) && /\/Differences\s*\[\s*128\s*\/Amacron\b/u.test(object.body)) extended.set(number, standard[1]);
    const first = /\/Subtype\s*\/(?:Type1|TrueType)\b/u.test(object.body) && /\/FirstChar\s+(\d+)/u.exec(object.body);
    const list = first && /\/Widths\s*\[([^\]]*)\]/u.exec(object.body);
    if (list) widths.set(number, { first: Number(first[1]), widths: list[1].trim().split(/\s+/u).map(Number) });
  }
  if (!chinese.size) return null;
  const order = pageOrder(text, table.offsets, table.trailer);
  const pages = (order.length ? order : [...table.offsets.keys()]).map((number) => {
    const page = readObject(text, table.offsets, number);
    if (!page || page.dictionary || !/\/Type\s*\/Page\b/u.test(page.body)) return null;
    const fonts = /\/Font\s*<<([^<>]*)>>/u.exec(page.body);
    const contents = /\/Contents\s+(\d+)\s+0\s+R/u.exec(page.body);
    if (!fonts || !contents) return { number };
    const entries = [...fonts[1].matchAll(/\/([^\s/<>()[\]{}%]+)\s+(\d+)\s+0\s+R/gu)];
    const name = entries.find((entry) => chinese.has(Number(entry[2])))?.[1];
    if (!name) return { number };
    const byName = (from) => new Map(entries.filter((entry) => from.has(Number(entry[2]))).map((entry) => [`/${entry[1]}`, from.get(Number(entry[2]))]));
    const content = readObject(text, table.offsets, Number(contents[1]));
    if (!content?.dictionary || content.data === null || /\/Filter\b/u.test(content.dictionary)) return { number };
    return { number, page, fonts, name, standard: byName(standards), extended: byName(extended), given: byName(widths), contents: Number(contents[1]), content };
  }).filter(Boolean);
  return { bytes, text, last: last[1], table, size, root, pages };
}

/**
 * What changes: each page's new content and fonts, and the fonts they use;
 * `faces` as pdf-embed.js facesOf makes them, `weighed` as
 * withEmbeddedLetters' `weigh` answers and `cells` as its `byCells`.
 */
function plan({ pages: all, ...file }, faces, weighed, cells = null) {
  const written = [], used = new Set(), pages = [], embedded = new Set(allFaces(faces ?? []));
  all.forEach((one, index) => {
    const { number, page, fonts, contents, content } = one;
    if (!content) return;
    const own = cells?.pages[index], changed = setRuns(one, faces, weighed?.styles?.[index] ?? null, own ? { done: own.done, standIns: cells.standIns } : null);
    if (!changed) return;
    const theirs = new Set([...changed.used, ...(own?.used ?? [])]), set = new Set([...changed.faces, ...(own?.set ?? [])]);
    for (const collection of theirs) used.add(collection);
    for (const face of set) embedded.add(face);
    const dictionary = content.dictionary.replace(/\/Length\s+\d+/u, `/Length ${changed.content.length}`);
    written.push([contents, `${dictionary}\nstream\n${changed.content}\nendstream`]);
    // A page whose text is set by its cells names no font nothing on it is set in: one not embedded was told of as used.
    const named = own ? [...fonts[1].matchAll(/(\/[^\s/<>()[\]{}%]+)\s+\d+\s+0\s+R/gu)].filter(([, name]) => changed.kept.has(name)).map(([entry]) => `${entry} `).join("") : fonts[1];
    pages.push({ number, page, fonts: [fonts[0], named], used: theirs, faces: set });
  });
  if (!written.length) return null;
  return { ...file, written, used, pages, faces: [...embedded].filter((face) => face.glyphs.size) };
}

/** The file with the update after it: the objects, a table of where each starts, and a trailer pointing at the table before. */
function written({ bytes, text, last, table, size, root, written: objects, used, pages, faces }, streams) {
  const all = [...objects];
  // Each font used takes new objects, numbered on from the file's.
  const numbers = new Map(collections.filter((collection) => used.has(collection)).map((collection, index) => [collection, size + index * 3]));
  // Then the embedded faces that set glyphs, five each.
  const embedded = new Map((faces ?? []).filter((face) => streams?.get(face)).map((face, index) => [face, size + numbers.size * 3 + index * 5]));
  for (const { number, page, fonts, used: theirs, faces: set } of pages) {
    let added = [...theirs].map((collection) => `/${collection.name} ${numbers.get(collection)} 0 R `).join("");
    for (const [face, at] of embedded) if (set?.has(face)) added += `/${face.name} ${at} 0 R `;
    all.push([number, page.body.replace(fonts[0], `/Font <<${fonts[1]}${added}>>`)]);
  }
  for (const [collection, number] of numbers) all.push(...fontObjects(collection.font, number));
  for (const [face, at] of embedded) all.push(...embeddedObjects(face, streams.get(face), at));
  all.sort((a, b) => a[0] - b[0]);
  let update = text.endsWith("\n") ? "" : "\n";
  const at = new Map();
  for (const [number, body] of all) {
    at.set(number, text.length + update.length);
    update += `${number} 0 obj\n${body}\nendobj\n`;
  }
  const xref = text.length + update.length;
  update += "xref\n";
  for (let index = 0; index < all.length;) {
    let end = index + 1;
    while (end < all.length && all[end][0] === all[end - 1][0] + 1) end += 1;
    update += `${all[index][0]} ${end - index}\n`;
    for (; index < end; index += 1) update += `${String(at.get(all[index][0])).padStart(10, "0")} 00000 n \n`;
  }
  const kept = ["/Info", "/ID"].map((key) => new RegExp(`\\${key}\\s+(\\d+\\s+\\d+\\s+R|\\[[^\\]]*\\])`, "u").exec(table.trailer)?.[0]).filter(Boolean);
  update += `trailer\n<< /Size ${size + numbers.size * 3 + embedded.size * 5} ${root} ${kept.join(" ")} /Prev ${last} >>\nstartxref\n${xref}\n%%EOF\n`;
  const out = new Uint8Array(bytes.length + update.length);
  out.set(bytes);
  for (let index = 0; index < update.length; index += 1) out[bytes.length + index] = update.charCodeAt(index);
  return out;
}
