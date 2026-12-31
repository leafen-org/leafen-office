// A face of ui/vendor as the spreadsheet's PDF embeds it (pdf-embed.js), whichever outlines it has: one with CFF
// outlines as cff-font.js reads it; one of TrueType's, as the Latin faces are (Carlito, Caladea, Liberation), with each
// outline drawn as CFF has one (cell-face.js, which draws a workbook's cells so on the screen), and its own small CFF
// program of the glyphs a print sets, each at its width.
import { latinOf, said } from "./cell-face.js";
import { readFont, readTables, writeIndex } from "./cff-font.js";
import { kerningOf } from "./kerning.js";

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const whole = (parts) => {
  const made = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) (made.set(part, at), (at += part.length));
  return made;
};

/** A DICT of these operators (12 x as 1200 + x), each number in five bytes, so that no place it names moves another. */
const dictOf = (entries) => Uint8Array.from(entries.flatMap(([operator, ...numbers]) => [
  ...numbers.flatMap((number) => [29, (number >>> 24) & 0xff, (number >>> 16) & 0xff, (number >>> 8) & 0xff, number & 0xff]), ...(operator >= 1200 ? [12, operator - 1200] : [operator]),
]));

/** A CFF program keyed by CID with these glyphs alone, .notdef first, each [its number, its outline with its width]: its CIDs are the glyphs' numbers. */
function programOf(name, box, count, glyphs) {
  const words = (text) => new TextEncoder().encode(text), head = Uint8Array.of(1, 0, 4, 4), own = dictOf([[20, 0], [21, 0]]);
  const names = writeIndex([words(name)]), strings = writeIndex([words("Adobe"), words("Identity")]), globals = writeIndex([]);
  const charset = Uint8Array.from([0, ...glyphs.slice(1).flatMap(([glyph]) => [glyph >> 8, glyph & 0xff])]), select = new Uint8Array(1 + glyphs.length);
  const outlines = writeIndex(glyphs.map(([, outline]) => outline));
  // The strings a font may name begin at 391, after the standard ones.
  const top = (...places) => writeIndex([dictOf([[1230, 391, 392, 0], [5, ...box], [15, places[0]], [17, places[1]], [1234, count], [1236, places[2]], [1237, places[3]]])]);
  const fonts = (at) => writeIndex([dictOf([[18, own.length, at]])]);
  const charsetAt = head.length + names.length + top(0, 0, 0, 0).length + strings.length + globals.length, selectAt = charsetAt + charset.length;
  const outlinesAt = selectAt + select.length, fontsAt = outlinesAt + outlines.length;
  return whole([head, names, top(charsetAt, outlinesAt, fontsAt, selectAt), strings, globals, charset, select, outlines, fonts(fontsAt + fonts(0).length), own]);
}

/** The letters set closer or apart by their neighbours: those of Latin, Greek and Cyrillic, and the marks among them. */
const kerned = (code) => code < 0x530 || (code >= 0x1e00 && code < 0x2070);

/**
 * A face read, of the file `bytes`, whose name is `name`: as readFont answers one, with `program`, the part of it a PDF
 * embeds, where that isn't cff-font.js's, and `kerning`, which says of some letters how much closer or farther (in
 * thousandths) each pair of glyphs of theirs is set, by the first times 65536 and the second. null where it can't be read.
 */
export function readFace(bytes, name) {
  const cff = readFont(bytes);
  const face = cff ?? drawnFace(bytes, name);
  if (!face) return null;
  const table = cff ? readTables(bytes).get("GPOS") : face.tables.get("GPOS"), scale = cff ? 1000 / viewOf(readTables(bytes).get("head")).getUint16(18) : face.scale;
  face.kerning = (letters) => {
    const glyphs = new Set([...letters].map((letter) => letter.codePointAt(0)).filter(kerned).map((code) => face.glyphOf(code)).filter(Boolean));
    return new Map(kerningOf(table, glyphs).map(([left, right, by]) => [left * 65536 + right, by * scale]));
  };
  return face;
}

/** A face of TrueType outlines, read; null where it isn't one. */
function drawnFace(bytes, name) {
  if (viewOf(bytes).getUint32(0) !== 0x00010000) return null;
  const { tables, scale, letters, outline, width } = latinOf(bytes), head = viewOf(tables.get("head")), os2 = viewOf(tables.get("OS/2"));
  const sized = (value) => Math.round(value * scale), box = [36, 38, 40, 42].map((at) => sized(head.getInt16(at)));
  const count = viewOf(tables.get("maxp")).getUint16(4);
  return {
    tables, scale, name, box, glyphOf: (code) => letters.get(code), advance: width, cid: (glyph) => glyph,
    ascent: sized(os2.getInt16(68)), descent: sized(os2.getInt16(70)), capHeight: sized(os2.getUint16(0) >= 2 ? os2.getInt16(88) : head.getInt16(42)),
    // A glyph's width stands before what its outline begins with.
    program: (glyphs) => programOf(name, box, count, [...new Set([0, ...glyphs])].sort((a, b) => a - b).map((glyph) => [glyph, Uint8Array.from([...said(width(glyph)), ...outline(glyph)])])),
  };
}
