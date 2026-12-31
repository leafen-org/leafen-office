// A face for a spreadsheet's cells: a font's own letters and numbers, and Hangul, kana and Chinese characters, in one.
// The spreadsheet's engine draws a cell in the one face it was handed under its font's name (fonts.js sheetNames), and
// what that hasn't it has the browser draw in the computer's own font: Hangul in Arial or Calibri came out bold on a
// Mac, bold or not, and wider than it is read in. The face is an East Asian one, of CFF outlines, with the letters of
// the Latin one put over its own: at its size, kerned as they were (kerning.js), on that one's lines.
import { flattened, readCmap, readDict, readFont, readIndex, readTables, writeIndex } from "./cff-font.js";
import { fontOf, glyphsOf, lettersOf, named, tablesOf } from "./joined-font.js";
import { kerningOf, kernTable } from "./kerning.js";

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The letters that are the Latin face's where it has them, the most written first: those of Europe, and the marks and signs among them. */
export const its = [[0x20, 0x7E], [0xA0, 0x17F], [0x2010, 0x2044], [0x20A0, 0x20BF], [0x2116, 0x2122], [0x370, 0x3FF], [0x400, 0x45F], [0x1E00, 0x1EFF], [0x180, 0x24F], [0x2B0, 0x2FF], [0x460, 0x52F]];
/** Those of them kerned: English's and western Europe's, and the quotation marks. */
const kerned = (code) => code < 0x180 || (code >= 0x2018 && code <= 0x201E);

/** A number as an outline of CFF's says it. */
export const said = (number) => (number >= -107 && number <= 107 ? [number + 139] : [28, (number >> 8) & 0xFF, number & 0xFF]);

/** A TrueType outline as CFF has one, `scale` as large: its curves of one point between two as ones of two. */
function drawn(contours, scale) {
  const bytes = [];
  let x = 0, y = 0;
  const to = (...points) => {
    for (const point of points) {
      const [right, up] = [Math.round(point.x * scale), Math.round(point.y * scale)];
      bytes.push(...said(right - x), ...said(up - y));
      [x, y] = [right, up];
    }
  };
  const middle = (one, other, share = 0.5) => ({ x: one.x + (other.x - one.x) * share, y: one.y + (other.y - one.y) * share });
  for (const points of contours) {
    if (points.length < 2) continue;
    const at = points.findIndex(({ on }) => on), around = at < 0 ? points : [...points.slice(at), ...points.slice(0, at)];
    const start = at < 0 ? middle(points.at(-1), points[0]) : around.shift();
    to(start);
    bytes.push(21); // rmoveto
    let from = start, bend = null;
    const curve = (end) => (to(middle(from, bend, 2 / 3), middle(end, bend, 2 / 3), end), bytes.push(8)); // rrcurveto
    for (const point of [...around, { ...start, on: 1 }]) {
      if (!point.on) {
        if (bend) (curve(middle(bend, point)), from = middle(bend, point));
        bend = point;
        continue;
      }
      if (bend) curve(point);
      else (to(point), bytes.push(5)); // rlineto
      [from, bend] = [point, null];
    }
  }
  return Uint8Array.from([...bytes, 14]); // endchar
}

/** A Latin face, read: its letters' glyphs, each one's outline and width at 1000 to the em, and its lines. */
export function latinOf(bytes) {
  const cff = readFont(bytes), tables = cff ? readTables(bytes) : tablesOf(bytes), glyphs = cff ? null : glyphsOf(tables);
  const scale = 1000 / viewOf(tables.get("head")).getUint16(18);
  return {
    tables, scale, letters: cff ? readCmap(tables.get("cmap")) : lettersOf(tables.get("cmap")),
    outline: cff ? (glyph) => flattened(cff, glyph) : (glyph) => drawn(glyphs.outline(glyph), scale),
    width: cff ? cff.advance : (glyph) => Math.round(glyphs.width(glyph) * scale),
  };
}

/** Moves a place some of its bytes name, which are a number written in five, by so many. */
function moved(cff, end, by) {
  if (cff[end - 5] !== 29) throw new Error("a place written short");
  const view = viewOf(cff);
  view.setInt32(end - 4, view.getInt32(end - 4) + by);
}

/** The CFF table with these outlines in place of its glyphs': what comes after them moved as far as they are longer. */
function withOutlines(cff, outlines) {
  const names = readIndex(cff, cff[2]), tops = readIndex(cff, names.end), top = readDict(cff, ...tops.items[0]);
  const found = (entries, operator) => entries.find((entry) => entry.operator === operator);
  const start = found(top, 17).operands[0], had = readIndex(cff, start), fonts = found(top, 1236);
  if (!fonts || fonts.operands[0] < had.end || top.some(({ operator, operands }) => [15, 1237].includes(operator) && operands[0] > start)) throw new Error("a font laid out otherwise");
  const glyphs = writeIndex(had.items.map(([from, to], glyph) => outlines.get(glyph) ?? cff.subarray(from, to))), by = start + glyphs.length - had.end;
  const made = new Uint8Array(cff.length + by);
  made.set(cff.subarray(0, start));
  made.set(glyphs, start);
  made.set(cff.subarray(had.end), had.end + by);
  moved(made, fonts.raw.byteOffset - cff.byteOffset + fonts.raw.length, by);
  for (const [from, to] of readIndex(made, fonts.operands[0] + by).items) {
    const own = found(readDict(made, from, to), 18);
    moved(made, own.raw.byteOffset - made.byteOffset + own.raw.length, by);
  }
  return made;
}

