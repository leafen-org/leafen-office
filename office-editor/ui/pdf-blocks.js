// The spreadsheet's PDF pages read as the engine draws them: each cell's text a block of its own, `q`, the cell's clip,
// then its colours, text objects and the lines drawn under and through them, `Q`; within the clip of the part of the
// sheet the page prints. pdf-book.js finds each block its cell, and pdf-set.js sets its text anew.
import { codeUnits, contentTokens } from "./pdf-file.js";
import { givenWidth, literalBytes, standardWidth } from "./pdf-lines.js";

/** The letters 128 to 159 of the standard fonts' encoding (WinAnsi), as text. */
const winAnsiHigh = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";

/** The text of a standard font's bytes: WinAnsi's, or with `latin` those of the font of the Latin Extended-A letters, whose byte 128 + n is U+0100 + n. */
export const standardText = (codes, latin) => codes.map((code) => {
  if (latin && code >= 128) return String.fromCharCode(code + 0x80);
  return code >= 128 && code < 160 ? winAnsiHigh[code - 128] : String.fromCharCode(code);
}).join("");

/** A string operand's bytes: a hex string's digits in pairs, a literal string's escapes read. */
export function stringBytes(word) {
  if (!word.startsWith("<")) return literalBytes(word.slice(1, -1));
  return (word.slice(1, -1).replace(/\s+/gu, "").match(/../gu) ?? []).map((pair) => Number.parseInt(pair, 16));
}

/**
 * A string shown in `font`, one of a page's (pdf-fonts.js pagesOf): its text, the standard font it is in, where it is in
 * one, and how wide the engine measured it, in thousandths of its size (the least and the most, where a letter's width
 * isn't known); null in a font this doesn't know.
 */
export function shownIn(font, word, { name, standard, extended, given }) {
  if (font === `/${name}`) {
    if (!word.startsWith("<")) return null;
    const text = String.fromCharCode(...codeUnits(word.slice(1, -1))), wide = [...text].length * 1000;
    return { text, measured: [wide, wide] };
  }
  if (!standard.has(font) && !extended.has(font)) return null;
  const codes = stringBytes(word), measured = given.has(font) ? givenWidth(given.get(font), codes) : standardWidth(standard.get(font), codes);
  return { face: standard.get(font) ?? extended.get(font), text: standardText(codes, !standard.has(font)), measured };
}

const colours = { rg: 3, g: 1, k: 4, RG: 3, G: 1, K: 4 };

/**
 * A page's blocks of text and the clips outside them, `areas`: each block's place in the content (`from`, after its
 * clip, and `to`, its `Q`), its clip ([left, bottom, right, top]), how many strings it has in the Chinese-collection font
 * (`runs`, which pdf-fonts.js counts), and its text objects: each with the colour before it, its matrix, its strings
 * (`font`, `size` as written, `text` and `measured`) and the straight lines drawn after it. A block of anything else is
 * left out, and so is one with a string this can't read.
 */
export function textBlocks(content, fonts) {
  const blocks = [], areas = [], open = [], operands = [];
  let rectangle = null, font = "", size = "";
  const token = contentTokens(), numbers = (count) => operands.slice(-count).map(Number);
  for (let found = token.exec(content); found; found = token.exec(content)) {
    const word = found[0], first = word.charCodeAt(0);
    if (first <= 32 || word.startsWith("%")) continue;
    if (!/^[A-Za-z'"*]/u.test(word) || /^(true|false|null)$/u.test(word)) {
      operands.push(word);
      continue;
    }
    const block = open.at(-1);
    if (word === "q") {
      if (block) block.plain = false;
      open.push({ from: -1, clip: null, plain: true, objects: [], runs: 0, fill: null, stroke: {}, segment: null });
    } else if (word === "Q") {
      const closed = open.pop();
      if (closed?.plain && closed.clip && closed.objects.length) blocks.push({ from: closed.from, to: found.index, clip: closed.clip, objects: closed.objects, runs: closed.runs });
      else if (closed?.clip && open.length === 0) areas.push(closed.clip);
    } else if (word === "re") rectangle = numbers(4);
    else if (!block) {
      if (word === "Tf") [font, size] = operands.slice(-2);
    } else if (word === "W" || word === "W*") {
      const [x, y, width, height] = rectangle ?? [];
      if (block.clip || !rectangle) block.plain = false;
      else block.clip = [Math.min(x, x + width), Math.min(y, y + height), Math.max(x, x + width), Math.max(y, y + height)];
    } else if (word === "n") block.from = found.index + 1;
    else if (/^(?:rg|g|k)$/u.test(word)) block.fill = `${operands.slice(-colours[word]).join(" ")} ${word}`;
    else if (/^(?:RG|G|K)$/u.test(word)) block.stroke = { ...block.stroke, colour: `${operands.slice(-colours[word]).join(" ")} ${word}` };
    else if (word === "w") block.stroke = { ...block.stroke, width: operands.at(-1) };
    else if (word === "d") block.stroke = { ...block.stroke, dashes: operands.join(" ") };
    else if (word === "BT") block.objects.push({ fill: block.fill, matrix: null, strings: [], lines: [] });
    else if (word === "Tf") [font, size] = operands.slice(-2);
    else if (word === "Tm") {
      const object = block.objects.at(-1);
      if (!object || object.matrix) block.plain = false;
      else object.matrix = numbers(6);
    } else if (word === "Tj") {
      const object = block.objects.at(-1), string = shownIn(font, operands.at(-1), fonts);
      if (font === `/${fonts.name}`) block.runs += 1;
      if (!object?.matrix || !string) block.plain = false;
      else object.strings.push({ font, size: Number(size), ...string });
    } else if (word === "m") block.segment = numbers(2);
    else if (word === "l") block.segment = block.segment && [...block.segment, ...numbers(2)];
    else if (word === "S") {
      const object = block.objects.at(-1), line = block.segment;
      if (!object || line?.length !== 4 || line[1] !== line[3]) block.plain = false;
      else object.lines.push({ ...block.stroke, y: line[1] });
      block.segment = null;
    } else if (word !== "ET") block.plain = false;
    operands.length = 0;
  }
  return { blocks, areas };
}
