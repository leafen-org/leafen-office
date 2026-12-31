// How the spreadsheet's engine writes a cell's words on the screen, for its PDF to have them so (pdf-set.js): which
// digits of a number in the General format its cell has room for, and where a text is broken into rows. The engine's print
// goes by the same rules with other widths, its standard fonts', and wrote 11111110 as 1.1E+07 in a column it fits.

/** A number's digits without the zeros at the end of its fraction. */
const trimmed = (text) => (text.includes(".") ? text.replace(/\.?0+$/u, "") : text);

/**
 * A number in the General format in `most` characters, with as many of its digits as go in them, its point written
 * `point`: as an exponent where it is a large or a small one, or has no room; null where it has none however it is written.
 */
export function generalFit(number, most, point = ".") {
  // Halves are of the number as it is written, 359.95, not of what is nearest to it here.
  const sign = number < 0 ? "-" : "", size = Math.abs(number) * (1 + 1e-15), room = most - sign.length;
  if (!Number.isFinite(size)) return null;
  if (!size) return room >= 1 ? "0" : null;
  const power = Number(size.toExponential().split("e")[1]), pointed = (text) => `${sign}${text.replace(".", point)}`;
  if (power >= -4 && power < 11) {
    const digits = Math.max(1, power + 1), text = digits > room ? "" : trimmed(size.toFixed(Math.max(0, room - digits - 1)));
    if (text && text !== "0" && text.length <= room) return pointed(text);
  }
  const tail = Math.max(2, String(Math.abs(power)).length) + 2;
  for (const places of [Math.max(0, room - tail - 2), 0]) {
    const [first, exponent] = size.toExponential(Math.min(20, places)).split("e"), text = `${trimmed(first)}E${exponent[0]}${exponent.slice(1).padStart(2, "0")}`;
    if (text.length <= room) return pointed(text);
  }
  return null;
}

/** Chinese characters and kana, between which a row may end; not before one of these. */
const eastAsian = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\u{2b740}-\u{2b81f}]/u;
const notFirst = new Set(")]）］｝〕〉》」』】〙〗〟'\"｠»ヽヾーァィゥェォッャュョヮヵヶぁぃぅぇぉっゃゅょゎゕゖㇰㇱㇲㇳㇴㇵㇶㇷㇸㇹㇺㇻㇼㇽㇾㇿ々〻‐゠–〜?!？！‼⁇⁈⁉・、:;,。.，．：；％…");
const mark = /[!-/:-@[-`{-~]/u;

/**
 * Where a text of `letters` is broken into rows of `width`: each row's first letter and the one after its last. `place`
 * says where each begins in its line of the text and where it ends. A row ends after its last space, or beside a Chinese
 * character or kana; one with neither after a hyphen, else after another mark, else where it is full.
 */
export function rowsOf(letters, width, place) {
  const rows = [];
  for (let from = 0; from <= letters.length;) {
    const found = letters.indexOf("\n", from), end = found < 0 ? letters.length : found;
    let start = from, last = {};
    for (let at = from; at < end; at += 1) {
      if (place[at].end - place[start].at > width) {
        const word = Math.max(last.word ?? -1, last.before ?? -1), kept = word >= start ? word : [last.hyphen, last.mark, last.any].find((one) => one >= start);
        if (kept !== undefined) {
          rows.push([start, kept + 1]);
          start = kept + 1;
        }
      }
      const letter = letters[at], next = at + 1 < end ? letters[at + 1] : "";
      if (/\s/u.test(letter) && letter !== "\u00a0") last.word = at;
      else if (eastAsian.test(letter) && !notFirst.has(next)) last.word = at;
      else if (letter === "-") last.hyphen = at;
      else if (mark.test(letter)) last.mark = at;
      else if (eastAsian.test(next)) last.before = at;
      last.any = at;
    }
    rows.push([start, end]);
    from = end + 1;
  }
  return rows;
}
