// Sets the text of a cell on the spreadsheet's PDF pages in the faces its cell is drawn in on the screen, at their own
// widths. The engine sets it in the standard fonts, not embedded, and measures it by them: Helvetica is a tenth wider than
// the face Calibri is drawn in, so in a column fitted to its words the last letters were cut off, a number lost digits it
// has room for, and a cell on several rows had more than on the screen. What stands where is worked out again here by the
// rules the engine draws the screen by (sheet-words.js), and the block (pdf-blocks.js) written anew, in its colours, with
// the lines under and through its text along it.
import { standardWidth } from "./pdf-lines.js";
import { SLANT, boldened, decimal, piecesOf, placeOf, shown, strokeOf, widthOf } from "./pdf-pieces.js";
import { generalFit, rowsOf } from "./sheet-words.js";

/** The space between a cell's side and its text, in points and in pixels, how far a level of indent is, in points, and a printed row's height, in sizes of its font. */
const PADDING = 1.5, INDENT = 6.75, ROW = 1.2, ROOM = 4.95, WRAPS = 4.4, PIXEL = 0.75;

const bare = (text) => text.replace(/\s+/gu, "");

/** Whether text is bold and italic: as the standard font the engine set it in says (`face`), which a rule or a table may have made so, else as its cell's `font`. */
export const styleOf = (face, font) => (face ? { bold: /Bold/u.test(face), italic: /Oblique|Italic/u.test(face) } : { bold: Boolean(font.bold), italic: Boolean(font.italic) });

/** A block's letters by row, each with how it is written: `{ letter, way }`, a way for each text object. A cell formatted in part has a font for each part. */
function writtenIn(block, cell) {
  const rows = [], own = cell.style.font, parts = [];
  for (let end = 0, at = 0; at < (cell.runs?.length ?? 0); at += 1) parts.push({ end: (end += bare(cell.runs[at].text ?? "").length), font: cell.runs[at].font ?? own });
  let count = 0;
  for (const object of block.objects) {
    const text = object.strings.map((string) => string.text).join(""), [a, b, c, d, x, y] = object.matrix;
    const font = (bare(text) && parts.find((part) => count < part.end)?.font) || own;
    const face = object.strings.find((string) => string.face)?.face, lines = object.lines.map((line) => ({ ...line, by: line.y - y }));
    const way = { ...styleOf(face, font), face, font: font.name, size: object.strings[0]?.size ?? 0, fill: object.fill, lines };
    count += bare(text).length;
    const measured = object.strings.reduce((sum, string) => sum + ((string.measured[0] + string.measured[1]) / 2000) * string.size, 0), last = rows.at(-1);
    const letters = [...text].map((letter) => ({ letter, way }));
    if (last && last.turn.every((one, at) => one === [a, b, c, d][at]) && last.y === y && a === 1) (last.letters.push(...letters), (last.measured += measured));
    else rows.push({ x, y, turn: [a, b, c, d], letters, measured });
  }
  return rows;
}

/** The cell's text over again in the ways of what was drawn of it, letter by letter but for the spaces a row's end took; null where they aren't of one text. */
function rewritten(text, rows) {
  const drawn = rows.flatMap(({ letters }) => letters).filter(({ letter }) => letter.trim());
  let at = 0, way = drawn[0]?.way;
  const letters = [];
  for (const letter of text.replace(/\r\n?/gu, "\n")) {
    if (letter.trim()) {
      if (drawn[at]?.letter !== letter) return null;
      way = drawn[at].way;
      at += 1;
    }
    letters.push({ letter, way });
  }
  return at === drawn.length ? letters : null;
}

