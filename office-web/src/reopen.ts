// An editor that opens its file again because the file changed under it: one
// of its versions was restored here, or another version was put in the drive
// outside the editor — uploaded, or written by an agent — while it was open,
// or someone else, or the person themself in another window, edits it now.
// The page opened again says which, once.
import { uploadCopy } from "./api";
import { copyName } from "./copyName";
import { holdKeys } from "./holdKeys";
import type { MessageKey } from "./i18n";
import { takenAlong } from "./keptBeside";
import { editorAddress, type HomeKind } from "./kinds";
import { signedInAs } from "./whose";
import type { Saves } from "./saves";
import { Unreached, type Content, type host } from "./wopi";

export type Why = "restored" | "newer" | "newerCopied" | "taken" | "takenCopied" | "apart";

const key = "leafen:office:reopened";
// A file taken says who has it by itself (Band.tsx).
const words: Record<Why, MessageKey | null> = {
  restored: "versions.restored", newer: "editor.newer", newerCopied: "editor.newerCopied", taken: null, takenCopied: "editor.keptApart",
  apart: "offline.apart",
};

/** The bands the person closes once read. */
export const closable: ReadonlySet<MessageKey> = new Set(Object.values(words).filter((key) => key !== null));
/** Those that say themselves that what was changed is in a copy. */
export const saysApart: ReadonlySet<MessageKey> = new Set(["editor.newerCopied", "editor.keptApart"]);

/**
 * What an editor does as it hears that its file changed under it, `newer` or `taken`: what isn't saved is saved first,
 * whose refusal keeps it apart, and what is on this device alone (`changed`) is no more in the drive than that — the
 * drive says whether what is newer there is the editor's own (saveNames.ts). With nothing to save it opens the file again.
 */
export const savesFirst = (saves: () => Saves, latest: { current: Content | null }, again: (why: "newer" | "taken") => Promise<void>) =>
  (why: "newer" | "taken"): void => {
    if (latest.current?.changed) saves().changed();
    void (saves().now() === "saved" ? again(why).catch(() => undefined) : saves().settle());
  };

/**
 * The file changed under its editor (`since`) and isn't opened again yet: what was changed here could go in no copy, for
 * what the drive `refused` that by — no room for it. It stays in sight as it is, the one place the person has it, said so
 * (saveFailure.ts), and the next save, tried by itself, tries this again.
 */
export class StaysOpen extends Error {
  constructor(readonly since: "newer" | "taken", readonly refused: unknown) {
    super("what was changed here could go in no copy");
  }
}

/** What an editor opens its file again by, asked for once at a time: the page goes by it, and what waits on it waits on. */
export function onceAgain(open: (why: "newer" | "taken") => Promise<void>): (why: "newer" | "taken") => Promise<void> {
  let going: Promise<void> | null = null;
  return (why) => (going ??= open(why).then(() => new Promise<never>(() => undefined)).catch((error: unknown) => {
    going = null;
    throw error instanceof Unreached ? error : new StaysOpen(why, error);
  }));
}

/** `copy`: the one what was changed here went in, where it did. */
export function openAgain(fileId: string, why: Why, copy?: string): void {
  window.sessionStorage.setItem(key, JSON.stringify([fileId, why, copy]));
  window.location.reload();
}

/** Goes on with a file of the person's own that took what they changed, the one it was of no longer theirs to change. */
export function openApart(kind: HomeKind, id: string): void {
  window.sessionStorage.setItem(key, JSON.stringify([id, "apart"]));
  window.location.assign(editorAddress(kind, id));
}

/** Where another page of the person's says it for the file's next opening here, in whatever tab that is: the copy's ID, by them and the file. */
const sentFrom = (user: string, fileId: string) => `leafen:office:kept-apart:${user}:${fileId}`;
/**
 * The file opening here says once that what its page left unsaved (leftSaves.ts), or was changed without the drive
 * (offline.ts), is in a copy, a newer version come in; `user` where another page of theirs has made that, no file opening.
 */
