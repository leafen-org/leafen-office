// The fonts a document's fields are drawn in (field-fonts.js) taken out of what leaves the editor: what is saved, copied
// or written in another format has the names its text had.

import { inflated } from "./inflate-now.js";
import { bytesOf, written, zipped } from "./zip-parts.js";

/**
 * What parts the fonts a field is drawn in from the name its text has; "=" before the name says that the text has none
 * itself, only its style, and "@" that it is one the theme names.
 */
const sign = ";leafen-field;";
/** Whether any field was given a font here: the parts of a file without one aren't read for it. */
let given = false;
/** What a field has as its font: `faces`, and after them the name its text has, or "=" and its style's where it has none. */
export function fieldFont(faces, own, inherited = "") {
  given = true;
  return `${faces}${sign}${own || `=${inherited}`}`;
}
/** Whether a font is one a field is drawn in; and whether its text has none itself, only its style. */
export const isFieldFont = (name) => Boolean(name?.includes(sign));
export const isInherited = (name) => Boolean(name?.includes(`${sign}=`));

/** A part of a Word file with its fields in the file's own fonts, or null where it has no other. */
export function withOwnFonts(xml) {
  if (!xml.includes(sign)) return null;
  // The list of the fonts a file has, which the engine makes for one without: each is in it once.
  const listed = new Set();
  if (/<w:fonts\b/u.test(xml)) {
    return xml.replace(/<w:font w:name="([^"]*)"(?:[^>]*\/>|[\s\S]*?<\/w:font>)/gu, (all, name) => {
      const own = name.slice(name.lastIndexOf(sign) + 1).replace("leafen-field;", "");
      if (/^[=@]|^$/u.test(own) || listed.has(own)) return "";
      listed.add(own);
      return all.replace(name, own);
    });
  }
  return xml.replace(/ w:(ascii|hAnsi|eastAsia|cs)="[^"<]*;leafen-field;([^"<]*)"/gu, (all, letters, own) => (/^(?:=|$)/u.test(own) ? "" : own.startsWith("@") ? ` w:${letters}Theme="${own.slice(1)}"` : ` w:${letters}="${own}"`))
    .replace(/<w:rFonts\s*\/>/gu, "").replace(/<w:rPr>\s*<\/w:rPr>/gu, "");
}
const wordPart = /^word\/[^/]*\.xml$/u;

/** The same of an OpenDocument part: its fonts are declared first, each once, and a style without one has none. */
function openDocument(xml) {
  if (!xml.includes(sign)) return null;
  const declared = new Set();
  return xml.replace(/<style:font-face [^<>]*;leafen-field;(?:[=@][^<>]*|["'][^<>]*)>/gu, "")
    .replace(/ [\w:-]+="'?[^"<]*;leafen-field;(?:[=@][^"<]*|'?)"/gu, "").replace(/(="'?)[^"'<]*;leafen-field;/gu, "$1")
    .replace(/<style:font-face style:name="([^"]*)"[^<>]*\/>/gu, (all, name) => (declared.has(name) ? "" : (declared.add(name), all)));
}
/** Of a web page, which a copy is too: the semicolons in a font's name are written "\3b ". */
export const pageInOwnFonts = (html) => (!html.includes("leafen-field\\3b ") ? html
  : html.replace(/font-family:\s*'[^'<>]*leafen-field\\3b [=@][^'<>]*'(?:;\s*)?/gu, "").replace(/'[^'<>]*leafen-field\\3b /gu, "'").replace(/ style="\s*"/gu, ""));
/** And of rich text, whose fonts are listed first; one that the text has from its style has that one's name there. */
const richText = (rtf) => rtf.replace(/(\\fcharset\d+ )[^;{}]*\\'3bleafen-field\\'3b[=@]?/gu, "$1");

async function partsAnew(bytes, parts, anew) {
  const zip = await zipped(bytes), made = new Map();
  for (const name of Object.keys(zip.files).filter((name) => parts.test(name))) {
    const xml = anew(new TextDecoder().decode(await bytesOf(zip, name)));
    if (xml !== null) made.set(name, xml);
  }
  return made.size ? written(zip, made) : bytes;
}
/** A document the engine wrote, by the ending of its name, with its fields in the file's own fonts: itself where none of them has another, or it can't be read. */
export async function inOwnFonts(bytes, name = ".docx") {
  if (!given) return bytes;
  const words = (anew) => new TextEncoder().encode(anew(new TextDecoder().decode(bytes)));
  try {
    if (/\.docx$/iu.test(name)) return await partsAnew(bytes, wordPart, withOwnFonts);
    if (/\.odt$/iu.test(name)) return await partsAnew(bytes, /^(?:content|styles)\.xml$/u, openDocument);
    if (/\.html?$/iu.test(name)) return words(pageInOwnFonts);
    // Its letters past ASCII are written as numbers.
    return /\.rtf$/iu.test(name) ? words(richText) : bytes;
  } catch {
    return bytes;
  }
}

const crcTable = Int32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const sumOf = (bytes) => ~bytes.reduce((sum, one) => crcTable[(sum ^ one) & 255] ^ (sum >>> 8), -1) >>> 0;
/**
 * A Word file with its fields in its own fonts at this very moment, as the page is left (the office's atOnce.ts):
 * nothing waited for, the parts with fields put in unpacked. Itself where it can't be read so.
 */
export function inOwnFontsNow(bytes) {
  if (!given) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), letters = new TextDecoder(), ends = bytes.length - 22;
  // As the page made it, without a note at its end.
  if (ends < 0 || view.getUint32(ends, true) !== 0x06054b50) return bytes;
  const listed = view.getUint32(ends + 16, true), pieces = [], directory = [];
  let changed = false, from = 0;
  for (let at = listed, left = view.getUint16(ends + 10, true); left > 0; left--) {
    const [method, packed, size, title, record] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    const next = at + 46 + title + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const start = record + 30 + view.getUint16(record + 26, true) + view.getUint16(record + 28, true), held = bytes.subarray(start, start + packed);
    const plain = !wordPart.test(letters.decode(bytes.subarray(at + 46, at + 46 + title))) ? null : method ? inflated(held, size) : held;
    const xml = plain && withOwnFonts(letters.decode(plain)), content = xml ? new TextEncoder().encode(xml) : held;
    const [head, line] = [bytes.slice(record, start), bytes.slice(at, next)];
    if (xml) {
      changed = true;
      for (const [facts, first] of [[new DataView(head.buffer), 8], [new DataView(line.buffer), 10]]) {
        facts.setUint16(first, 0, true);
        facts.setUint32(first + 6, sumOf(content), true);
        facts.setUint32(first + 10, content.length, true);
        facts.setUint32(first + 14, content.length, true);
      }
    }
    new DataView(line.buffer).setUint32(42, from, true);
    pieces.push(head, content);
    directory.push(line);
    from += head.length + content.length;
    at = next;
  }
  if (!changed) return bytes;
  const end = bytes.slice(ends);
  new DataView(end.buffer).setUint32(12, directory.reduce((all, { length }) => all + length, 0), true);
  new DataView(end.buffer).setUint32(16, from, true);
  const all = [...pieces, ...directory, end], made = new Uint8Array(all.reduce((so, { length }) => so + length, 0));
  let put = 0;
  for (const piece of all) (made.set(piece, put), (put += piece.length));
  return made;
}
