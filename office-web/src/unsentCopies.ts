// What an editor changed in a file the person can no longer reach — their
// access to it changed, or it was deleted for good — goes into a copy in their
// My Drive (fileFate.tsx). It is kept on this device first (shared-web
// writtenHere.ts, on the disk once it is told done), so that a browser that
// goes, or a drive that can't be reached, before the copy is made loses none
// of it; the copy made, it goes. One kept by a page that went before it could
// make its copy is made by an office page of the person's open beside it, or as the next opens, or as
// the network comes back, or a while after the drive refused it, which may have
// room by then — once, whichever of their pages gets to it first.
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
import { sayGone, sayHereOnce, sayLeft } from "./leftTold";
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

/** Where a page tells the person's other pages here that it keeps one. */
const told = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("leafen-office-unsent-copies");

/** What sends them, on a page that does, and when it does again by itself: a while after one that waits still. */
const senders = new Set<() => void>();
const againAfter = 60_000;
let again = 0;
const askLater = () => {
  window.clearTimeout(again);
  again = window.setTimeout(() => senders.forEach((send) => send()), againAfter);
};

/** Makes the copy of what is kept under `entry` and lets it go, `told` where this tab says so already; null where nothing is kept there any more. */
async function send(user: string, entry: string): Promise<{ went: Went; file: string; told?: boolean } | null> {
  if (!signedInAs(user)) return { went: "waits", file: "" };
  const unsent = await readWrittenEntry<Unsent>(NAME, user, entry);
  if (!unsent?.bytes) return null;
  if (!signedInAs(user)) return { went: "waits", file: "" };
  const went = await uploadCopy(new File([unsent.bytes as BlobPart], unsent.name, { type: unsent.type }), unsent.beside ?? {}, unsent.id ?? newId(), unsent.of, unsent.held).then(madeAs, notMade);
  if (went === "waits") askLater();
  else if (went !== "kept") await changeWrittenEntries<Unsent>(NAME, user, [entry], (all) => void delete all[entry]);
  const told = went !== "waits" && went !== "kept" && !!unsent.id && sayGone(user, unsent.id, went === "left" ? went : { ...went, type: unsent.type });
  return { went, file: unsent.file ?? unsent.name, told };
}

/**
 * Keeps what couldn't be saved in a file in a copy of the person's own, or as the drive has it for one they might not take
 * (`held`): answers where it went, or is, and "lost" where this device couldn't keep it either. `id`: the one the copy is to
 * have. `copied` is told once it waits here for its copy, or is in it: what else of the file waited here is no more to go,
 * or the next page would make another copy of it.
 */
export async function keepInCopy(
  user: string, fileId: string, bytes: Uint8Array, name: string, type: string, locale: string | undefined, held: boolean,
  id = newId(), copied: () => Promise<unknown> = async () => undefined,
): Promise<Went | "lost"> {
  const entry = `${fileId}:${Date.now()}`;
  const beside = await takenAlong(fileId, locale);
  const kept = await changeWrittenEntries<Unsent>(NAME, user, [entry], (all) => void (all[entry] = { id, of: fileId, held, file: name, name: copyName(name), type, bytes, beside }));
  if (!kept) {
    if (!signedInAs(user)) return "lost";
    return uploadCopy(new File([bytes as BlobPart], copyName(name), { type }), beside, id, fileId, held).then(async (made) => (await copied(), madeAs(made)), () => "lost");
  }
  await copied().catch(() => undefined);
  const made = alone(user, () => send(user, entry));
  // Closed before that is done this page makes none: those of the person's open beside it do, in their turn.
  told?.postMessage(user);
  return (await made)?.went ?? "waits";
}

/**
 * Says, as a file opens without what was changed in it and couldn't be saved, that this waits here for its copy: the
 * page that kept it says so (leftSaves.ts), and may be another tab's. One not theirs to take is said there alone: what
 * the drive refused for good is among those.
 */
export async function sayWaiting(user: string, fileId: string): Promise<void> {
  for (const entry of await writtenEntries(NAME, user)) {
    const unsent = entry.startsWith(`${fileId}:`) ? await readWrittenEntry<Unsent>(NAME, user, entry) : null;
    if (unsent?.id && !unsent.held) sayHereOnce(user, "waits", unsent.id, unsent.file ?? unsent.name);
  }
}

/** Makes the copies a page that went left kept here, now, as another page here keeps one, as the network comes back and again while any waits; one left with its file's owner so is told of. Answers how to stop. */
export function sendKeptCopies(user: string): () => void {
  const all = () => void alone(user, async () => {
    for (const entry of await writtenEntries(NAME, user)) {
      const sent = await send(user, entry);
      if (sent?.went === "waits") return;
      if (sent?.went === "left" && !sent.told) sayLeft(user, "left", sent.file);
    }
  }).catch(() => undefined);
  const heard = ({ data }: MessageEvent<string>) => data === user && all();
  all();
  told?.addEventListener("message", heard);
  senders.add(all);
  window.addEventListener("online", all);
  return () => {
    senders.delete(all);
    told?.removeEventListener("message", heard);
    window.removeEventListener("online", all);
  };
}