export function sayKeptApart(fileId: string, copy?: string, user = ""): void {
  if (!user) return window.sessionStorage.setItem(key, JSON.stringify([fileId, "takenCopied", copy]));
  try {
    window.localStorage.setItem(sentFrom(user, fileId), copy ?? "");
  } catch { /* A browser that keeps nothing more: the copy is beside the file all the same. */ }
}

/** What the page says of the file having been opened again, and the copy what was changed here is in: its ID, "" where that isn't known, null where there is none. */
export type Again = { said: MessageKey | null; copy: string | null };

/** That, told the person (`user`) once; null where it wasn't opened again, and nothing of it was sent elsewhere since. */
export function openedAgain(fileId: string, user: string): Again | null {
  const kept = window.sessionStorage.getItem(key), [id, why, copy] = kept ? (JSON.parse(kept) as [string, Why, string?]) : [""];
  if (why && id === fileId) {
    window.sessionStorage.removeItem(key);
    return { said: words[why] ?? null, copy: why === "newerCopied" || why === "takenCopied" ? copy ?? "" : null };
  }
  const sent = window.localStorage.getItem(sentFrom(user, fileId));
  if (sent === null) return null;
  window.localStorage.removeItem(sentFrom(user, fileId));
  return { said: words.takenCopied, copy: sent };
}

/** What keepApart answers of a copy that isn't theirs to open. */
export const LEFT = Symbol("left with its owner");

/** The file as a copy of it is made: beside it where that can be asked, else in the person's own drive alone. */
type Apart = Pick<ReturnType<typeof host>, "id"> & Partial<Pick<ReturnType<typeof host>, "saveCopy">>;

/**
 * Keeps what the person changed and the drive can't take over a newer
 * version: as a copy beside the file, or in their My Drive where they may
 * not add to its folder — in theirs alone (whose.ts) —, with what the drive
 * keeps beside the file either way (keptBeside.ts). By the ID given
 * (saveNames.ts copyIdOf) it is one copy however often it is asked for, its
 * answer lost on the way. Not reached, it isn't made, nor in their own drive
 * instead. Answers the copy's ID, or LEFT where it went to the owner of the
 * file, which they might not take (`held`) and no longer may change.
 */
export async function keepApart(file: Apart, bytes: Uint8Array, name: string, mimeType: string, user: string, locale: string | undefined, id: string, held: boolean): Promise<string | typeof LEFT> {
  const copy = copyName(name);
  const beside = await file.saveCopy?.(bytes, copy, locale, id).catch((error: unknown) => {
    if (error instanceof Unreached) throw error;
    return null;
  });
  if (beside) return /\/files\/([^/?]+)/u.exec(beside.Url)?.[1] ?? "";
  const along = await takenAlong(file.id, locale);
  if (!signedInAs(user)) throw new Error("another account is signed in here now");
  const made = await uploadCopy(new File([bytes as BlobPart], copy, { type: mimeType }), along, id, file.id, held);
  return made.leafenLeft ? LEFT : made.id;
}

/**
 * Keeps apart, by `put`, what the editor has that the drive can't take, as it is by now: the save refused was handed over
 * seconds before on a slow line, and what was written since went as the file was opened again. What is written while the
 * copy goes is put in it too, and by then no more can be (`hold`) till the page has gone. `take` answers what the editor
 * has and the drive hasn't, the same bytes where nothing was written since, null for none. Answers what `put` did, null
 * where there is none; what is left with a file's owner takes no more, and `put` fails of what was written since.
 */
export async function apartAsItIs<Put>(take: () => Promise<Uint8Array | null>, put: (bytes: Uint8Array) => Promise<Put>, hold: () => () => void = holdKeys): Promise<Put | null> {
  const first = await take();
  const copy = first && (await put(first));
  const free = hold();
  try {
    const last = await take();
    return last && last !== first ? await put(last) : copy;
  } catch (error) {
    free();
    throw error;
  }
}
