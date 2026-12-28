// What is made of a file goes out of its page two ways: to the person's disk (download.ts), and to the drive as another
// file — the slides chosen (CopySlides.tsx), a PDF to be signed (useFilePage.tsx). A file a password keeps shut goes shut either
// way, by its own password, in each format a password shuts. In one that none does it opens for whoever has it: the person
// is told so before it goes, and nothing goes where they don't go on. It is looked at in what is about to go, and not in the
// line that made it: a format an engine learns to write is told of too.
//
// Of a file that opened with no password asked for, nothing is said: Excel shuts some by one it knows, and tells nobody.
import type { MessageKey } from "./i18n";
import { given, sealAgain, shutItself } from "./shutFiles";

/** The formats whose own password a file's bytes are shut by here; a Hangul file's are by its studio as it writes them (hangul.ts). */
const shuts = /\.(?:docx|xlsx|pptx)$/iu;

/** Whether the person opened the page's file by its password, who would think that what they get of it is shut too. */
export const openedByPassword = (): boolean => given.size > 0;

// What is handed over while the person is told, as each slide's picture of one export is, goes or stays by the one answer.
let telling: Promise<boolean> | null = null;

/** Tells the person that what is about to go opens for whoever has it, `press` what goes on; answers whether they do. At once true of a file no password was asked for. */
export async function goesOpen(press: MessageKey = "menu.download"): Promise<boolean> {
  if (!openedByPassword()) return true;
  return (telling ??= import("./GoesOpen").then(({ toldGoesOpen }) => toldGoesOpen(press)).finally(() => (telling = null)));
}

/** What goes of `made`, under its name: itself, or shut by the file's own password; null where it would go open and the person doesn't go on. */
export async function asItGoes<Made extends Uint8Array | Blob>(made: Made, name: string): Promise<Made | Uint8Array | null> {
  if (!openedByPassword()) return made;
  const bytes = new Uint8Array(await new Blob([made as BlobPart]).arrayBuffer());
  if (await shutItself(bytes)) return made;
  const seal = shuts.test(name) ? sealAgain() : null;
  if (seal) return seal(bytes);
  return (await goesOpen()) ? made : null;
}
