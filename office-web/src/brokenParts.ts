// What is said, and what is still read, of a file its engine or the light view couldn't open. Never asked of one before
// its engine was: it opens an empty Word file as a blank document, and a workbook that is words alone as its cells.
import { brokenIn } from "@leafen/shared-web/brokenFile";
import { zipOf } from "@leafen/shared-web/zipParts";
import { entriesOf, partOf } from "./zip";

/**
 * Whether what is in a file that couldn't be opened is nothing of its kind: empty, words of another sort, or what is left
 * of one. A package (ZIP) has its parts told (brokenIn), and a Word, Excel or PowerPoint file that is a compound one is
 * shut or older; so are a Hangul file of before version 5 and one all in XML, some of which rhwp opens.
 */
export function noneOfIts(kind: string, bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 40));
  if (kind === "hwp") return !/^(?:PK|HWP Document File V|(?:\u00ef\u00bb\u00bf)?\s*<)/u.test(head);
  return ["docx", "xlsx", "pptx"].includes(kind) && !/^(?:PK|\u00d0\u00cf\u0011\u00e0)/u.test(head);
}

/**
 * A Word file without what of it can't be read — its styles, a header, its fonts —, or null where that is nothing, or its
 * body itself: the light view draws nothing of one any part of which it can't read.
 */
export async function withoutBroken(bytes: Uint8Array): Promise<Uint8Array | null> {
  const broken = new Set(await brokenIn(bytes).catch(() => []));
  const entries = entriesOf(bytes);
  const left = entries?.filter(({ name }) => !broken.has(name)) ?? [];
  if (!entries || left.length === entries.length || !left.some(({ name }) => /^word\/document\d*\.xml$/u.test(name))) return null;
  // One that nothing of the file names isn't told of as broken, and may not unpack either.
  const read = await Promise.all(left.map(async (entry) => ({ name: entry.name, held: await partOf(bytes, entry).catch(() => null) })));
  return zipOf(read.flatMap(({ name, held }): [string, Uint8Array, boolean][] => (held ? [[name, held, true]] : [])));
}
