// What an HWP file a password keeps shut says of itself outside of what the
// password opens: the first of its words and a picture of its first page,
// which a folder's window, or one to open files in, shows of it unopened. The
// studio writes both as the file had them before, its words then read by
// whoever has the file. They are made to say nothing here, each as long as it
// was, so that no other byte of the file changes. An HWPX keeps its own shut
// with the rest.
import { hangulShut } from "./hangulShut.js";

// The file is a compound one (MS-CFB): streams kept in sectors that tables
// chain together, a stream under LEAST in 64-byte parts of the root's own.
const LEAST = 4096, SMALL = 64;
/** From here on a number is no sector's: a chain's end, or none. */
const ENDS = 0xfffffffa;
const STREAM = 2;

/** One clear point, a whole PNG: the picture of a file that has none. */
const CLEAR = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNkYAAAAAUAAW9oZ7wAAAAASUVORK5CYII="), (letter) => letter.charCodeAt(0));
/** What each says instead, by the place of a byte in it: spaces, two bytes each, and that picture. */
const nothing = { PrvText: (at) => (at % 2 ? 0 : 0x20), PrvImage: (at) => CLEAR[at] ?? 0 };

/** The file, saying nothing of itself where a password keeps it shut; as it is for any other. */
export async function quietPreview(bytes) {
  if (bytes[0] !== 0xd0 || (await hangulShut(bytes)) !== "password") return bytes;
  try {
    return quieted(bytes.slice());
  } catch {
    // One laid out in a way that isn't known here is kept all the same.
    return bytes;
  }
}

function quieted(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), word = (at) => view.getUint32(at, true);
  const sector = 1 << view.getUint16(0x1e, true), each = sector / 4;
  const place = (number) => (number + 1) * sector;
  const chain = (first, next) => {
    const all = [];
    for (let number = first; number < ENDS; number = next(number)) if (all.push(number) > bytes.length / SMALL) throw new Error("a chain without an end");
    return all;
  };
  // The table's own sectors are named in the file's head, then in a chain.
  const tables = Array.from({ length: 109 }, (_, at) => word(0x4c + at * 4));
  for (const more of chain(word(0x44), (number) => word(place(number) + sector - 4))) {
    for (let at = 0; at < each - 1; at += 1) tables.push(word(place(more) + at * 4));
  }
  const sectors = (first) => chain(first, (number) => word(place(tables[Math.floor(number / each)]) + (number % each) * 4));
  const entries = sectors(word(0x30)).flatMap((number) => Array.from({ length: sector / 128 }, (_, at) => place(number) + at * 128));
  const small = sectors(word(entries[0] + 0x74)), smallTable = sectors(word(0x3c));
  const smalls = (first) => chain(first, (number) => word(place(smallTable[Math.floor(number / each)]) + (number % each) * 4));
  const smallPlace = (number) => place(small[Math.floor((number * SMALL) / sector)]) + (number * SMALL) % sector;
  for (const entry of entries) {
    const letters = Math.max(0, view.getUint16(entry + 0x40, true) / 2 - 1);
    const says = nothing[String.fromCharCode(...Array.from({ length: letters }, (_, at) => view.getUint16(entry + at * 2, true)))];
    if (!says || bytes[entry + 0x42] !== STREAM) continue;
    const first = word(entry + 0x74), size = word(entry + 0x78);
    const [parts, long] = size < LEAST ? [smalls(first).map(smallPlace), SMALL] : [sectors(first).map(place), sector];
    for (let at = 0; at < size; at += 1) bytes[parts[Math.floor(at / long)] + (at % long)] = says(at);
  }
  return bytes;
}
