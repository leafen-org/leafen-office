// A Word file's dates (a date picker: w:date) whose picture isn't one. The
// office's screens put dates in with the picture of the person's language,
// and in five languages that picture came with its letters translated:
// "dd/MM/aaaa" writes the letters "aaaa" where the year goes, and "mm" is
// the minute's. Such a date shows wrong each time a day is picked in it, so
// the engine is handed the file with those pictures right, and with the day
// kept beside each shown in it again. Only these five are read otherwise, and
// only in a picker as the engine makes one (its language always en-US): any
// other picture is what someone chose. The file itself is written so
// only once the person changes it; a date put in as plain words stays.

import { boxSizes } from "./box-sizes.js";
import { withBuiltInStyles } from "./built-in-styles.js";
import { withFieldFonts } from "./field-fonts.js";
import { withoutFirstPage } from "./first-page-picture.js";
import { withEnglishWords } from "./latin-words.js";
import { withNumberedFormats } from "./numbered-formats.js";
import { withUnstyledTables } from "./unstyled-tables.js";
import { withPlainEmoji } from "./word-emoji.js";
import { bytesOf, written, zipped } from "./zip-parts.js";

/** Each picture that isn't one, the right one, and what the engine wrote of a day with the wrong one. */
const wrong = new Map([
  ["dd-mm-jjjj", ["dd-MM-yyyy", ({ day }) => `${day}-00-jjjj`]],
  ["dd/mm/aaaa", ["dd/MM/yyyy", ({ day }) => `${day}/00/aaaa`]],
  ["dd/MM/aaaa", ["dd/MM/yyyy", ({ day, month }) => `${day}/${month}/aaaa`]],
  ["д. м. г.", ["d. M. yyyy.", () => "д. м. г."]],
  ["මාසය/දිනය/වසර", ["yyyy-MM-dd", () => "මාසය/දිනය/වසර"]],
]);

/** The parts a picker, an emoji or a field may be in: the text, what stands around and below it, and comments on it. */
const holding = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/u;

const shownIn = (picture, { year, month, day }) =>
  picture.replace("yyyy", year).replace("MM", month).replace("dd", day).replace("M", String(Number(month))).replace("d", String(Number(day)));

const picker = /<w:date\b((?:[^>]*[^/>])?)>((?:(?!<\/w:date>)[\s\S])*?<w:dateFormat w:val=")([^"]*)("(?:(?!<\/w:date>)[\s\S])*<\/w:date>)((?:(?!<w:sdt>|<\/w:sdt>)[\s\S])*)/gu;
const firstWords = /(<w:sdtContent>(?:(?!<w:t[ >])[\s\S])*<w:t(?: [^>]*)?>)([^<]*)(<\/w:t>)/u;

/** A part with the pictures right, or null where it has none that isn't. */
export function withRightPictures(xml) {
  let mended = false;
  const made = xml.replace(picker, (whole, attributes, before, picture, after, rest) => {
    const [right, wrote] = wrong.get(picture) ?? [];
    if (!right || !/<w:lid w:val="en-US"\s*\/>/u.test(before + after)) return whole;
    mended = true;
    const [, year, month, day] = /\bw:fullDate="(\d{4})-(\d\d)-(\d\d)/u.exec(attributes) ?? [];
    const shown = !year ? rest : rest.replace(firstWords, (all, open, words, close) =>
      (words === wrote({ year, month, day }) ? `${open}${shownIn(right, { year, month, day })}${close}` : all));
    return `<w:date${attributes}>${before}${right}${after}${shown}`;
  });
  return mended ? made : null;
}

/** The file as its engine is to read it: a Word file's date pictures right, its emoji as text, its fields in fonts that have their letters, the styles the engine names there, its English words said to be, and no picture of its first page as it was (first-page-picture.js); a presentation's text boxes the size they were given (box-sizes.js), and its tables without a style naming the one that has nothing (unstyled-tables.js); a workbook's formats named by a number alone said as its `region` ({ locale, date }) shows them (numbered-formats.js); null where it is to read it as it is. */
export async function forEngine(kind, bytes, region) {
  if (kind !== "docx" && kind !== "pptx" && kind !== "xlsx") return null;
  try {
    const zip = await zipped(bytes);
    if (kind !== "docx") {
      const mended = new Map(await (kind === "pptx" ? withUnstyledTables(zip) : withNumberedFormats(zip, region)));
      const others = kind === "pptx" ? await boxSizes(zip, mended) : mended;
      return others.size ? await written(zip, others) : null;
    }
    const parts = await withoutFirstPage(zip), all = new Map();
    const read = async (name) => new TextDecoder().decode((await bytesOf(zip, name)) ?? new Uint8Array());
    for (const name of Object.keys(zip.files).filter((name) => holding.test(name))) {
      const xml = await read(name);
      const plain = withPlainEmoji(xml);
      const made = xml.includes("<w:dateFormat") ? withRightPictures(plain ?? xml) : null;
      if (made ?? plain) parts.set(name, made ?? plain);
      all.set(name, made ?? plain ?? xml);
    }
    if ([...all.values()].some((xml) => xml.includes("<w:fld"))) {
      for (const [name, xml] of withFieldFonts(all, await read("word/styles.xml"), await read("word/theme/theme1.xml"))) parts.set(name, xml);
    }
    const styles = await withBuiltInStyles(zip), own = styles ?? new TextDecoder().decode(await bytesOf(zip, "word/styles.xml") ?? new Uint8Array());
    const named = withEnglishWords(own) ?? styles;
    if (named) parts.set("word/styles.xml", named);
    return parts.size ? await written(zip, parts) : null;
  } catch {
    // What can't be read here the engine says so of itself.
    return null;
  }
}