/** Letters of one way after another, in pieces of one face each: each with its way, and how wide it is in points. */
function pieced(letters, kit) {
  const pieces = [];
  for (let from = 0; from < letters.length;) {
    const { way, gap } = letters[from];
    let end = from + 1;
    if (gap === undefined) while (end < letters.length && letters[end].way === way && letters[end].gap === undefined) end += 1;
    const own = letters.slice(from, end).map(({ letter }) => letter);
    if (gap !== undefined) pieces.push({ way, gap: true, width: gap });
    else for (const piece of piecesOf(kit.ways(way), own)) pieces.push({ ...piece, own, style: way, width: (widthOf(piece) * way.size) / 1000 });
    from = end;
  }
  return pieces;
}

const widthOfAll = (pieces) => pieces.reduce((sum, { width }) => sum + width, 0);

/** Where each letter begins and ends on the screen, in points of the print, in its line of the text: in the faces drawn there, at whole pixels of the screen's. */
function onScreen(letters, kit, pixel) {
  let at = 0, before = null;
  return letters.map(({ letter, way }) => {
    if (letter === "\n") {
      [at, before] = [0, null];
      return { at: 0, end: 0 };
    }
    const { face, glyph, width } = kit.onScreen(way, letter);
    if (before?.face === face) at += ((face?.kern?.get(before.glyph * 65536 + glyph) ?? 0) * way.size) / 1000;
    const place = Math.floor(at / pixel + 0.125) * pixel, end = place + (width * way.size) / 1000;
    at += (width * way.size) / 1000;
    before = { face, glyph };
    return { at: place, end };
  });
}
const screenWidth = (letters, kit) => onScreen(letters, kit, 1e-6).at(-1)?.end ?? 0;

/** A number's digits as its cell has room for them on the screen, where the engine wrote those its own font had room for; else as they were. */
function refitted(row, cell, kit, point) {
  const { value, style, width, box, scale } = cell, had = row.letters.map(({ letter }) => letter).join(""), [{ way } = {}] = row.letters;
  if (value.t !== "Number" || style.num_fmt !== "General" || style.align.shrink || !way?.size) return row;
  const written = (room) => generalFit(value.v, Math.min(11, Math.max(1, Math.floor(room))), point) ?? generalFit(value.v, 11, point);
  if (written((box[2] - box[0] - 2 * PADDING * scale) / ((standardWidth(way.face ?? "Helvetica", [48])[0] * way.size) / 1000)) !== had) return row;
  const text = written((width - ROOM) / ((kit.onScreen(way, "0").width * way.size) / 1000 / (PIXEL * scale)));
  return text === had ? row : { ...row, letters: [...text].map((letter) => ({ letter, way })) };
}

/**
 * The part of a number's format it is written by, of those for more than nothing, less and nothing, as the characters it
 * writes: each a letter written as it is, "" for one the number gives, and `fill` where `*` says what to fill the cell
 * with. null for a format that goes by conditions.
 */
function writtenBy(format, number) {
  const parts = [[]], marks = /"([^"]*)"|\\(.)|_(.)|\*(.)|\[\$([^\]-]*)[^\]]*\]|(\[[^\]]*\])|(;)|([-+$()/: ])|./gsu;
  for (const [, quoted, escaped, room, fill, currency, brackets, next, sign] of format.matchAll(marks)) {
    if (next) parts.push([]);
    else if (brackets) {
      if (/[<>=]/u.test(brackets)) return null;
    } else if (fill !== undefined) parts.at(-1).push({ fill });
    else parts.at(-1).push(...(room !== undefined ? [" "] : [...(quoted ?? escaped ?? currency ?? sign ?? "\0")].map((one) => (one === "\0" ? "" : one))));
  }
  const own = (number < 0 ? parts[1] : number === 0 ? parts[2] : null) ?? parts[0];
  return number < 0 && parts.length === 1 ? ["-", ...own] : own;
}

/**
 * A number whose format fills its cell (`*` and what with) with what is before the filling at the cell's start and the
 * rest at its end, `room` apart, as on the screen: the engine's print has a space in its stead. The letters as they were
 * where they aren't what the format says.
 */
