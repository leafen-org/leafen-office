// Hangul's, Japanese's and Chinese's faces (fonts.js): their files, the fonts of Office's they stand for by what the
// names say, and which a file or what is written in it needs.
import { charactersOf, common, isCommon } from "./common-letters.js";

/** A face's files, regular and bold. */
export const two = (folder, name, format = "ttf") => ["Regular", "Bold"].map((face) => `${folder}/${name}-${face}.${format}`);

/**
 * Hangul, and the Chinese characters written among it, in a plain face or in
 * one with serifs. An engine draws text in a Korean font it hasn't in the face
 * of the font's kind it has, where the font's name says the kind. Which face
 * is for the rest is by what is handed to it, and when (`inSerif`).
 */
export const hangul = {
  sans: ["noto-sans-kr-2.004/NotoSansKR-Regular.otf", "noto-sans-kr-2.004/NotoSansKR-Bold.otf"],
  serif: ["noto-serif-kr-2.003/NotoSerifKR-Regular.otf", "noto-serif-kr-2.003/NotoSerifKR-Bold.otf"],
};

/**
 * The Korean fonts most files name, of each kind: a face is handed under the names of its kind too (fonts.js namesFor).
 * An engine draws the Hangul of a font it hasn't in the face of its kind, but its Latin letters and numbers in whatever
 * stands for any font: a date in 맑은 고딕 had numbers with serifs, and one in 바탕 had them without.
 */
export const koreanNames = {
  sans: [
    "맑은 고딕", "Malgun Gothic", "굴림", "Gulim", "굴림체", "GulimChe", "돋움", "Dotum", "돋움체", "DotumChe", "나눔고딕", "NanumGothic", "Nanum Gothic",
    "나눔고딕코딩", "함초롬돋움", "HCR Dotum", "본고딕", "HY헤드라인M", "Apple SD Gothic Neo",
  ],
  serif: [
    "바탕", "Batang", "바탕체", "BatangChe", "궁서", "Gungsuh", "궁서체", "GungsuhChe", "나눔명조", "NanumMyeongjo", "Nanum Myeongjo", "함초롬바탕", "HCR Batang",
    "휴먼명조", "HY견명조", "HY신명조", "본명조",
  ],
};

/**
 * Japanese and Chinese in plain faces, which the package carries, and in faces
 * with serifs, which it doesn't: the server reads those from their maker once,
 * as fetched-fonts.json names them, and keeps them (the user's choice,
 * 2026-12-14). As with Hangul, a file is handed the face most of its Japanese
 * or Chinese is set in first and the other where some is set in that; the
 * plain face draws it too where the server couldn't read the other.
 */
export const cjk = {
  ja: two("noto-sans-jp-2.004", "NotoSansJP", "otf"),
  hans: two("noto-sans-sc-2.004", "NotoSansSC", "otf"),
  hant: two("noto-sans-tc-2.004", "NotoSansTC", "otf"),
};
const fetched = (folder, name) => ["Regular", "Bold"].map((face) => `${folder}/${name}-${face}.otf`);
export const cjkSerif = {
  ja: fetched("noto-serif-jp-2.003", "NotoSerifJP"),
  hans: fetched("noto-serif-sc-2.003", "NotoSerifSC"),
  hant: fetched("noto-serif-tc-2.003", "NotoSerifTC"),
};
export const facesOf = (lang, serif) => (serif ? [...cjkSerif[lang], ...cjk[lang]] : cjk[lang]);

/** The faces kept with the letters most used alone too (common-letters.js), by their language: not those the server reads from their maker. */
export const keptCommon = { ko: [...hangul.sans, ...hangul.serif], ...cjk };
/** Of some faces' files, those that lack one of `letters` where they are read so. */
export const lackedBy = (files, letters) => Object.entries(keptCommon).flatMap(([lang, own]) => {
  const some = own.filter((file) => files.includes(file));
  return some.length && [...letters].some((letter) => !isCommon(lang, letter)) ? some : [];
});
/** And those that lack none, which are read so for a file with these letters. */
export const commonOf = (files, letters) => {
  const lacked = lackedBy(files, letters);
  return Object.values(keptCommon).flat().filter((file) => files.includes(file) && !lacked.includes(file));
};

