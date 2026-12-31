// The words that tell of a picture to who can't see it: as their window shows them, and as they go along with it.
import type { Control } from "../engineCalls";
import type { Ask } from "./types";

/**
 * Whether they are no more than the name of its file, which a picture put in has for its words till someone writes others:
 * with another picture in its place they are that one's.
 */
export const isFileName = (words: string | undefined): boolean => /^[^\n]{1,250}\.(?:png|jpe?g|jfif|gif|webp|bmp|svg|tiff?|heic|heif|avif)$/iu.test((words ?? "").trim());

/**
 * The window that asks for them, there at once, as what is typed right after its keys goes in it: with what they are once
 * that is `read`, which can be taken away too; undefined, there are several of them, and some must be written. What stays
 * as it was changes nothing.
 */
export function altAsk(read: Promise<string | undefined>, write: (text: string) => unknown): Ask {
  let was: string | undefined;
  const fields = (): Ask["fields"] => [{ name: "text", label: "ask.altText", kind: "lines", value: was, optional: was !== undefined }];
  return {
    title: "image.altText", fields: fields(), before: read.then((now) => ((was = now), { fields: fields() }), () => undefined), press: "ask.apply",
    then: ({ text = "" }) => (text === was?.trim() ? undefined : write(text)),
  };
}

type Told = { shape?: { descr?: string } } | null;
/** Those of what is chosen on a slide; undefined where they aren't all the same. */
export async function slideWords(control: Control): Promise<string | undefined> {
  const chosen = ((await control.execute("document.inspect", {})) as { selection?: { shapes?: number[] } }).selection?.shapes ?? [];
  const words = await Promise.all(chosen.map(async (id) => ((await control.execute("shape.inspect", { id })) as Told)?.shape?.descr ?? ""));
  return words.every((one) => one === words[0]) ? words[0] ?? "" : undefined;
}