function filled(letters, cell, kit, room) {
  const { value, style } = cell, by = value.t === "Number" && style.num_fmt.includes("*") ? writtenBy(style.num_fmt, value.v) : null, at = by?.findIndex((one) => one.fill !== undefined) ?? -1;
  if (at < 0) return letters;
  // Where the filling is, counted from the side of it that is written as it is.
  const [before, after] = [by.slice(0, at), by.slice(at + 1)], from = !before.includes("") ? at : !after.includes("") ? letters.length - after.length - 1 : -1;
  const said = (own, start) => own.every((one, index) => one === "" || letters[start + index]?.letter === one);
  if (letters[from]?.letter !== " " || (!before.includes("") ? !said(before, 0) : !said(after, from + 1))) return letters;
  const [first, last, one] = [letters.slice(0, from), letters.slice(from + 1), { ...letters[from], letter: by[at].fill }], wide = (own) => widthOfAll(pieced(own, kit));
  const left = room - wide(first) - wide(last), times = one.letter === " " ? 0 : Math.max(0, Math.floor(left / wide([one]) + 1e-6));
  return left <= 0 ? letters : [...first, ...Array.from({ length: times }, () => one), { way: one.way, gap: left - times * wide([one]) }, ...last];
}

/** The operators that show pieces from (x, y), turned as `turn` says, `narrow` of their width, with the lines drawn along them after. */
function operatorsOf(pieces, { x, y, turn: [a, b, c, d] }, narrow, kit) {
  const parts = [];
  let at = 0, fill = null, open = false, matrix = "";
  const close = () => {
    if (open) parts.push("ET");
    [open, matrix] = [false, ""];
  };
  for (const piece of pieces) {
    const wide = piece.width * narrow;
    if (piece.gap) {
      [at, matrix] = [at + wide, ""];
      continue;
    }
    const { style, own, face } = piece;
    if (style.fill && style.fill !== fill) {
      close();
      parts.push(style.fill);
      fill = style.fill;
    }
    if (!open) parts.push("BT");
    open = true;
    // A piece in a face with no slant of its own leans; the next goes on from it, in its own matrix.
    const lean = style.italic && !piece.way?.leans ? SLANT : 0, made = [a * narrow, b * narrow, c + lean * a, d + lean * b].map(decimal).join(" ");
    if (made !== matrix) parts.push(`${made} ${decimal(x + at * a)} ${decimal(y + at * b)} Tm`);
    matrix = made;
    const stroke = style.bold && !face?.isBold && fill ? strokeOf(fill.split(" ").at(-1), fill.split(" ").slice(0, -1).map((word) => ({ word }))) : null;
    parts.push(shown(piece, decimal(style.size), { ...kit.ink, where: face ? null : placeOf(piece.letters, own, true), outline: stroke ? boldened(stroke, style.size) : undefined }));
    at += wide;
  }
  close();
  // Each part's lines, along what is written so, a row's own spaces with it.
  let from = 0;
  for (let index = 0; index < pieces.length;) {
    const way = pieces[index].style ?? pieces[index].way;
    let end = index, wide = 0;
    while (end < pieces.length && (pieces[end].style ?? pieces[end].way) === way) wide += pieces[(end += 1) - 1].width * narrow;
    if (a === 1) {
      for (const { colour, width, dashes, by } of way.lines) {
        parts.push([colour, width && `${width} w`, dashes && `${dashes} d`, `${decimal(x + from)} ${decimal(y + by)} m ${decimal(x + from + wide)} ${decimal(y + by)} l S`].filter(Boolean).join("\n"));
      }
    }
    from += wide;
    index = end;
  }
  return parts;
}

/** Where a row begins that is `width` wide now: at its cell's start, end or middle; a number with no room for all of it at its start, cut at its end. */
function begins(row, width, { box: [left, , right], kind, style, scale }) {
  const pad = PADDING * scale, indent = (style.align.indent ?? 0) * INDENT * scale, cut = kind !== "left" && Math.abs(row.x - left - pad) < 0.02 && width > right - left - 2 * pad;
  if (kind === "left" || cut) return row.x;
  return kind === "right" ? right - pad - indent - width : (left + right - width) / 2;
}