/** Office's Japanese and Chinese fonts, by what their names say: their language, and whose files a run set in one wants. */
export const cjkNames = [
  { lang: "ja", names: /明朝|mincho/iu, files: facesOf("ja", true) },
  { lang: "ja", names: /ゴシック|游|メイリオ|meiryo|ms p?gothic|yu gothic|hiragino|bizud/iu, files: cjk.ja },
  { lang: "hant", names: /細明|新細明|標楷|mingliu|dfkai|kaiu/iu, files: facesOf("hant", true) },
  { lang: "hant", names: /正黑|jhenghei/iu, files: cjk.hant },
  { lang: "hans", names: /宋体|仿宋|楷体|simsun|nsimsun|fangsong|kaiti/iu, files: facesOf("hans", true) },
  { lang: "hans", names: /黑体|微软雅黑|等线|simhei|yahei|dengxian/iu, files: cjk.hans },
];

/** The Korean, Japanese and Chinese faces with serifs, by what their names say. */
export const serifNames = /바탕|명조|궁서|본명조|batang|my(?:e|u)(?:ongjo|ngjo)|gungsuh|noto serif|source han serif|mincho|明朝|simsun|宋|song|細明|mingliu|仿宋|fangsong|楷|kai/iu;

/** Korean fonts without serifs, by what their names say. */
export const koreanSans = /고딕|굴림|돋움|맑은|나눔|gothic neo|gulim|dotum|malgun|nanum|noto sans (?:cjk )?kr/iu;
export const hangulName = /[가-힣]/u;

/** Whose files a Korean font's text wants, by what its name says; null for a font that isn't one. */
export const koreanFaces = (name) => {
  if (serifNames.test(name) && (hangulName.test(name) || /batang|myeongjo|myungjo|gungsuh|serif (?:cjk )?kr|han serif k\b/iu.test(name))) return hangul.serif;
  return koreanSans.test(name) || hangulName.test(name) ? hangul.sans : null;
};

const hangulLetters = (text) => (text.match(/[가-힣]/gu) ?? []).length;
const latinLetters = (text) => (text.match(/[0-9A-Za-z]/gu) ?? []).length;
const cjkLetters = (text) => (text.match(/[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF]/gu) ?? []).length;
const attribute = (xml, name) => new RegExp(`\\b${name}="([^"]+)"`, "u").exec(xml)?.[1];

/** What a theme calls the East Asian letters of a language, for its font of them. */
const themeLetters = { ko: "Hang", ja: "Jpan", hans: "Hans", hant: "Hant" };

/** The fonts a theme sets body text in, or its headings (`major`). */
const themeFonts = (xml, major) => (major ? /<a:majorFont>[\s\S]*?<\/a:majorFont>/u : /<a:minorFont>[\s\S]*?<\/a:minorFont>/u).exec(xml)?.[0] ?? "";

/**
 * What a theme sets body text's East Asian letters in, or its headings' (`major`): its one font for all of them, else
 * its font for those of a document's `language`, Hangul's where that says none.
 */
