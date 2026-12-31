// What was said in a comment on words since taken out. The word processor's engine keeps the comment, for the words to
// be put back, and shows it nowhere; and it writes it in the file, on nothing: no program shows it there either, and
// whoever was sent the file had it all the same. So what leaves the editor has none that is on nothing. An answer to a
// comment has no place of its own in what the engine writes, only the name of the one it answers: it goes with that, and
// stays with it.
import { partsNow } from "./parts-now.js";
import { bytesOf } from "./zip-parts.js";

const comments = "word/comments.xml", extended = "word/commentsExtended.xml", ids = "word/commentsIds.xml", dates = "word/commentsExtensible.xml";
const told = [comments, extended, ids, dates];
/** The parts a comment is on something in. */
const words = /^word\/(?:document|footnotes|endnotes|header\d*|footer\d*)\.xml$/u;
const comment = /<w:comment\b[^>]*\bw:id="([^"]*)"[^>]*?(?:\/>|>[\s\S]*?<\/w:comment>)/gu;
const mark = /<w:comment(?:RangeStart|RangeEnd|Reference)\b[^>]*\bw:id="([^"]*)"/gu;
const named = (name, xml) => new RegExp(`\\b${name}="([^"]*)"`, "u").exec(xml)?.[1];

const wanted = (name) => words.test(name) || told.includes(name);

/** The parts of a document that tell of its comments without those on nothing, by the text of each of its parts; none where each is on something. */
function withoutLoose(texts) {
  const changed = new Map(), all = texts.get(comments) ?? "";
  // A comment goes by its last paragraph's name where the other parts tell of it.
  const said = [...all.matchAll(comment)].map(([xml, id]) => ({ xml, id, paragraph: [...xml.matchAll(/\bw14:paraId="([^"]*)"/gu)].at(-1)?.[1] }));
  if (!said.length) return changed;
  const on = new Set([...texts].filter(([name]) => words.test(name)).flatMap(([, xml]) => [...xml.matchAll(mark)].map(([, id]) => id)));
  if (said.every(({ id }) => on.has(id))) return changed;
  const answers = new Map([...(texts.get(extended) ?? "").matchAll(/<w15:commentEx\b[^>]*>/gu)].map(([one]) => [named("w15:paraId", one), named("w15:paraIdParent", one)]));
  /** The one a comment's thread begins with, however far up. */
  const thread = ({ id, paragraph }) => {
    let at = paragraph;
    for (const seen = new Set(); answers.get(at) && !seen.has(at); at = answers.get(at)) seen.add(at);
    return at ?? `#${id}`;
  };
  const held = new Set(said.filter(({ id }) => on.has(id)).map(thread)), loose = said.filter((one) => !held.has(thread(one)));
  if (!loose.length) return changed;
  const gone = new Set(loose.map(({ id }) => id)), paragraphs = new Set(loose.map(({ paragraph }) => paragraph).filter(Boolean));
  changed.set(comments, all.replace(comment, (xml, id) => (gone.has(id) ? "" : xml)));
  const lasting = [...(texts.get(ids) ?? "").matchAll(/<w16cid:commentId\b[^>]*>/gu)].filter(([one]) => paragraphs.has(named("w16cid:paraId", one)));
  for (const [name, element, key, of] of [
    [extended, "w15:commentEx", "w15:paraId", paragraphs], [ids, "w16cid:commentId", "w16cid:paraId", paragraphs],
    [dates, "w16cex:commentExtensible", "w16cex:durableId", new Set(lasting.map(([one]) => named("w16cid:durableId", one)))],
  ]) {
    const xml = texts.get(name), left = xml?.replace(new RegExp(`<${element}\\b[^>]*?(?:/>|>[\\s\\S]*?</${element}>)`, "gu"), (one) => (of.has(named(key, one)) ? "" : one));
    if (left !== xml) changed.set(name, left);
  }
  return changed;
}

/** The same of a file read as a ZIP, with `parts` in place of its own. */
export async function looseComments(zip, parts) {
  const texts = new Map();
  for (const name of zip.files[comments] ? Object.keys(zip.files).filter(wanted) : []) {
    const put = parts.get(name) ?? await bytesOf(zip, name);
    texts.set(name, typeof put === "string" ? put : new TextDecoder().decode(put));
  }
  return withoutLoose(texts);
}

/** A document's bytes without them at this very moment, as the page is left (parts-now.js): one with no comments is asked no more of. */
export function looseGoneNow(bytes) {
  let any = false;
  partsNow(bytes, (name) => name === comments, (texts) => ((any = texts.get(comments).search(comment) >= 0), new Map()));
  return any ? partsNow(bytes, wanted, withoutLoose) : bytes;
}
