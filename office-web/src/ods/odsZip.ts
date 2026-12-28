// An OpenDocument file's ZIP: its type first and stored as it is, as the
// format asks, the other parts packed (deflate) by the browser. And any other
// ZIP with some of its parts written anew.
import { crc32 } from "../menus/bookFiles";
import type { Entry } from "../zip";

const packed = async (bytes: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());

const fields = (size: number, values: [offset: number, value: number, width: 2 | 4][]): Uint8Array => {
  const view = new DataView(new ArrayBuffer(size));
  for (const [offset, value, width] of values) (width === 4 ? view.setUint32(offset, value >>> 0, true) : view.setUint16(offset, value, true));
  return new Uint8Array(view.buffer);
};

/** A part as a ZIP keeps it, packed or not, with the sum and the length of what it is unpacked. */
type Kept = { name: string; bytes: Uint8Array; packed: boolean; crc: number; size: number };

const keptOf = async (name: string, bytes: Uint8Array, stored: boolean): Promise<Kept> =>
  ({ name, bytes: stored ? bytes : await packed(bytes), packed: !stored, crc: crc32(bytes), size: bytes.length });

/** A ZIP of the files in their order; those marked stored aren't packed. Names are UTF-8 (bit 11). */
export const zipOf = async (files: [name: string, bytes: Uint8Array, stored: boolean][]): Promise<Uint8Array> =>
  zipOfKept(await Promise.all(files.map((file) => keptOf(...file))));

/**
 * A ZIP of these entries with the parts `made` names holding those bytes instead, and without the parts it names null:
 * every other part is kept packed as it was. `atOnce`, those bytes aren't packed, which the browser takes a while over.
 */
export async function withParts(bytes: Uint8Array, entries: Entry[], made: Map<string, Uint8Array | null>, atOnce = false): Promise<Uint8Array> {
  const parts = entries.filter(({ name }) => made.get(name) !== null).map(({ name, at, length, packed, crc, size }) => {
    const anew = made.get(name);
    return anew ? keptOf(name, anew, atOnce || !packed) : { name, bytes: bytes.subarray(at, at + length), packed, crc, size };
  });
  return zipOfKept(await Promise.all(parts));
}

function zipOfKept(files: Kept[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let at = 0;
  for (const { name, bytes, packed, crc, size } of files) {
    const title = new TextEncoder().encode(name);
    const method = packed ? 8 : 0;
    parts.push(fields(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, method, 2], [14, crc, 4], [18, bytes.length, 4], [22, size, 4], [26, title.length, 2]]), title, bytes);
    central.push(fields(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, method, 2], [16, crc, 4], [20, bytes.length, 4], [24, size, 4],
      [28, title.length, 2], [42, at, 4]]), title);
    at += 30 + title.length + bytes.length;
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  const all = [...parts, ...central, fields(22, [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, at, 4]])];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  all.reduce((offset, part) => (out.set(part, offset), offset + part.length), 0);
  return out;
}
