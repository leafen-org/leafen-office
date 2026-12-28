// A Word file's fields — a date, a property, what a reference points at, a merged name — in one font that has all
// their letters. The engine counts out each letter of a field in the font that has it and draws them all in the font of
// the first: "한글 and mix 12 개" showed other letters and another number, on the page and in what is printed of it.
// A field whose letters no one font of the file's has is handed to the engine in one that does, the file's own name
// kept after it: "Noto Sans KR;leafen-field;Cambria". Of the names in such a list the engine draws the first it has.
// What is saved, copied or written in another format has the file's own again (own-fonts.js).

import { inSerif } from "./east-asian.js";
import { unescaped } from "./file-letters.js";
import { familyOf, fieldFiles } from "./fonts.js";
import { fieldFont, withOwnFonts } from "./own-fonts.js";
import { attribute, fieldsOf, pictured } from "./word-fields.js";

/** Letters every face with Latin letters has, those only some have, and what Inter, the engine's own, has beside them. */
const plain = /^[\u0000-\u024F\u2013\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]*$/u;
const european = /^[\u0000-\u052F\u1E00-\u1FFF\u2010-\u2027\u2030-\u203A\u20A0-\u20BF\u2122]*$/u;
/** The one face as wide as an Office font that has Latin letters alone: Cambria's. */
const latinAlone = /^(?:cambria|caladea)/iu;
/** Each of these has Latin letters, kana and Chinese characters, the first the most: one stands in for another that wasn't handed over. */
const eastAsian = ["SC", "TC", "JP", "KR"];
const insteadOf = ([first]) => [...new Set([first.replace(/ \w+$/u, ""), "Noto Sans"])].flatMap((kind) => eastAsian.map((one) => `${kind} ${one}`));

/** The fonts to draw a field's words in, the first the engine has; null where the one it is in does. `font` is its text's, `serif` as inSerif says of the file. */
function facesFor(words, font, eastAsianFont, serif) {
  if (plain.test(words)) return null;
  // Letters of one script alone are all in the first letter's face.
  if (/^\p{L}+$/u.test(words) && !/[\u0000-\u024F]/u.test(words)) return null;
  const files = fieldFiles(words, eastAsianFont, serif);
  if (files.length) {
    const families = [...new Set(files.map(familyOf))];
    return / (?:KR|JP|TC|SC)$/u.test(families[0]) ? [...new Set([...families, ...insteadOf(families)])] : families;
  }
  if (european.test(words)) return latinAlone.test(font) ? ["Source Serif 4"] : null;
  return ["Inter"];
}

/** The fonts a field's words are drawn in, as the engine reads a list of them; null where its own do. `own` is its Latin letters' font, its style's where it has none, `eastAsian` its other letters'. */
export function fieldFaces(words, { own = "", eastAsian: named = "", serif }) {
  return facesFor(words, own, named, serif)?.join(";") ?? null;
}

/** Kana and Chinese characters, which the engine reads in the font named for East Asian letters where there is one, a style's too: that one is given as well. */
export const inEastAsian = (words) => /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/u.test(words);
const quoted = (words) => words.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;");
/** A run's text drawn in `faces`: what is put in the part, from where to where. `eastAsian` is the font its East Asian letters have from its style, null where it has none of them. */
function drawnIn(run, faces, own, inherited, eastAsian) {
  const { properties, fonts, start } = run, had = fonts?.attributes ?? "", themed = attribute(had, "eastAsiaTheme"), both = eastAsian !== null;
  const latin = quoted(fieldFont(faces, own, inherited)), others = both && quoted(fieldFont(faces, themed ? `@${themed}` : eastAsianFont(had), eastAsian));
  const kept = had.replace(/\s*\bw:(?:ascii|hAnsi)(?:Theme)?="[^"]*"/gu, "");
  const named = `<w:rFonts w:ascii="${latin}" w:hAnsi="${latin}"${both ? ` w:eastAsia="${others}"${kept.replace(/\s*\bw:eastAsia(?:Theme)?="[^"]*"/gu, "")}` : kept}/>`;
  if (fonts) return { at: fonts.at, end: fonts.end, words: named };
  if (!properties) return { at: start, end: start, words: `<w:rPr>${named}</w:rPr>` };
  return { at: properties.at, end: properties.end, words: `<w:rPr>${named}${properties.empty ? "</w:rPr>" : ""}` };
}

/** The Latin font some fonts' attributes name, or the theme's they name one of, which the engine writes by its name; "" for none. */
function latinFont(fonts, theme) {
  const [, which] = /^(major|minor)/u.exec(attribute(fonts, "asciiTheme") ?? "") ?? [];
  const named = which && new RegExp(`<a:${which}Font>\\s*<a:latin\\b[^>]*?\\btypeface="([^"]*)"`, "u").exec(theme)?.[1];
  return unescaped(named || attribute(fonts, "ascii") || "");
}

const eastAsianFont = (fonts) => unescaped(attribute(fonts, "eastAsia") ?? "");

/**
 * The font a run is in where it names none, as `font` reads it of what names fonts: its own style's, its paragraph's,
 * each with those it is based on, or the file's defaults'; "" for none.
 */
function inheritedFonts(styles) {
  const says = new Map([...styles.matchAll(/<w:style\b[^>]*\bw:styleId="([^"]*)"[^>]*>([\s\S]*?)<\/w:style>/gu)].map(([, id, inside]) => [id, inside]));
  const normal = /<w:style\b(?=[^>]*w:type="paragraph")(?=[^>]*w:default="(?:1|true)")[^>]*\bw:styleId="([^"]*)"/u.exec(styles)?.[1];
  const defaults = /<w:rPrDefault>[\s\S]*?<\/w:rPrDefault>/u.exec(styles)?.[0] ?? "";
  // One based on itself, by way of others too, says no more the second time.
  const saidBy = (id, font, seen) => {
    if (!says.has(id) || seen.includes(id)) return "";
    const own = says.get(id);
    return font(own) || saidBy(/<w:basedOn\b[^>]*\bw:val="([^"]*)"/u.exec(own)?.[1], font, [...seen, id]);
  };
  return ({ style, within }, font) => saidBy(style, font, []) || saidBy(says.has(within) ? within : normal, font, []) || font(defaults);
}

