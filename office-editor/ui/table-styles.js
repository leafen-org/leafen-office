// The table styles a presentation has of its own (ppt/tableStyles.xml), and which of them a new table is made in. The
// presentations' engine keeps the styles, draws tables by them and takes those of slides brought in from another file,
// but writes that every new table is made in the program's own first style, whatever the file said: a template of a
// company's lost it with the first save, and a table made in it after, in another program, came in blue. So a save says
// again what the file opened said. A style neither the save nor the program has isn't named.
import { bytesOf } from "./zip-parts.js";

const part = "ppt/tableStyles.xml";
const list = /<(?:[\w.-]+:)?tblStyleLst\b[^>]*>/u;
const first = /(\sdef=")([^"]*)"/u;
const firstOf = (xml) => first.exec(list.exec(xml)?.[0] ?? "")?.[2];

/** A saved list of table styles with new tables made in the one the file opened (`original`, its list) has them in, or null where it says so already. */
export function withFirstStyle(xml, original) {
  const had = firstOf(original), has = firstOf(xml);
  if (!had || !has || had.toLowerCase() === has.toLowerCase()) return null;
  // One of its own it no longer has would be none.
  const own = (styles) => [...styles.matchAll(/<(?:[\w.-]+:)?tblStyle\b[^>]*\sstyleId="([^"]*)"/gu)].some(([, id]) => id.toLowerCase() === had.toLowerCase());
  if (own(original) && !own(xml)) return null;
  return xml.replace(list, (open) => open.replace(first, (whole, before) => `${before}${had}"`));
}

/** The part of a save with it, as it is to be. */
export async function keptFirstStyle(original, now) {
  const read = async (zip) => new TextDecoder().decode(await bytesOf(zip, part) ?? new Uint8Array());
  const made = withFirstStyle(await read(now), await read(original));
  return made ? [[part, made]] : [];
}
