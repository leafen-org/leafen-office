// An Office file's parts read from its ZIP and written back in it, through
// JSZip. What packs and unpacks a part is the browser's own, beside the
// page's work, where it has it: a big workbook's sheet alone is tens of
// megabytes, and JSZip's does it on the page, between what the person does.
// And the packed parts are put together here in one step (`joined`), for the
// same reason.

import { script } from "./light.js";

export async function zipped(bytes) {
  if (!globalThis.JSZip) await script("jszip-3.10.2/jszip.min.js");
  return globalThis.JSZip.loadAsync(await bytes);
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** The browser's own packer or unpacker, or null where it has none for a ZIP's parts. */
const native = (name) => {
  try {
    return new globalThis[name]("deflate-raw");
  } catch {
    return null;
  }
};
const DEFLATED = "\x08\x00";

/** The packed bytes unpacked, handed over and read whole: as a Blob's stream they come a piece at each of the page's turns, sixty times as long beside a long document. */
async function unpacked(bytes, unpack) {
  const into = unpack.writable.getWriter(), out = unpack.readable.getReader(), pieces = [];
  // What is wrong with them the reader is told.
  into.write(bytes).catch(() => undefined);
  into.close().catch(() => undefined);
  for (let next = await out.read(); !next.done; next = await out.read()) pieces.push(next.value);
  return together(pieces);
}
/** The pieces as one. */
function together(pieces) {
  const whole = new Uint8Array(pieces.reduce((length, piece) => length + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}

/** A part's bytes, or null where the file has no such part. */
export async function bytesOf(zip, name) {
  const entry = zip.file(name);
  if (!entry) return null;
  const { compression, compressedContent } = entry._data ?? {};
  const unpack = compression?.magic === DEFLATED && compressedContent ? native("DecompressionStream") : null;
  return unpack ? unpacked(compressedContent, unpack) : entry.async("uint8array");
}

const crcTable = Int32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes) {
  let crc = -1;
  for (let at = 0; at < bytes.length; at++) crc = crcTable[(crc ^ bytes[at]) & 255] ^ (crc >>> 8);
  return ~crc;
}

/**
 * Puts a part in the ZIP in place of the one it has, packed already where the
 * browser packs — as JSZip keeps a part it read, which it writes as it is —
 * else for JSZip to pack as it writes.
 */
async function put(zip, name, content) {
  const read = Object.values(zip.files).find((entry) => entry._data?.compression?.magic === DEFLATED)?._data;
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  const pack = read?.compressedContent ? native("CompressionStream") : null;
  zip.file(name, bytes, { createFolders: false });
  if (!pack) return;
  const packed = await through(bytes, pack);
  zip.file(name)._data = Object.assign(Object.create(Object.getPrototypeOf(read)),
    { compressedSize: packed.length, uncompressedSize: bytes.length, crc32: crc32(bytes), compression: read.compression, compressedContent: packed });
}

const encoder = new TextEncoder();
/** Numbers as a ZIP writes them, the least byte first: each with how many bytes it takes. */
const little = (...said) => said.flatMap(([value, length]) => Array.from({ length }, (_, at) => (value >>> (8 * at)) & 255));

/** What the ZIP says of a part: before its bytes, and in the list at the end — as JSZip writes both, to the byte. */
function saidOf(entry, { magic = "\x00\x00", crc = 0, packed = 0, size = 0 }, at) {
  const { date } = entry, name = encoder.encode(entry.name);
  // A name past plain letters is said once more, for a program that would read it in its own language's.
  const again = name.length === entry.name.length ? [] : [0x75, 0x70, ...little([name.length + 5, 2], [1, 1], [crc32(name), 4]), ...name];
  const facts = [
    ...little([10, 2], [again.length ? 0x0800 : 0, 2]), magic.charCodeAt(0), magic.charCodeAt(1),
    ...little([(date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1), 2],
      [((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(), 2], [crc, 4], [packed, 4], [size, 4], [name.length, 2], [again.length, 2]),
  ];
  const kept = (entry.dir ? 0x10 : 0) | ((entry.dosPermissions || 0) & 0x3f);
  return {
    before: Uint8Array.from([0x50, 0x4b, 3, 4, ...facts, ...name, ...again]),
    listed: Uint8Array.from([0x50, 0x4b, 1, 2, 0x14, 0, ...facts, ...little([0, 6], [kept, 4], [at, 4]), ...name, ...again]),
  };
}

/**
 * The ZIP put together in one step, as each of its parts is packed already; null where one isn't, for JSZip to write.
 * JSZip's writer gives the page a turn after every 16 KB, and on a page whose engine is laying out a long document a
 * turn takes a twentieth of a second or more to come back: a file of 36 MB took a minute to be put together.
 */
async function joined(zip) {
  const pieces = [], list = [];
  let at = 0, listed = 0;
  for (const entry of Object.values(zip.files)) {
    const { compression, compressedContent, compressedSize, uncompressedSize, crc32: crc } = entry._data ?? {};
    const packed = compression?.magic && compressedContent instanceof Uint8Array && compressedContent.length === compressedSize;
    // A folder, and a part with nothing in it, JSZip keeps no packed bytes of.
    if (entry.comment || (!packed && !entry.dir && (await entry.async("uint8array")).length)) return null;
    const said = saidOf(entry, packed ? { magic: compression.magic, crc, packed: compressedSize, size: uncompressedSize } : {}, at);
    pieces.push(said.before, ...(packed ? [compressedContent] : []));
    list.push(said.listed);
    at += said.before.length + (packed ? compressedSize : 0);
    listed += said.listed.length;
  }
  // Past these a ZIP says its sizes another way, which JSZip doesn't write either.
  if (at + listed > 0xfffffffe || list.length > 0xfffe) return null;
  const note = encoder.encode(zip.comment ?? "");
  const end = Uint8Array.from([0x50, 0x4b, 5, 6, ...little([0, 4], [list.length, 2], [list.length, 2], [listed, 4], [at, 4], [note.length, 2]), ...note]);
  return together([...pieces, ...list, end]);
}

/** The ZIP's bytes with `parts` in it, by their names. Each other part stays as it was packed. */
export async function written(zip, parts) {
  for (const [name, content] of parts) await put(zip, name, content);
  const whole = await joined(zip);
  if (whole) return whole;
  // The pictures the engines store unpacked stay stored, the same bytes for the drive's pieces
  // from one save to the next.
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    entry.options.compression = parts.has(entry.name) || entry._data?.compression?.magic !== "\x00\x00" ? "DEFLATE" : "STORE";
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
