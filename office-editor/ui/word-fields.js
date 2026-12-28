// A Word file's fields read of its parts: a date, a property, what a reference points at. The engine draws each whole,
// as one thing in the line (field-fonts.js).

import { unescaped } from "./file-letters.js";

/** Fields the engine lays out as the text around them, each letter in its font. */
const asText = /^\s*(?:HYPERLINK|TOC|ADDIN)\b/iu;
const token = /<(\/?)w:(p|pStyle|pPrChange|r|rPr|rPrChange|rStyle|rFonts|t|fldChar|fldSimple|instrText)(?=[\s/>])([^>]*?)(\/?)>/gu;
export const attribute = (attributes, name) => new RegExp(`\\bw:${name}="([^"]*)"`, "u").exec(attributes)?.[1];

/**
 * A part's fields, each with its code and the runs that hold its result, with where their fonts are named and the styles
 * they are in, a run's own and its paragraph's (`within`): of those within another only the outer, which the engine draws
 * whole; none that goes on into another paragraph, which is text to it.
 */
export function fieldsOf(xml) {
  const fields = [], paragraphs = [], runs = [];
  let from = 0, reading = null;
  const drawn = (open) => open.find((field) => field.result && !asText.test(field.code));
  for (const { 0: whole, 1: closing, 2: name, 3: attributes, 4: empty, index: at } of xml.matchAll(token)) {
    const end = at + whole.length, paragraph = paragraphs.at(-1), open = paragraph?.fields ?? [], run = runs.at(-1);
    if (name === "p" && !empty) closing ? paragraphs.pop() : paragraphs.push({ fields: [], style: null });
    else if (name === "pStyle" && paragraph) paragraph.style ??= attribute(attributes, "val") ?? "";
    // What it was before a change that is suggested says nothing of it.
    else if (name === "pPrChange" && paragraph) paragraph.style ??= "";
    else if (name === "r" && !empty) closing ? runs.pop() : runs.push({ start: end, properties: null, fonts: null, style: "", within: paragraph?.style ?? "", changed: false, had: false });
    else if (name === "rPr" && run && !run.changed && !closing && !run.properties) run.properties = { at, end, empty: Boolean(empty) };
    else if (name === "rPrChange" && run) run.changed = true;
    else if (name === "rStyle" && run?.properties && !run.changed) run.style ||= attribute(attributes, "val") ?? "";
    else if (name === "rFonts" && run?.properties && !run.changed && !closing) run.fonts ??= { at, end, attributes };
    else if ((name === "t" || name === "instrText") && !empty) {
      if (!closing) [from, reading] = [end, name];
      else if (reading === name) {
        const words = unescaped(xml.slice(from, at)), inner = open.at(-1);
        if (name === "instrText") inner && !inner.result && (inner.code += words);
        else {
          const field = drawn(open);
          if (field && run) (field.words += words, run.had || (run.had = true, field.runs.push(run)));
        }
        reading = null;
      }
    } else if (name === "fldSimple" && !empty) {
      if (closing) finish(open);
      else open.push({ code: unescaped(attribute(attributes, "instr") ?? ""), result: true, words: "", runs: [] });
    } else if (name === "fldChar") {
      const type = attribute(attributes, "fldCharType");
      if (type === "begin") open.push({ code: "", result: false, words: "", runs: [] });
      else if (type === "separate" && open.length) open.at(-1).result = true;
      else if (type === "end") finish(open);
    }
  }
  function finish(open) {
    const field = open.pop();
    if (field?.runs.length) fields.push(field);
  }
  return fields;
}

/** The letters of a date's picture, which its day is written with as the file opens: "yyyy년 M월 d일". */
export const pictured = (code) => (/^\s*(?:DATE|TIME|CREATEDATE|SAVEDATE|PRINTDATE)\b/iu.test(code) ? /\\@\s*(?:"([^"]*)"|(\S+))/u.exec(code)?.slice(1).join("") ?? "" : "");
