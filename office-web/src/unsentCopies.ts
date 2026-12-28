// What an editor changed in a file the person can no longer reach — their
// access to it changed, or it was deleted for good — goes into a copy in their
// My Drive (fileFate.tsx). It is kept on this device first (shared-web
// writtenHere.ts, on the disk once it is told done), so that a browser that
// goes, or a drive that can't be reached, before the copy is made loses none
// of it; the copy made, it goes. One kept by a page that went before it could
// make its copy is made as the next office page of the person's opens, or as
// the network comes back — once, whichever of their pages gets to it first.
// The copy has what the drive kept beside the file, as known as it is kept here (keptBeside.ts): the file may be out of
// reach by the time it is made.
//
// Of a file the person might not take, it is no copy of theirs: the drive puts it beside the file, as its owner's, where
// they may still change the file or had it open to as they lost it ("left"); refused there, it stays on this device
// ("kept"), out of any download, and goes beside the file once they may change that again.
import { changeWrittenEntries, readWrittenEntry, writtenEntries } from "@leafen/shared-web/writtenHere";
import { newId } from "@leafen/shared-web/offlineMade";
import { uploadCopy, type CopyMade } from "./api";
import { copyName } from "./copyName";
import { takenAlong } from "./keptBeside";
import { sayLeft } from "./leftTold";
import { Refusal } from "./refusals";
import { signedInAs } from "./whose";

const NAME = "leafen-office-unsent-copies";
/**
 * `id`, which the copy is to have, so that it is made once however often it is sent, and `of`, the file it is of; one an
 * earlier version kept has none. `held` where the person might not take that file, and `file` what it was called.
 */
type Unsent = { id?: string; of?: string; held?: boolean; file?: string; name: string; type: string; bytes: Uint8Array; beside?: Record<string, string> };
/** The copy: `beside` the file it is of, as its owner's, or the person's own. */
export type Copied = { id: string; name: string; beside: boolean };
/** Where it went, or is: "left" with the file's owner, "waits" here till the drive can be reached, "kept" here as the drive refused it. */
export type Went = Copied | "left" | "waits" | "kept";

/** What the drive made of a copy. */
export const madeAs = (made: CopyMade): Copied | "left" => made.leafenLeft ? "left" : { id: made.id, name: made.name, beside: made.ownedByMe === false };
/** What a copy that couldn't be made is: one refused as its file may not be taken is, however often it is asked for. */
export const notMade = (error: unknown): "waits" | "kept" => (error instanceof Refusal && error.reason === "cannotCopyFile" ? "kept" : "waits");

/** One page at a time makes the copies of what is kept, so none is made twice. */
const alone = <T>(user: string, work: () => Promise<T>): Promise<T> =>
  typeof navigator.locks === "undefined" ? work() : (navigator.locks.request(`${NAME}:${user}`, work) as Promise<T>);

/** Makes the copy of what is kept under `entry` and lets it go; null where nothing is kept there any more. */
async function send(user: string, entry: string): Promise<{ went: Went; file: string } | null> {
  if (!signedInAs(user)) return { went: "waits", file: "" };
  const unsent = await readWrittenEntry<Unsent>(NAME, user, entry);
  if (!unsent?.bytes) return null;
  if (!signedInAs(user)) return { went: "waits", file: "" };
  const went = await uploadCopy(new File([unsent.bytes as BlobPart], unsent.name, { type: unsent.type }), unsent.beside ?? {}, unsent.id ?? newId(), unsent.of, unsent.held).then(madeAs, notMade);
  if (went !== "waits" && went !== "kept") await changeWrittenEntries<Unsent>(NAME, user, [entry], (all) => void delete all[entry]);
  return { went, file: unsent.file ?? unsent.name };
}

/**
 * Keeps what couldn't be saved in a file in a copy of the person's own, or as the drive has it for one they might not take
 * (`held`): answers where it went, or is, and "lost" where this device couldn't keep it either. `id`: the one the copy is to have.
 */
export async function keepInCopy(
  user: string, fileId: string, bytes: Uint8Array, name: string, type: string, locale: string | undefined, held: boolean, id = newId(),
): Promise<Went | "lost"> {
  const entry = `${fileId}:${Date.now()}`;
  const beside = await takenAlong(fileId, locale);
  const kept = await changeWrittenEntries<Unsent>(NAME, user, [entry], (all) => void (all[entry] = { id, of: fileId, held, file: name, name: copyName(name), type, bytes, beside }));
  if (!kept) {
    if (!signedInAs(user)) return "lost";
    return uploadCopy(new File([bytes as BlobPart], copyName(name), { type }), beside, id, fileId, held).then(madeAs, () => "lost");
  }
  return (await alone(user, () => send(user, entry)))?.went ?? "waits";
}

/** Makes the copies a page that went left kept here, now and as the network comes back; one left with its file's owner so is told of. Answers how to stop. */
export function sendKeptCopies(user: string): () => void {
  const all = () => void alone(user, async () => {
    for (const entry of await writtenEntries(NAME, user)) {
      const sent = await send(user, entry);
      if (sent?.went === "waits") return;
      if (sent?.went === "left") sayLeft(user, "left", sent.file);
    }
  }).catch(() => undefined);
  all();
  window.addEventListener("online", all);
  return () => window.removeEventListener("online", all);
}
