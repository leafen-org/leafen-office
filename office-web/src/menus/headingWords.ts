// What a heading of the document edited is named by, in its outline (useEditorOutline.tsx) and among a link's places
// (LinkBox.tsx): its words without the bookmarks in it, which the engine reads as a letter each — a table of contents
// puts them in every heading —, and, where a suggestion changes it, as it will read, not with the words taken out and
// those put in run together; one taken out whole by the words taken. The outline of a document read has the same
// (ReadingDoc.tsx).

/** A stretch of a paragraph's words that are alike, told by its ends (`document.inspect`) or, one after another, by its length (`document.paragraph`): in bytes, as the engine counts. */
export type Run = { start?: number; end?: number; len?: number; props?: { del?: unknown } };

const plain = (words: string) => words.replace(/\uFFFC/gu, "").replace(/\s+/gu, " ").trim();

export function headingWords(text = "", runs: Run[] = []): string {
  if (!runs.some(({ props }) => props?.del !== undefined)) return plain(text);
  const [bytes, words] = [new TextEncoder().encode(text), new TextDecoder()];
  let [left, kept, at] = ["", 0, 0];
  for (const { start = at, len = 0, end = start + len, props } of runs) {
    at = end;
    if (props?.del === undefined) continue;
    left += words.decode(bytes.slice(kept, start));
    kept = end;
  }
  return plain(left + words.decode(bytes.slice(kept))) || plain(text);
}
