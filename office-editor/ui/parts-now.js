// A file's parts written anew at this very moment, as the page is left (the office's atOnce.ts): nothing is waited for,
// so the browser's own packer isn't asked and the parts changed are put in unpacked.
import { inflated } from "./inflate-now.js";

const crcTable = Int32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const sumOf = (bytes) => ~bytes.reduce((sum, one) => crcTable[(sum ^ one) & 255] ^ (sum >>> 8), -1) >>> 0;

/**
 * The file with the parts `anew` answers, by their names, in place of its own: it is handed the words of those whose
 * name is `wanted`, all of them at once. The file itself where none changes or it can't be read so.
 */
export function partsNow(bytes, wanted, anew) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), letters = new TextDecoder(), ends = bytes.length - 22;
  // As the page made it, without a note at its end.
  if (ends < 0 || view.getUint32(ends, true) !== 0x06054b50) return bytes;
  const listed = view.getUint32(ends + 16, true), parts = [], words = new Map();
  for (let at = listed, left = view.getUint16(ends + 10, true); left > 0; left--) {
    const [method, packed, size, title, record] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    const next = at + 46 + title + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const start = record + 30 + view.getUint16(record + 26, true) + view.getUint16(record + 28, true), held = bytes.subarray(start, start + packed);
    const name = letters.decode(bytes.subarray(at + 46, at + 46 + title));
    const plain = !wanted(name) ? null : method ? inflated(held, size) : held;
    if (plain) words.set(name, letters.decode(plain));
    parts.push({ name, head: bytes.slice(record, start), line: bytes.slice(at, next), held });
    at = next;
  }
  const changed = words.size ? anew(words) : new Map();
  if (!changed.size) return bytes;
  const pieces = [], directory = [];
  let from = 0;
  for (const { name, head, line, held } of parts) {
    const content = changed.has(name) ? new TextEncoder().encode(changed.get(name)) : held;
    if (content !== held) {
      for (const [facts, first] of [[new DataView(head.buffer), 8], [new DataView(line.buffer), 10]]) {
        facts.setUint16(first, 0, true);
        facts.setUint32(first + 6, sumOf(content), true);
        facts.setUint32(first + 10, content.length, true);
        facts.setUint32(first + 14, content.length, true);
      }
    }
    new DataView(line.buffer).setUint32(42, from, true);
    pieces.push(head, content);
    directory.push(line);
    from += head.length + content.length;
  }
  const end = bytes.slice(ends);
  new DataView(end.buffer).setUint32(12, directory.reduce((all, { length }) => all + length, 0), true);
  new DataView(end.buffer).setUint32(16, from, true);
  const all = [...pieces, ...directory, end], made = new Uint8Array(all.reduce((so, { length }) => so + length, 0));
  let put = 0;
  for (const piece of all) (made.set(piece, put), (put += piece.length));
  return made;
}
