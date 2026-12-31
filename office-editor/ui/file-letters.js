// What an Office file's text is written with, read of its parts before it opens: its letters, by which the faces it is
// drawn with are chosen (fonts.js). A font's name or a language marked is no letter: Word marks each document in a
// Chinese or Japanese its writer's computer has, and names a Japanese font for a Korean text's East Asian letters.

/** The parts an engine draws words of: all of a document's or a deck's but those that only say how it looks, whatever a part is named. */
const drawn = {
  docx: /^word\/(?!(?:styles|stylesWithEffects|settings|webSettings|fontTable|theme|glossary|_rels)\b)[^]*\.xml$/u,
  pptx: /^ppt\/(?!(?:theme|_rels|presProps|viewProps|tableStyles)\b)(?![^]*\/_rels\/)[^]*\.xml$/u,
};
export const hasWords = (kind, name) => Boolean(drawn[kind]?.test(name));

const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** A part's words as they are read: a letter may be written by its number. */
export const unescaped = (words) => (words.includes("&")
  ? words.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/giu, (all, ten, sixteen, name) => {
    const code = name ? 0 : parseInt(ten ?? sixteen, ten ? 10 : 16);
    return name ? named[name.toLowerCase()] ?? all : code <= 0x10FFFF ? String.fromCodePoint(code) : all;
  }) : words);

/** What a paragraph's runs say. */
const runs = /<[wa]:t(?:\s[^>]*)?>([^<]*)<\//gu;
/** Words that are no run's: a chart's, a formula's, a comment's; the mark before a list's paragraphs, an old form's choices, a drawing's of lettering, who wrote a comment or a change. */
const others = [
  /<(?:\w+:)?(?:t|v|text|delText|author)(?:\s[^>]*)?>([^<]*)<\//gu, /<w:lvlText\b[^>]*?\bw:val="([^"]*)"/gu, /<a:buChar\b[^>]*?\bchar="([^"]*)"/gu, /<w:listEntry\b[^>]*?\bw:val="([^"]*)"/gu,
  /<v:textpath\b[^>]*?\bstring="([^"]*)"/gu, /\bw:(?:author|initials)="([^"]*)"/gu, /<(?:p|p188):(?:cmAuthor|author)\b[^>]*?\bname="([^"]*)"/gu,
];

/**
 * The letters lists', notes' and pages' numbers are counted in, which no part writes: by the names formats go by, a
 * document's (w:numFmt) and a deck's (buAutoNum). A few of each, and among them one that a face with a language's most
 * used letters alone lacks (common-letters.js) where the format counts in any: it is by these that the whole one is read.
 */
const counted = [
  [/^(?:aiueo|iroha)/iu, "あア"], [/^(?:ganada|chosung)/iu, "가ㄱ"], [/^korean/iu, "일"], [/^koreandigital2$/iu, "一"],
  [/^japanese|^ea1jpn/iu, "一あ"], [/^japaneselegal/iu, "壱"],
  [/^(?:chinese|taiwanese|ideograph)|^ea1ch/iu, "一"], [/^ideographlegal/iu, "貳柒"], [/^chineselegal/iu, "贰"],
  [/circlechinese|^ideographenclosed/iu, "㊀"], [/^decimalfullwidth|dbperiod$|dbplain$/iu, "１"], [/^thai/iu, "ก"], [/^hindi/iu, "अ"],
  [/^(?:arabic(?:alpha|abjad))|^arabic[12]/iu, "أ"], [/^hebrew/iu, "א"], [/enclosedcircle|^circlenum/iu, "①"], [/enclosed(?:fullstop|paren)/iu, "⑴"],
];
const formats = /<w:(?:numFmt|pgNumType)\b[^>]*?\bw:(?:val|fmt)="(\w+)"|<a:buAutoNum\b[^>]*?\btype="(\w+)"/gu;
/** The letters of the formats named in some words. */
export const countedIn = (names) => names.flatMap((name) => counted.filter(([format]) => format.test(name)).map(([, letters]) => letters)).join("");

/** Fields that draw what their code says, as a letter in a circle does (EQ), up to where the code ends; and the code's words there, in as many runs as it is. */
const equations = /<w:instrText(?:\s[^>]*)?>\s*EQ\b(?:(?!<w:fldChar\b)[^]){0,20000}|<w:fldSimple\b[^>]*?\bw:instr="\s*EQ\b[^"]*"/giu;
const codes = /<w:instrText(?:\s[^>]*)?>([^<]*)<\/|\bw:instr="([^"]*)"/gu;

const matched = (xml, expression) => [...xml.matchAll(expression)].map((found) => unescaped(found.slice(1).find((words) => words !== undefined) ?? ""));

/** A part's words: `runs`, those of its paragraphs, by which a file's letters are counted; and `all`, with everything else drawn of it. */
export function wordsOf(xml) {
  const said = matched(xml, runs).join("\n");
  const drawnBy = [...xml.matchAll(equations)].flatMap(([equation]) => matched(equation, codes));
  return { runs: said, all: [said, ...others.flatMap((expression) => matched(xml, expression)), ...drawnBy, countedIn(matched(xml, formats))].join("\n") };
}

/** The letters of some words, each once: a long document's are few. Not the plain ones every face has. */
export const lettersIn = (words) => [...new Set(words.match(/[^\u0000-\u024F]/gu) ?? [])].join("");
/** Adds to `letters` those of a part of a workbook as it is written, which may be a hundred megabytes: with no copy made of it. */
export function lettersOfCells(xml, letters) {
  for (const [words] of xml.matchAll(/[\u0250-\uFFFF]+/g)) for (const letter of words) letters.add(letter);
  for (const [number] of xml.matchAll(/&#\w{1,8};/gu)) for (const letter of lettersIn(unescaped(number))) letters.add(letter);
}