const paragraph = /<w:p[ >](?:(?!<w:p[ >])[\s\S])*?<\/w:p>/gu;
/** What the paragraphs of the style a field names say: a header shows the one on its page. */
function styled(code, parts, styles) {
  const said = /^\s*STYLEREF\s+(?:"([^"]*)"|(\S+))/iu.exec(code);
  if (!said) return "";
  const name = (said[1] ?? said[2]).trim().replace(/^[1-9]$/u, "heading $&").toLowerCase();
  const ids = [...styles.matchAll(/<w:style\b[^>]*\bw:styleId="([^"]*)"[^>]*>\s*<w:name w:val="([^"]*)"/gu)].filter(([, , one]) => unescaped(one).toLowerCase() === name).map(([, id]) => id);
  const body = parts.get("word/document.xml") ?? "";
  return !ids.length ? "" : (body.match(paragraph) ?? []).filter((one) => ids.some((id) => one.includes(`w:val="${id}"`)))
    .map((one) => [...one.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/gu)].map(([, words]) => unescaped(words)).join("")).join("\n");
}
/**
 * The parts of a Word file whose fields need it in another font, by their names, as they are then. `parts` are those
 * with text by theirs, `styles` and `theme` those that say what its text is in.
 */
export function withFieldFonts(parts, styles, theme) {
  const made = new Map();
  let file = null;
  for (const [name, part] of parts) {
    if (!/<w:fld(?:Char|Simple)\b/u.test(part)) continue;
    // One that came with them, as an earlier editor left it.
    const xml = withOwnFonts(part) ?? part, edits = [];
    for (const { code, words, runs } of fieldsOf(xml)) {
      const all = `${words}${pictured(code)}${styled(code, parts, styles)}`;
      if (plain.test(all)) continue;
      file ??= {
        inherited: inheritedFonts(styles),
        serif: inSerif("docx", [...[...parts].map(([one, text]) => ({ name: one, text })), { name: "word/styles.xml", text: styles }, { name: "word/theme/theme1.xml", text: theme }]),
      };
      for (const run of runs) {
        const latin = (fonts) => latinFont(fonts, theme), own = latin(run.fonts?.attributes ?? "");
        const inherited = own ? "" : file.inherited(run, latin) || latin('w:asciiTheme="minorHAnsi"');
        const faces = fieldFaces(all, { own: own || inherited, eastAsian: eastAsianFont(run.fonts?.attributes ?? ""), serif: file.serif });
        if (faces) edits.push(drawnIn(run, faces, own, inherited, inEastAsian(all) ? file.inherited(run, eastAsianFont) : null));
      }
    }
    if (!edits.length && xml === part) continue;
    let at = 0, out = "";
    for (const edit of edits.sort((one, other) => one.at - other.at)) {
      out += xml.slice(at, edit.at) + edit.words;
      at = edit.end;
    }
    made.set(name, out + xml.slice(at));
  }
  return made;
}
