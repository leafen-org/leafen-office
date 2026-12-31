// When the changes and the comments of a document that came from Google Docs were made. It writes universal times where
// Word and the engine write what the clock showed (googleWrote.js), and a file saved here is no longer one it wrote: its
// times would be read as a clock's, hours away from when they were. So as the file is saved each says that it is a
// universal time, where Word keeps that beside the clock's and the engine does for what is made here.
import { given, passedOver, said } from "./comment-writers.js";
import { googleWrote } from "./googleWrote.js";
import { partsNow } from "./parts-now.js";
import { bytesOf } from "./zip-parts.js";

const comments = "word/comments.xml", ids = "word/commentsIds.xml", dates = "word/commentsExtensible.xml";
const words = /^word\/(?:document|footnotes|endnotes|header\d*|footer\d*)\.xml$/u;
const wanted = (name) => words.test(name) || name === comments || name === ids || name === dates;
/** What was made by someone at a time that ends as a universal one does. */
const made = /<w:\w+\s[^>]*\bw:date="[^"]*Z"[^>]*>/gu;
const keyOf = (tag) => JSON.stringify([said(tag, "w:author"), said(tag, "w:date")]);
const word = (year, name) => `http://schemas.microsoft.com/office/word/${year}/wordml/${name}`;

async function textsOf(zip, parts = new Map()) {
  const texts = new Map();
  for (const name of Object.keys(zip.files).filter(wanted)) {
    const put = parts.get(name) ?? await bytesOf(zip, name);
    texts.set(name, typeof put === "string" ? put : new TextDecoder().decode(put));
  }
  return texts;
}

/** Those of the file opened, `original` (JSZip's), or none where its times are a clock's, as others are. */
export function googleTimes(original) {
  let theirs = new Set();
  const read = Promise.resolve(original).then(async (zip) => {
    const document = async () => new TextDecoder().decode((await bytesOf(zip, "word/document.xml")) ?? new Uint8Array());
    if (!zip || !await googleWrote(Object.keys(zip.files), document)) return;
    theirs = new Set([...(await textsOf(zip)).values()].flatMap((xml) => [...xml.matchAll(made)].map(([tag]) => keyOf(tag))));
  }).catch(() => undefined);

  const universal = (texts) => {
    const changed = new Map();
    for (const [name, xml] of texts) {
      if (!words.test(name)) continue;
      const kept = xml.replace(made, (tag) => (theirs.has(keyOf(tag)) && !/\bdateUtc="/u.test(tag) ? given(tag, "w16du:dateUtc", said(tag, "w:date")) : tag));
      if (kept !== xml) changed.set(name, kept.replace(/<w:\w+\b[^>]*>/u, (root) => passedOver(root, "w16du", word(2023, "word16du"))));
    }
    // A comment's is in a part of its own, by a name the comment has by its last paragraph's.
    const names = new Map([...(texts.get(ids) ?? "").matchAll(/<w16cid:commentId\s[^>]*>/gu)].map(([tag]) => [said(tag, "w16cid:paraId"), said(tag, "w16cid:durableId")]));
    const times = new Map([...(texts.get(comments) ?? "").matchAll(/(<w:comment\s[^>]*>)([\s\S]*?)<\/w:comment>/gu)].flatMap(([, tag, inside]) =>
      (theirs.has(keyOf(tag)) ? [[names.get([...inside.matchAll(/\bw14:paraId="([^"]*)"/gu)].at(-1)?.[1]), said(tag, "w:date")]] : [])));
    const told = texts.get(dates), kept = told?.replace(/<w16cex:commentExtensible\s[^>]*>/gu, (tag) => {
      const time = times.get(said(tag, "w16cex:durableId"));
      return time && !said(tag, "w16cex:dateUtc") ? given(tag, "w16cex:dateUtc", time) : tag;
    });
    if (kept !== told) changed.set(dates, kept);
    return changed;
  };
  return {
    /** The parts of a save that say so, `parts` in place of its own; and a save that does, as the page is left (parts-now.js). */
    kept: async (zip, parts) => (await read, theirs.size ? universal(await textsOf(zip, parts)) : new Map()),
    keptNow: (bytes) => (theirs.size ? partsNow(bytes, wanted, universal) : bytes),
  };
}