/** A table with numbers of two bytes put in it, by their places. */
function changed(bytes, numbers) {
  const made = bytes.slice(), view = viewOf(made);
  for (const [at, number] of numbers) view.setInt16(at, number);
  return made;
}

/** A cmap table of these letters, the ones one after another in the font too as one row. */
function cmapOf(letters) {
  const rows = [];
  for (const [code, glyph] of [...letters].sort(([one], [two]) => one - two)) {
    const last = rows.at(-1);
    if (last && code === last[1] + 1 && glyph === last[2] + code - last[0]) last[1] = code;
    else rows.push([code, code, glyph]);
  }
  const view = new DataView(new ArrayBuffer(28 + rows.length * 12));
  [0, 1, 3, 10, 0, 12, 12, 0].forEach((one, n) => view.setUint16(n * 2, one)); // One table, Unicode's, of format 12.
  [16 + rows.length * 12, 0, rows.length, ...rows.flat()].forEach((one, n) => view.setUint32(16 + n * 4, one));
  return new Uint8Array(view.buffer);
}

/**
 * The letters of a Latin face put among an East Asian one's (`letters`, by which each finds its glyph; `count` of
 * them): in the places of glyphs no letter has, or had but them, for no other to move. Those left over are emptied; a
 * Chinese face hasn't so many, and goes without the last of them.
 */
function placed(latin, letters, count) {
  const codes = its.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, n) => first + n)).filter((code) => latin.letters.has(code));
  for (const code of codes) letters.delete(code);
  const taken = new Set(letters.values()), free = [], places = new Map(), outlines = new Map(), widths = new Map();
  for (let glyph = count - 1; glyph > 0; glyph -= 1) if (!taken.has(glyph)) free.push(glyph);
  for (const code of codes) {
    const glyph = latin.letters.get(code);
    if (!places.has(glyph)) {
      const place = free.pop();
      if (!place) break;
      places.set(glyph, place);
      outlines.set(place, latin.outline(glyph));
      widths.set(place, latin.width(glyph));
    }
    letters.set(code, places.get(glyph));
  }
  for (const glyph of free) outlines.set(glyph, Uint8Array.of(14));
  const pairs = kerningOf(latin.tables.get("GPOS"), new Set(codes.filter(kerned).map((code) => latin.letters.get(code)).filter((glyph) => places.has(glyph))))
    .map(([left, right, by]) => [places.get(left), places.get(right), Math.round(by * latin.scale)]).filter(([, , by]) => by);
  return { outlines, widths, pairs };
}

/** `face`, one with CFF outlines, with the letters of `latin` over its own, as a font of the name `family`. */
export function cellFace(face, latin, family) {
  const own = readTables(face), from = latinOf(latin), letters = readCmap(own.get("cmap")), hmtx = own.get("hmtx").slice(), view = viewOf(hmtx);
  if (viewOf(own.get("hhea")).getUint16(34) * 4 !== hmtx.length || viewOf(own.get("head")).getUint16(18) !== 1000) throw new Error("a font laid out otherwise");
  const { outlines, widths, pairs } = placed(from, letters, hmtx.length / 4);
  for (const [glyph, width] of widths) view.setUint16(glyph * 4, width);
  // A line is as high as in the Latin face, whichever of its numbers for that are read.
  const lines = (table, places) => changed(own.get(table), places.map((at) => [at, Math.round(viewOf(from.tables.get(table)).getInt16(at) * from.scale)]));
  const tables = new Map([...own].filter(([name]) => ["head", "maxp", "post"].includes(name)));
  tables.set("CFF ", withOutlines(own.get("CFF "), outlines)).set("hmtx", hmtx).set("cmap", cmapOf(letters)).set("name", named(family, "Regular"))
    .set("hhea", lines("hhea", [4, 6, 8])).set("OS/2", changed(lines("OS/2", [68, 70, 72, 74, 76]), [[62, viewOf(from.tables.get("OS/2")).getInt16(62)]]));
  if (pairs.length) tables.set("kern", kernTable(pairs));
  return fontOf(tables, 0x4F54544F);
}

/**
 * A Korean font's own face, for the cells in it, with its lines as near as Arial's: the engine reckons a row's height so,
 * and at the face's own, a quarter wider, words on several lines were cut off at a row's edges.
 */
export function onCellLines(face) {
  const made = face.slice(), view = viewOf(made), numbers = { "hhea": [[4, 905], [6, -212], [8, 33]], "OS/2": [[68, 905], [70, -212], [72, 33], [74, 905], [76, 212]] };
  for (let n = 0, row = 12; n < view.getUint16(4); n += 1, row += 16) {
    for (const [at, number] of numbers[String.fromCharCode(...made.subarray(row, row + 4))] ?? []) view.setInt16(view.getUint32(row + 8) + at, number);
  }
  return made;
}
