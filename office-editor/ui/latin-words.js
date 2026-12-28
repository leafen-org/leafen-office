// The English words in a document of a language written in other letters. A Word file says one language for its Latin
// letters and others for the East Asian and right-to-left ones. Leafen's own Korean, Japanese and Chinese documents said
// theirs for the Latin letters too, as other programs' do, and a Russian or a Greek one has no other place to say it. The
// word processor goes by that one, and checks English alone: every English word in such a document was passed over, and
// none of what it puts right as one types was. So it is handed the file with English said of them — it takes a word in
// other letters for no English one, and leaves it —, and the file saved says what it said.
const english = "en-US";

/** A styles part's default language for its Latin letters, among what every paragraph without its own starts as. */
const latin = /(<w:docDefaults\b(?:(?!<\/w:docDefaults>)[\s\S])*?<w:lang\b[^>]*?\bw:val=")([^"]*)(")/u;

/** Whether a language ("ko-KR", "ru") is written in other letters than the Latin ones. */
function inOtherLetters(tag) {
  try {
    return (new Intl.Locale(tag).maximize().script ?? "Latn") !== "Latn";
  } catch {
    return false;
  }
}

const said = (xml) => latin.exec(xml)?.[2] ?? "";

/** The styles part as the word processor is to read it; null where its own language is one of Latin letters. */
export const withEnglishWords = (xml) => (inOtherLetters(said(xml)) ? xml.replace(latin, `$1${english}$3`) : null);

/** The styles part of a save (`now`) with the language the file had said (`was`), where that is what the engine was handed instead; null where it says it. */
export const withOwnLanguage = (was, now) => {
  const own = said(was);
  return inOtherLetters(own) && said(now) === english ? now.replace(latin, (all, before, tag, after) => `${before}${own}${after}`) : null;
};