const themeFace = (xml, { major = false, language = "" } = {}) => {
  const fonts = themeFonts(xml, major), letters = themeLetters[langsOf([language])[0]] ?? "Hang";
  return /<a:ea typeface="([^"]+)"/u.exec(fonts)?.[1] ?? new RegExp(`script="${letters}" typeface="([^"]+)"`, "u").exec(fonts)?.[1];
};

/** What a theme sets body text's Latin letters in, or its headings' (`major`). */
const themeLatin = (xml, major) => /<a:latin typeface="([^"]+)"/u.exec(themeFonts(xml, major))?.[1];

/** The font some of a document's XML names for East Asian letters — not the language it marks them in —, one said as the theme's by the theme's name. */
const wordFace = (xml, inTheme) => {
  const fonts = /<w:rFonts\b[^>]*>/u.exec(xml)?.[0] ?? "";
  const called = attribute(fonts, "w:eastAsiaTheme");
  return (called && inTheme(called.startsWith("major"))) || attribute(fonts, "w:eastAsia");
};

/** The font it names for Latin letters and numbers, so too: the theme's for Latin ones, or for East Asian ones. */
const wordLatin = (xml, inTheme, latinInTheme) => {
  const fonts = /<w:rFonts\b[^>]*>/u.exec(xml)?.[0] ?? "";
  const called = attribute(fonts, "w:asciiTheme"), major = called?.startsWith("major");
  return (called && (called.endsWith("EastAsia") ? inTheme(major) : latinInTheme(major))) || attribute(fonts, "w:ascii");
};

/**
 * Whether a file's Hangul, and its kana and Chinese characters, go to the face
 * with serifs first, and whether to the other too: each run's letters by the
 * font it names, or where it names none by the file's own — a document's
 * default paragraph style or its defaults, else the theme's. Kana and Chinese
 * characters by which kind most are. The Latin letters and numbers in a Korean
 * font are its face's too (`koreanNames`), so they want the other as Hangul
 * does. Hangul in a font whose name says no kind,
 * as Arial, is drawn in the first face handed over in a document: the plain one
 * wherever some isn't in serifs; and in a presentation in the plain one where
 * it has it, which it has always, for a title nothing is written in yet too,
 * unless its theme's own font has serifs. Hangul set in the theme's font is by
 * the one it has for Hangul, whichever language the document is marked in: the
 * most of those a program makes are of a template marked in Japanese, whose
 * font for that, ＭＳ 明朝, has no Hangul, and theirs is 맑은 고딕.
 */
export function inSerif(kind, xml) {
  const theme = xml.find(({ name }) => name.includes("/theme/"))?.text ?? "";
  // A document's own language: which of the theme's fonts for each language Word sets its text in.
  const language = attribute(/<w:themeFontLang\b[^>]*>/u.exec(xml.find(({ name }) => name === "word/settings.xml")?.text ?? "")?.[0] ?? "", "w:eastAsia");
  const inTheme = (major) => themeFace(theme, { major, language }), latinInTheme = (major) => themeLatin(theme, major);
  const hangulInTheme = (major) => themeFace(theme, { major });
  let own = inTheme(false), ownHangul = hangulInTheme(false), ownLatin = latinInTheme(false);
  if (kind === "docx") {
    const styles = xml.find(({ name }) => name === "word/styles.xml")?.text ?? "";
    const normal = /<w:style\b(?=[^>]*w:type="paragraph")(?=[^>]*w:default="(?:1|true)")[\s\S]*?<\/w:style>/u.exec(styles)?.[0] ?? "";
    const defaults = /<w:rPrDefault>[\s\S]*?<\/w:rPrDefault>/u.exec(styles)?.[0] ?? "";
    own = wordFace(normal, inTheme) ?? wordFace(defaults, inTheme) ?? own;
    ownHangul = wordFace(normal, hangulInTheme) ?? wordFace(defaults, hangulInTheme) ?? ownHangul;
    ownLatin = wordLatin(normal, inTheme, latinInTheme) ?? wordLatin(defaults, inTheme, latinInTheme) ?? ownLatin;
  }
  const [run, words, face, hangulFace, latinFace] = kind === "docx"
    ? [/<w:r[ >][\s\S]*?<\/w:r>/gu, /<w:t[ >][\s\S]*?<\/w:t>/gu, ...[inTheme, hangulInTheme].map((its) => (text) => wordFace(text, its)), (text) => wordLatin(text, inTheme, latinInTheme)]
    : [/<a:r>[\s\S]*?<\/a:r>/gu, /<a:t>[\s\S]*?<\/a:t>/gu, ...["ea", "ea", "latin"].map((script) => (text) => new RegExp(`<a:${script} typeface="([^"+][^"]*)"`, "u").exec(text)?.[1])];
  // Letters with serifs and without: Hangul's, the kana's and Chinese characters', and the Latin ones' in Korean fonts.
  const tally = { hangul: [0, 0], cjk: [0, 0], latin: [0, 0] };
  for (const { name, text } of xml) {
    if (!/document\.xml$|slides\/slide/u.test(name)) continue;
    for (const [one] of text.matchAll(run)) {
      const said = (one.match(words) ?? []).join("");
      tally.hangul[serifNames.test(hangulFace(one) ?? ownHangul ?? "") ? 0 : 1] += hangulLetters(said);
      tally.cjk[serifNames.test(face(one) ?? own ?? "") ? 0 : 1] += cjkLetters(said);
      const korean = koreanFaces(latinFace(one) ?? ownLatin ?? "");
      if (korean) tally.latin[korean === hangul.serif ? 0 : 1] += latinLetters(said);
    }
  }
  const kinds = ([serif, sans]) => ({ serif: serif || sans ? serif > sans : serifNames.test(own ?? ""), both: serif > 0 && sans > 0 });
  const [serif, sans] = tally.hangul, theirs = serifNames.test(ownHangul ?? "");
  const first = kind === "pptx" ? theirs : !sans && (serif > 0 || theirs), other = first ? 1 : 0;
  return { hangul: { serif: first, both: tally.hangul[other] + tally.latin[other] > 0 }, cjk: kinds(tally.cjk) };
}

const count = (text, letters) => (text.match(letters) ?? []).length;
const hangulLetter = /[\u1100-\u11FF\u3131-\u318E\u3200-\u321E\u3260-\u327E\uA960-\uA97C\uAC00-\uD7FB\uFFA0-\uFFDC]/u;
/** Whether some letters are Hangul's. */
export const hasHangul = (letters) => hangulLetter.test(letters);
const kanaLetter = /[\u3041-\u30FA\u30FD-\u30FF\u31F0-\u31FF]/u;
/** Whether some letters are Hangul's, kana or Chinese characters: one of these languages'. */
export const eastAsianLetter = /[\u1100-\u11FF\u3041-\u318E\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7FB\uF900-\uFAFF]/u;
const character = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{323AF}]/gu;
/**
 * The signs each engine's own faces lack which these faces all have: ideographs' punctuation and wide letters, ⑩, ㎡ —
 * in a deck, whose engine has one plain face, →, ■ and the letters of Vietnamese too.
 */
const sign = {
  docx: /[\u210A\u210F\u2127\u2135\u21B8\u21B9\u21C4-\u21C6\u21CB\u21CC\u21E6\u21E9\u21F5\u221D\u2220\u2226\u222C-\u222E\u223D\u224C\u2266\u2267\u2276\u2277\u228A\u228B\u22BF\u22DA\u22DB\u2306\u2307\u2312\u2329\u232A\u23B0\u23B1\u23BE-\u23CC\u23DA\u23DB\u2469-\u24B5\u24D0-\u24E9\u24EB-\u24FF\u25A3-\u25A9\u25B1\u25D0-\u25D3\u25E2-\u25E5\u2601-\u2603\u2609-\u260F\u2616-\u261F\u262F\u2662\u2664\u2667-\u2669\u266C\u266E\u2672-\u267D\u26BD\u26BE\u2702\u271A\u2776-\u277F\u2789-\u2793\u27A1\u2934\u2935\u29BF\u29FA\u29FB\u2B05\u2B07\u2B1A\u2FF0-\u303F\u30FB\u30FC\u3105-\u312F\u3190-\u31E3\u3220-\u325F\u327F-\u33FF\uFE10-\uFE19\uFE30-\uFE61\uFE63-\uFE6B\uFF01-\uFF5A\uFF5C\uFF5E-\uFF9F\uFFE0-\uFFEE\u{1F100}-\u{1F10C}\u{1F110}-\u{1F12E}\u{1F14A}-\u{1F169}\u{1F170}-\u{1F1AC}\u{1F200}-\u{1F202}\u{1F210}-\u{1F251}]/u,
  pptx: /[\u0251\u0261\u02BB\u02CA\u02CB\u02EA\u02EB\u0300-\u030C\u1E3E\u1E3F\u1EA0-\u1EF1\u1EF4-\u1EF9\u2010-\u2012\u2016\u2025\u2027\u2032-\u2035\u203B-\u2042\u2047-\u2051\u20A9-\u20AB\u20DD\u20DE\u2100-\u210F\u2121\u2127-\u212B\u2135-\u213B\u2160-\u217B\u2190-\u2199\u21B8-\u21D4\u21E6-\u21E9\u21F5-\u2200\u2203-\u2205\u2207-\u220B\u2213\u221D\u221F-\u222A\u222C-\u2245\u224C\u2261\u2262\u2266-\u22A5\u22BF\u22DA\u22DB\u22EF\u2305-\u2318\u2329\u232A\u23B0\u23B1\u23BE-\u23CE\u23DA\u23DB\u2423\u2460-\u25C9\u25CB-\u25D3\u25E2-\u25EF\u2600-\u261F\u262F\u2640-\u2642\u2660-\u267D\u26A0\u26BD\u26BE\u2702\u2713\u2776-\u2793\u27A1\u2934\u2935\u29BF\u29FA\u29FB\u2B05-\u2B07\u2B1A\u2E3A\u2E3B\u2FF0-\u303F\u30FB\u30FC\u3105-\u312F\u3190-\u31E3\u3220-\u325F\u327F-\u33FF\uFE10-\uFE19\uFE30-\uFE6B\uFF01-\uFF9F\uFFE0-\uFFEE\u{1F100}-\u{1F1AC}\u{1F200}-\u{1F202}\u{1F210}-\u{1F251}]/u,
};

/** The faces of each, by whichever of its files. */
const facesOwn = { ko: [...hangul.sans, ...hangul.serif], ja: facesOf("ja", true), hant: facesOf("hant", true), hans: facesOf("hans", true) };
const handed = (had) => Object.keys(facesOwn).filter((lang) => facesOwn[lang].some((file) => had.has(file)));

/** The character sets' Chinese characters; Japan's with those of names Windows has beside them, 髙 and 﨑, which its faces have too. */
let characterSets = null;
const sets = () => (characterSets ??= {
  ko: charactersOf("euc-kr", 0xCA, 0xFD), ja: common("ja"),
  hant: charactersOf("big5", 0xA4, 0xF9, [[0x40, 0x7E], [0xA1, 0xFE]]), hans: charactersOf("gb2312", 0xB0, 0xF7),
});
/** Of some Chinese characters, those the faces of these languages may lack: simplified Chinese's have them all. */
const lacking = (characters, langs) => (langs.includes("hans") ? [] : characters.filter((one) => !langs.some((lang) => sets()[lang].has(one))));

/**
 * Whose Chinese characters some are, for the face that draws them as they are written there: the first of `hints` —
 * the languages a file marks or whose fonts it names, or the person's — that has them all, else simplified Chinese,
 * traditional or Japanese, by which has them all. Simplified Chinese's face draws those of none.
 */
function whose(characters, hints) {
  const able = ["hans", "hant", "ja"].filter((lang) => characters.every((one) => sets()[lang].has(one)));
  return hints.find((lang) => able.includes(lang)) ?? able[0] ?? "hans";
}

/** The languages of these faces some language codes are, in their order: a screen's, a browser's, those a file marks. */
export const langsOf = (codes) => [...new Set(codes.map((code) =>
  (/^ko\b/iu.test(code) ? "ko" : /^ja\b/iu.test(code) ? "ja" : /^zh-(?:hant|tw|hk|mo)\b/iu.test(code) ? "hant" : /^zh\b/iu.test(code) ? "hans" : null)).filter(Boolean))];

/**
 * Whether these letters want the faces of a language one of whose fonts a file names: a Korean text's Chinese
 * characters are none of a Japanese font's, which is what some makers' files name for all of East Asia.
 */
export const wants = (lang, letters) => (lang === "ja" ? kanaLetter.test(letters) || (count(letters, character) > 0 && !hangulLetter.test(letters)) : count(letters, character) > 0);

/**
 * The East Asian faces a file needs, the one most of its text is in first, by the letters it has: Hangul's of its kind
 * (`inSerif`), Japanese's where it has kana, and for its Chinese characters those of the language it marks or names a
 * font of (`whose`) — beside Hangul or kana, only for those the faces of these lack, or where a font of that language
 * is named. A language marked alone is its writer's computer's, not the text's: half the English documents Word makes
 * mark one of these, and waited for megabytes of a face nothing in them was drawn with. A file with none of these
 * letters gets the face its person writes in where that is one of these, which what they write is then drawn in at once.
 */
export function eastAsian(kind, { runs, all }, marks, named, serif, language) {
  const names = (lang) => cjkNames.filter((one) => one.lang === lang).some((one) => named.some((name) => one.names.test(name)));
  const hangulCount = count(runs, /[가-힣]/gu), kana = count(runs, /[\u3040-\u30FF]/gu), han = count(runs, character);
  const characters = [...new Set(all.match(character) ?? [])];
  const [own] = langsOf([language]);
  const langs = [];
  if (hangulLetter.test(all)) langs.push("ko");
  if (kanaLetter.test(all)) langs.push("ja");
  if (characters.length) {
    const alone = !langs.length;
    langs.push(...["ja", "hant", "hans"].filter((lang) => !langs.includes(lang) && names(lang) && wants(lang, all)));
    const left = lacking(characters, langs);
    if (left.length || !langs.length) langs.push(whose(alone ? characters : left, [...langsOf(marks), own]));
  }
  if (!langs.length && (own || sign[kind].test(all))) langs.push(own ?? "ko");
  // The kind most of it is in first; the other after it where some is in that, or where the first is
  // one the server reads, which might not come.
  const both = (withSerifs, plain, { serif: first, both: also }, read = false) =>
    (first ? [...withSerifs, ...(also || read ? plain : [])] : [...plain, ...(also ? withSerifs : [])]);
  const weights = { ko: hangulCount + 0.5, ja: kana + han / 2, hant: kana ? han / 2 : han, hans: (kana ? han / 2 : han) - (langs.includes("hant") ? 1 : 0) };
  return [...new Set(langs)].sort((a, b) => weights[b] - weights[a])
    .flatMap((lang) => (lang === "ko" ? both(hangul.serif, hangul.sans, serif.hangul) : langs.length === 1 && !characters.length && !kana ? cjk[lang] : both(cjkSerif[lang], cjk[lang], serif.cjk, true)));
}

/**
 * The faces that draw what is written since a file opened, in these scripts, where those it was handed (`had`) don't:
 * Hangul's, Japanese's for kana, and for Chinese characters those of whose they are (`whose`, by the languages of
 * `hints`). Kana and signs are in all of them.
 */
export function eastAsianWritten(kind, text, had, hints) {
  const langs = handed(had), files = [];
  if (hangulLetter.test(text) && !langs.includes("ko")) files.push(...hangul.sans);
  const characters = text.match(character) ?? [];
  const left = lacking(characters, langs);
  if (left.length) files.push(...cjk[whose(left, hints)]);
  else if (!langs.length && !files.length && (kanaLetter.test(text) || sign[kind].test(text))) {
    files.push(...(kanaLetter.test(text) ? cjk.ja : hints[0] && hints[0] !== "ko" ? cjk[hints[0]] : hangul.sans));
  }
  return files;
}
