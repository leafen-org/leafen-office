// The comments a Word file holds and the words each is on, read from its
// bytes (word/comments.xml and word/document.xml): what Compare documents'
// "Include comments from the selected document" brings into the comparison.
// The file is read as a zip here, its parts inflated by the browser's own
// DecompressionStream; a part kept otherwise than stored or deflated (or a
// zip64 file) has no comments read.
import { googleWrote } from "@leafen/shared-web/googleWrote";
import { zipOf } from "@leafen/shared-web/zipParts";
import { entriesOf, partOf } from "./zip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
/** Where Word keeps when a comment was written by universal time: by a name of its own, which each comment's last paragraph has. */
export const W14 = "http://schemas.microsoft.com/office/word/2010/wordml";
/** Where it keeps what a comment is an answer to, and whether it is resolved: by the same name. */
const W15 = "http://schemas.microsoft.com/office/word/2012/wordml";
const W16CID = "http://schemas.microsoft.com/office/word/2016/wordml/cid";
const W16CEX = "http://schemas.microsoft.com/office/word/2018/wordml/cex";

/** A part of a zip, as text, or null where the zip hasn't it or it can't be read. */
export async function part(bytes: Uint8Array, name: string): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65_557); at--) {
    if (view.getUint32(at, true) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return null;
  const decoder = new TextDecoder();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) return null;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const named = view.getUint16(at + 28, true);
    const skip = named + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (decoder.decode(bytes.subarray(at + 46, at + 46 + named)) === name) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.slice(start, start + size);
      if (method === 0) return decoder.decode(data);
      if (method !== 8) return null;
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + skip;
  }
  return null;
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
/** A comment's words, who wrote it, by the name the file has, and when, as the file has it and by universal time where it says. */
type Said = { text: string; author: string; date: string; dateUtc: string };
/** What each comment of word/comments.xml says, by its id; `utc` answers when one was written by its last paragraph's name. */
function saidIn(comments: string, utc: (paragraph: string) => string): Map<string, Said> {
  const words = (paragraph: Element) => [...paragraph.getElementsByTagNameNS(W, "t")].map((run) => run.textContent ?? "").join("");
  const own = (comment: Element, name: string) => comment.getAttributeNS(W, name) ?? "";
  return new Map([...parse(comments).getElementsByTagNameNS(W, "comment")].map((comment) => {
    const paragraphs = [...comment.getElementsByTagNameNS(W, "p")];
    const last = paragraphs.at(-1)?.getAttributeNS(W14, "paraId") ?? "";
    return [own(comment, "id"), { text: paragraphs.map(words).join("\n").trim(), author: own(comment, "author").trim(), date: own(comment, "date"), dateUtc: utc(last) }];
  }));
}

/** When each comment was written by universal time, by the name of its last paragraph: the file keeps it by a second name, which another part gives. */
export function utcOf(ids: string | null, dates: string | null): (paragraph: string) => string {
  if (!ids || !dates) return () => "";
  const pairs = (xml: string, element: string, space: string, [key, value]: [string, string]) =>
    new Map([...parse(xml).getElementsByTagNameNS(space, element)].map((one) => [one.getAttributeNS(space, key) ?? "", one.getAttributeNS(space, value) ?? ""]));
  const names = pairs(ids, "commentId", W16CID, ["paraId", "durableId"]);
  const written = pairs(dates, "commentExtensible", W16CEX, ["durableId", "dateUtc"]);
  return (paragraph) => written.get(names.get(paragraph) ?? "") ?? "";
}

/** Whether a comment is resolved, by the name of its last paragraph; an answer is with what it answers. */
export function resolvedOf(threads: string | null): (paragraph: string) => boolean {
  if (!threads) return () => false;
  const own = (one: Element, name: string) => one.getAttributeNS(W15, name) ?? "";
  const all = new Map([...parse(threads).getElementsByTagNameNS(W15, "commentEx")].map((one) => [own(one, "paraId"), { of: own(one, "paraIdParent"), done: /^(?:1|true)$/u.test(own(one, "done")) }]));
  return (paragraph) => Boolean((all.get(all.get(paragraph)?.of ?? "") ?? all.get(paragraph))?.done);
}

/** The marks a comment has among a document's words: where it starts and ends, and its own. */
const marks = /<(?:\w+:)?comment(?:RangeStart|RangeEnd|Reference)\b[^>]*?(?:\/>|>\s*<\/[^>]+>)/gu;

/**
 * A Word file with no marks of its comments among its words. The word processor compares such marks as words, and takes
 * them into the comparison without what the comments say: the words a comment is on read as changed, and a comment put in
 * later showed there too.
 */
export async function withoutCommentMarks(bytes: Uint8Array): Promise<Uint8Array> {
  const entries = entriesOf(bytes);
  if (!entries?.some(({ name }) => name === "word/comments.xml")) return bytes;
  const text = async (entry: (typeof entries)[number]) => new TextDecoder().decode(await partOf(bytes, entry));
  const cleared = (xml: string) => xml.replace(marks, "");
  return zipOf(await Promise.all(entries.map(async (entry): Promise<[string, Uint8Array, boolean]> =>
    /^word\/(?:document\d*|footnotes|endnotes)\.xml$/u.test(entry.name)
      ? [entry.name, new TextEncoder().encode(cleared(await text(entry))), false]
      : [entry.name, await partOf(bytes, entry), !entry.name.endsWith(".xml")])));
}

/** Each comment of a Word file: what it says, whose and when, and the document's words it is on, in the document's order. */
export async function docxComments(bytes: Uint8Array): Promise<(Said & { on: string })[]> {
  const [comments, body, ids, dates] = await Promise.all(
    ["comments", "document", "commentsIds", "commentsExtensible"].map((name) => part(bytes, `word/${name}.xml`)),
  );
  if (!comments || !body) return [];
  const said = saidIn(comments, utcOf(ids ?? null, dates ?? null));
  // Some files have universal times where the others have what the clock said (googleWrote.js).
  const google = await googleWrote((entriesOf(bytes) ?? []).map(({ name }) => name), () => body);
  // The words between each comment's range start and end, the body walked in order.
  const open = new Map<string, string>();
  const on = new Map<string, string>();
  for (const element of parse(body).getElementsByTagNameNS(W, "*")) {
    const id = element.getAttributeNS(W, "id") ?? "";
    if (element.localName === "commentRangeStart") open.set(id, "");
    else if (element.localName === "commentRangeEnd" && open.has(id)) (on.set(id, open.get(id) ?? ""), open.delete(id));
    else if (element.localName === "t") for (const [key, kept] of open) open.set(key, kept + (element.textContent ?? ""));
  }
  return [...on].flatMap(([id, words]) => {
    const one = said.get(id);
    return one?.text ? [{ ...one, dateUtc: one.dateUtc || (google ? one.date : ""), on: words.trim() }] : [];
  });
}