/** Where a row that is turned begins: at its start, or where a quarter turn left it at its cell's other side or its middle, as far along as it is narrower. */
function turned(row, width, { box: [, bottom, , top], scale }) {
  const [, b] = row.turn, pad = PADDING * scale;
  if (Math.abs(b) !== 1) return row;
  const first = b > 0 ? bottom + pad : top - pad, last = b > 0 ? top - pad : bottom + pad;
  if (Math.abs(row.y - first) < 0.1) return row;
  return { ...row, y: row.y + b * (row.measured - width) * (Math.abs(row.y + b * row.measured - last) < 0.1 ? 1 : 0.5) };
}

/**
 * A block's text set anew, for what stands between its clip and its end. `kit` has the faces (pdf-kit.js), and `text` is
 * the cell's as it is shown, where it is broken into rows and the workbook holds it otherwise.
 */
export function settled(block, cell, kit, { point, text }) {
  const { box, style, scale, width } = cell, { align } = style, pad = PADDING * scale, indent = (align.indent ?? 0) * INDENT * scale;
  let rows = writtenIn(block, cell);
  const upright = rows.every(({ turn }) => turn.join() === "1,0,0,1") && !align.rotation;
  if (upright && rows.length === 1) rows = [refitted(rows[0], cell, kit, point)];
  const said = text ?? (cell.value.t === "Text" ? cell.value.v : null), letters = upright && align.wrap && said !== null ? rewritten(said, rows) : null;
  if (letters) {
    const pixel = (PIXEL * scale) / (globalThis.devicePixelRatio || 1), places = onScreen(letters, kit, pixel);
    const broken = rowsOf(letters.map(({ letter }) => letter), (width - WRAPS) * PIXEL * scale - indent, places);
    const height = ROW * style.font.size * scale, first = rows[0].y, last = rows.at(-1).y, had = Math.round((first - last) / height) + 1;
    // The rows stand at the cell's top, bottom or middle, as they did.
    const from = align.v === "Top" ? first : align.v === "Bottom" ? last + (broken.length - 1) * height : first + ((broken.length - had) * height) / 2;
    rows = broken.map(([start, end], at) => {
      while (end > start && /\s/u.test(letters[end - 1].letter)) end -= 1;
      return { x: cell.kind === "left" ? rows[0].x : NaN, y: from - at * height, turn: [1, 0, 0, 1], letters: letters.slice(start, end), measured: NaN };
    });
  }
  const parts = [];
  for (const row of rows) {
    if (!row.letters.length) continue;
    const room = box[2] - box[0] - 2 * pad - indent, own = upright && !align.wrap ? filled(row.letters, cell, kit, room) : row.letters, pieces = pieced(own, kit), wide = widthOfAll(pieces);
    if (!upright) {
      parts.push(...operatorsOf(pieces, align.rotation === 255 ? { ...row, x: row.x + (row.measured - wide) / 2 } : turned(row, wide, cell), 1, kit));
      continue;
    }
    // Bold and italic letters are a little wider than the plain ones the screen thickens and slants. They stay in their
    // cell where they do there; where they run on over the empty cells beside it, or are cut, they go as far as those
    // leave room for, or as they do there.
    const there = own === row.letters ? screenWidth(row.letters, kit) : 0;
    const [from, to] = [Math.min(block.clip[0], box[0]), Math.max(block.clip[2], box[2])], middle = (box[0] + box[2]) / 2;
    const beside = { left: to - box[0], right: box[2] - from, center: 2 * Math.min(middle - from, to - middle) }[cell.kind] - 2 * pad - indent;
    const most = there <= room + 0.01 ? room : Math.max(beside, there), narrow = wide > most + 0.01 ? most / wide : 1;
    parts.push(...operatorsOf(pieces, { ...row, x: begins(row, wide * narrow, cell) }, narrow, kit));
  }
  return parts.join("\n");
}
