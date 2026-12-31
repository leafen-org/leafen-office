// A workbook's number formats its file names by their number alone. The spreadsheet's engine knows the numbers every
// Excel has alike, and takes any other for none: a Korean, Japanese or Chinese Excel's dates (27 to 36, 50 to 58) it
// drew as bare numbers, and wrote as such with the next save, whatever was changed, so that the days were gone in every
// other program too. So the engine is handed the file with each of them said, as the workbook's region shows it
// (light-numbered-formats.js), and a save names them by their number again, as the file had them, for the next program
// to show in its own way.
//
// Which number a format was is told by the format itself, which goes with the cell wherever it is copied, sorted or
// moved to, into another workbook too: words with nothing in them, which draw nothing and which the engine hands back as
// they are, stand before it — one more than the number has tens — and after it, as many as it has ones. Once a person
// gives the cell another format there is nothing left of it. One that went into a file as it is, the page left before
// that save was mended, shows the same day in any program, and is named by its number with the next save.
import { isFormatOf, isNumbered, numberedFormat } from "./light-numbered-formats.js";
import { bytesOf } from "./zip-parts.js";

export const stylesPart = "xl/styles.xml";
const nothing = '""';
const marked = (id, code) => nothing.repeat(Math.floor(id / 10) + 1) + code + nothing.repeat(id % 10);
/** The number a format was, by the words with nothing in them around it, and the format without them; null for one with none of a number's. */
export function toldBy(code) {
  const [, before, bare, after] = /^((?:"")+)([\s\S]+?)((?:"")*)$/u.exec(code) ?? [];
  const id = bare ? (before.length / 2 - 1) * 10 + after.length / 2 : 0;
  return isNumbered(id) ? { id, code: bare } : null;
}

const entities = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const unescape = (text) => text.replace(/&(?:(lt|gt|quot|apos|amp)|#(\d+)|#x([0-9a-f]+));/giu, (whole, name, tens, hex) =>
  (name ? entities[name.toLowerCase()] : String.fromCodePoint(tens ? Number(tens) : parseInt(hex, 16))));
const escape = (text) => text.replace(/[&<>"]/gu, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]);

const list = /<((?:[\w.-]+:)?)numFmts\b[^>]*?(?:\/>|>([\s\S]*?)<\/\1numFmts>)/u;
const each = /<(?:[\w.-]+:)?numFmt\s[^>]*>/gu;
/** The formats of the cells and of the named styles, which name a number format by its number. */
const formats = /<((?:[\w.-]+:)?)(cellStyleXfs|cellXfs)\b[^>]*>[\s\S]*?<\/\1\2>/gu;
const said = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1];

/** The number formats a styles part says, by their numbers. */
const definedIn = (xml) => new Map([...(list.exec(xml)?.[2] ?? "").matchAll(each)].map(([tag]) => [Number(said(tag, "numFmtId")), unescape(said(tag, "formatCode") ?? "")]));
/** The numbers its formats name that it says nothing of. */
function unsaid(xml) {
  const defined = definedIn(xml), used = [...xml.matchAll(formats)].flatMap(([block]) => [...block.matchAll(/\snumFmtId="(\d+)"/gu)].map(([, id]) => Number(id)));
  return new Set(used.filter((id) => !defined.has(id)));
}

/** A styles part with these number formats (`lines`, the elements without their names' prefix) and no others. */
function withFormats(xml, prefix, lines) {
  const block = lines.length ? `<${prefix}numFmts count="${lines.length}">${lines.join("")}</${prefix}numFmts>` : "";
  if (list.test(xml)) return xml.replace(list, () => block);
  // They come before all else in it.
  return xml.replace(/<(?:[\w.-]+:)?styleSheet\b[^>]*>/u, (open) => open + block);
}
const prefixOf = (xml) => /<((?:[\w.-]+:)?)styleSheet\b/u.exec(xml)?.[1] ?? "";

/** A styles part with the formats it names by their numbers alone said as `region` shows them, or null where it names none. */
export function withNumbersSaid(xml, region) {
  const ids = [...unsaid(xml)].filter(isNumbered).sort((one, other) => one - other);
  if (!ids.length) return null;
  const prefix = prefixOf(xml);
  return withFormats(xml, prefix, [...(list.exec(xml)?.[2] ?? "").matchAll(each)].map(([tag]) => (tag.endsWith("/>") ? tag : `${tag.slice(0, -1)}/>`))
    .concat(ids.map((id) => `<${prefix}numFmt numFmtId="${id}" formatCode="${escape(marked(id, numberedFormat(id, region)))}"/>`)));
}

// What the engine says of the amounts it knows by their numbers and writes out: every Excel shows them in its own
// currency, which they were no longer once they said the dollar's.
const accounting = (digits, none) => `_("$"* ${digits}_);_("$"* \\(${digits}\\);_("$"* "-"${none}_);_(@_)`;
const writtenOut = new Map([
  [5, '"$"#,##0_);\\("$"#,##0\\)'], [6, '"$"#,##0_);[Red]\\("$"#,##0\\)'], [7, '"$"#,##0.00_);\\("$"#,##0.00\\)'], [8, '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)'],
  [42, accounting("#,##0", "")], [44, accounting("#,##0.00", "??")],
]);

/** A saved styles part with the formats the file opened (`original`, its part) named by their numbers so again, or null where there is none. */
export function withNumbersNamed(xml, original) {
  const alone = unsaid(original), own = new Set(definedIn(original).values()), numbers = new Map(), lines = [];
  let mended = false;
  for (const [tag] of (list.exec(xml)?.[2] ?? "").matchAll(each)) {
    const code = unescape(said(tag, "formatCode") ?? ""), told = toldBy(code);
    const amount = told || own.has(code) ? undefined : [...writtenOut].find(([id, out]) => out === code && alone.has(id))?.[0];
    const id = told && isFormatOf(told.id, told.code) ? told.id : amount;
    if (id !== undefined) numbers.set(said(tag, "numFmtId"), id);
    // Changed since — its decimals, say —, it is a format of the person's own.
    else lines.push(told ? tag.replace(/(\sformatCode=")[^"]*/u, (whole, open) => open + escape(told.code)) : tag);
    mended ||= id !== undefined || told !== null;
  }
  if (!mended) return null;
  return withFormats(xml, prefixOf(xml), lines)
    .replace(formats, (block) => block.replace(/(\snumFmtId=")(\d+)"/gu, (whole, open, id) => `${open}${numbers.get(id) ?? id}"`));
}

const read = async (zip, name) => {
  const bytes = await bytesOf(zip, name);
  return bytes && new TextDecoder().decode(bytes);
};
/** The parts of a workbook the engine is to read otherwise, as they are to be. */
export async function withNumberedFormats(zip, region) {
  const xml = await read(zip, stylesPart), made = xml && withNumbersSaid(xml, region);
  return made ? [[stylesPart, made]] : [];
}
/** The parts of a save whose formats are named by their numbers again, as they are to be; `parts` what is written otherwise already. */
export async function keptNumberedFormats(original, now, parts) {
  const [had, is] = [await read(original, stylesPart), parts.get(stylesPart) ?? await read(now, stylesPart)];
  const made = is ? withNumbersNamed(typeof is === "string" ? is : new TextDecoder().decode(is), had ?? "") : null;
  return made ? [[stylesPart, made]] : [];
}
