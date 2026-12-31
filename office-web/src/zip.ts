// An Office or HWPX file is a ZIP: where its parts' bytes are, and a part
// read from them (zipParts.js), whole or a piece at a time.
import type { Entry } from "@leafen/shared-web/zipParts";

export { entriesOf, partOf, type Entry } from "@leafen/shared-web/zipParts";

/**
 * A part's bytes as the file means them, a piece at a time, till `enough` has had what it wants of them: the rest
 * is never unpacked, nor any of it kept, so that what is read at the head or looked for across a large part takes
 * no more than a piece at once.
 */
export async function partPieces(bytes: Uint8Array, { at, length, packed }: Entry, enough: (piece: Uint8Array) => boolean): Promise<void> {
  const held = bytes.subarray(at, at + length);
  if (!packed) return void enough(held);
  const pieces = new Blob([held as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  try {
    for (let read = await pieces.read(); !read.done; read = await pieces.read()) if (enough(read.value)) return;
  } finally {
    await pieces.cancel().catch(() => undefined);
  }
}
