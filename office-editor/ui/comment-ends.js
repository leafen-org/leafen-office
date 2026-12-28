// A comment in a document is on the words from a mark where they begin to one where they end, and it is the second that
// says there is a comment at all: a file with the first alone has one for the word processor here, which shows it on all
// the rest of its paragraph, and none for any other program. The engine takes a mark away with the words written over it,
// and so whoever was sent the document had lost what someone had said, with nothing to tell the one who sent it. So as
// the file is saved a comment that has only its beginning ends where it is shown to: with its paragraph. One that has only
// its end is the other way about, there for every other program and not shown here when the file is opened again: it
// begins where it ends.
import { bytesOf } from "./zip-parts.js";

const parts = /^word\/(?:document|footnotes|endnotes|header\d*|footer\d*)\.xml$/u;
const starts = /<w:commentRangeStart\b[^>]*\bw:id="(\d+)"[^>]*>/gu;

/** Where the paragraph `at` is in ends, before its closing tag; one in a text box within it is its own. */
function endOfParagraph(xml, at) {
  const tags = /<w:p(?:\s[^>]*)?>|<\/w:p>/gu;
  tags.lastIndex = at;
  let depth = 0;
  for (let tag = tags.exec(xml); tag; tag = tags.exec(xml)) {
    if (tag[0].endsWith("/>")) continue;
    if (!tag[0].startsWith("</")) depth += 1;
    else if (depth === 0) return tag.index;
    else depth -= 1;
  }
  return -1;
}

/** The parts of a save with comments that have one of their marks alone, each as it is to be. */
export async function commentEnds(now) {
  const changed = [];
  if (!now.files["word/comments.xml"]) return changed;
  for (const name of Object.keys(now.files).filter((name) => parts.test(name))) {
    let xml = new TextDecoder().decode(await bytesOf(now, name));
    const ended = new Set([...xml.matchAll(/<w:commentReference\b[^>]*\bw:id="(\d+)"/gu)].map(([, id]) => id));
    const open = [...xml.matchAll(starts)].filter(([, id]) => !ended.has(id));
    const begun = new Set([...xml.matchAll(starts)].map(([, id]) => id));
    // From the last, so that where the others are stays so.
    for (const { 0: start, 1: id, index } of open.reverse()) {
      const end = endOfParagraph(xml, index + start.length);
      if (end < 0) continue;
      const mark = xml.includes(`<w:commentRangeEnd w:id="${id}"`) ? "" : `<w:commentRangeEnd w:id="${id}"/>`;
      xml = `${xml.slice(0, end)}${mark}<w:r><w:commentReference w:id="${id}"/></w:r>${xml.slice(end)}`;
    }
    const both = xml.replace(/<w:commentRangeEnd\b[^>]*\bw:id="(\d+)"[^>]*>/gu, (end, id) => (begun.has(id) || !ended.has(id) ? end : `<w:commentRangeStart w:id="${id}"/>${end}`));
    if (open.length || both !== xml) changed.push([name, both]);
  }
  return changed;
}
