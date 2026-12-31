// A document may have a picture of its first page in it, made by the program that saved it last, which file managers show
// for it. The word processor's engine takes it along as it came: whoever was sent the file saw in it what had since been
// taken out. The spreadsheets' and the presentations' engines leave it out; so the word processor's is handed the file
// without one, and none is in what it writes, saved, copied or in another format. The file itself keeps its own until the
// person changes it.
import { bytesOf } from "./zip-parts.js";

const roots = "_rels/.rels", types = "[Content_Types].xml";
const relationship = /<((?:[\w.-]+:)?Relationship)\b(?=[^>]*\bType="[^"]*\/metadata\/thumbnail")[^>]*?(?:\/>|>\s*<\/\1>)/gu;

/** Takes the picture out of a file read as a ZIP: the parts that told of it, each as it is to be; none where it has none. */
export async function withoutFirstPage(zip) {
  const changed = new Map(), text = async (name) => new TextDecoder().decode((await bytesOf(zip, name)) ?? new Uint8Array());
  const told = await text(roots), pictures = [...told.matchAll(relationship)].map(([one]) => one);
  if (!pictures.length) return changed;
  changed.set(roots, told.replace(relationship, ""));
  let listed = await text(types);
  const before = listed;
  for (const one of pictures) {
    const at = /\bTarget="\/?([^"]+)"/u.exec(one)?.[1];
    if (!at || /\bTargetMode="External"/u.test(one)) continue;
    zip.remove(at);
    listed = listed.replace(/<((?:[\w.-]+:)?Override)\b[^>]*?(?:\/>|>\s*<\/\1>)/gu, (whole) => (whole.includes(`PartName="/${at}"`) ? "" : whole));
  }
  if (listed !== before) changed.set(types, listed);
  return changed;
}
