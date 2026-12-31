// Files opened, changed and sent where the server can't be reached, on a
// device the person turned offline on (the drive's settings): the files are
// at addresses the drive's worker answers (leafen-drive/drive-web/public/sw.js says
// them), and an editor reaches one there as it reaches the drive (the same
// operations as wopi.ts host). What is saved meanwhile stays on the device
// with the version it was changed over, and goes to the drive once it
// answers: as the file's next version where that is still its newest, and
// in a copy where someone else saved another, or the person may no longer
// change the file.
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { changedHere, madeHere } from "@leafen/shared-web/offlineKept";
import { newId, sendMade, type Arrived } from "@leafen/shared-web/offlineMade";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { writtenWaiting } from "@leafen/shared-web/writtenHere";
import { uploadFile } from "./api";
import { editedHere, lockGone, openHere, whereFree } from "./lockName";
import { sayHereOnce, sayLeft } from "./leftTold";
import { keepApart, LEFT, sayKeptApart } from "./reopen";
import { copyIdOf, saveNames, unheardWith } from "./saveNames";
import type { ToAsk } from "./savesAsked";
import { renewEvery, type Held } from "./hold";
import type { EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { enteredLeft, enteredOver, filesWithCells } from "./enteredKept";
import { cellsWentIn, keepAtOnce, keepHere as keepLeft, readyToKeep, keepWhileSent, leaveHere, leftHas, leftHere, leftOver, letGoHere, sendLeftSave, withLeft } from "./leftSaves";
import { filesTypedAhead, typedAheadIn } from "./typedAhead";
import { notMade } from "./unsentCopies";
import { watchBecame } from "./untouchedNew";
import { signedInAs } from "./whose";
import { host, LockedElsewhere, NewerVersion, NotOpened, openForEditing, Unreached, type Content, type DriveFacts, type Opened, type Unsent } from "./wopi";

type File = ReturnType<typeof host>;

const DEVICE = "/drive/offline/v1/";
/** The cache the files are in. */
const FILES = "leafen-drive-offline-files";
const fileAt = (id: string) => `${DEVICE}files/${encodeURIComponent(id)}`;
const changeAt = (id: string) => `${DEVICE}changes/${encodeURIComponent(id)}`;
/** Where a page says which file one made here became, the drive's or an office's. */
const channel = "leafen-drive-offline";
/** How long between two tries to reach the drive again. */
const tryEvery = 10_000;
/** How long what is on its way to the disk is waited for (ms), a slow one answering in seconds at times. */
const landsWithin = 10_000;

/** What the drive's worker answers; null where there is none, and the address is the server's. */
async function fromWorker(address: string, init?: RequestInit): Promise<Response | null> {
  if (!navigator.serviceWorker?.controller) return null;
  const response = await fetch(address, init).catch(() => null);
  return response?.headers.has("X-Leafen-Device") ? response : null;
}

/** `blank`: the editors' blank file, made here and nothing written in it. */
type Here = {
  bytes: Uint8Array; over: string; changed: boolean; blank: boolean; facts: DriveFacts & { name?: string }; locale?: string;
  /** What was changed here goes by, and what else it has in it that the drive may have taken unheard (saveNames.ts). */
  save: string; unheard: string[]; asks?: ToAsk;
};

/** What this device keeps to open without the server: one person's files, and whose. Nothing at a plain http address, which has no caches. */
async function listed(): Promise<{ owner?: string; files?: { id: string }[] } | null> {
  if (!("caches" in window)) return null;
  const list = await caches.match(`${DEVICE}list`, { cacheName: FILES }).catch(() => undefined);
  return (await list?.json().catch(() => null)) ?? null;
}
const keptFor = async (user: string) => Boolean(user) && (await listed())?.owner === user;
/** Who is signed in as a file opens, or is sent: what this device has of another's isn't theirs (whose.ts). */
const person = () => loadSession()?.user.id ?? "";

/**
 * What the person changed in the file here, where it waits: it is theirs still where the worker answers for none of it,
 * as the list is gone, or someone else's, another having signed in here since, or the page has no worker.
 */
async function waitingOf(fileId: string, user: string): Promise<{ key: Request; change: Response } | null> {
  if (!user || !("caches" in window) || !(await caches.has(FILES))) return null;
  const cache = await caches.open(FILES);
  for (const key of await cache.keys(changeAt(fileId), { ignoreSearch: true, ignoreVary: true })) {
    const change = await cache.match(key, { ignoreVary: true });
    if (change?.headers.get("X-Leafen-Owner") === user) return { key, change };
  }
  return null;
}

/** The file as this device has it for the person, or null. */
async function hereOf(fileId: string, user: string): Promise<Here | null> {
  const kept = (await keptFor(user)) ? await fromWorker(fileAt(fileId)) : null;
  const response = kept?.ok ? kept : (await waitingOf(fileId, user))?.change;
  if (!response) return null;
  return {
    bytes: new Uint8Array(await response.arrayBuffer()), over: response.headers.get("X-Leafen-Over") ?? "",
    changed: response !== kept || response.headers.has("X-Leafen-Changed"), blank: response.headers.has("X-Leafen-Blank"),
    facts: JSON.parse(decodeURIComponent(response.headers.get("X-Leafen-Facts") ?? "%7B%7D")) as Here["facts"],
    locale: response.headers.get("X-Leafen-Locale") ?? undefined,
    save: response.headers.get("X-Leafen-Save") ?? "", unheard: (response.headers.get("X-Leafen-Unheard") ?? "").split(",").filter(Boolean),
  };
}

/** Keeps content the person changed over a version of the file on this device, by the name it is to go to the drive by: whether it could. */
async function keepHere(fileId: string, { bytes, version, locale, unheard }: Content, user: string, save = ""): Promise<boolean> {
  if (!(await keptFor(user))) return false;
  const headers = {
    "X-Leafen-Over": version, ...(locale ? { "X-Leafen-Locale": locale } : {}),
    ...(save ? { "X-Leafen-Save": save } : {}), ...(unheard?.length ? { "X-Leafen-Unheard": unheard.join(",") } : {}),
  };
  const response = await fromWorker(fileAt(fileId), { method: "PUT", headers, body: new Blob([bytes as BlobPart]) });
  return response?.ok ?? false;
}

/**
 * The file as this device has it, with what a page of it left as it was closed in its place (leftSaves.ts), where that is
 * the later: whoever writes without the drive closes the page before the device has the whole file of it. Where nothing
 * was changed in it here (`alone`), only what opens without the drive has it so: else it goes there by itself.
 */
async function lastHere(fileId: string, user: string, { alone = false, free = false } = {}): Promise<Here | null> {
  const here = await hereOf(fileId, user);
  const left = here && (here.changed || alone) && (await leftOver(user, fileId, here, here.changed ? here.save : "", free));
  if (!here || !left) return here;
  const { bytes, locale, unheard = [], save, asks = undefined } = left, last = { ...here, bytes, locale, unheard, save, asks, changed: true, blank: false };
  // Kept on the device as it was left, it waits there as what is written here does; else, or to be asked about first, it waits where it is.
  if ((!asks || madeHere(fileId)) && (await keepHere(fileId, contentAs(last), user, save))) await letGoHere(user, fileId, save);
  return last;
}

/** What the person changed here is in the drive: as this version of the file, or in a copy, which leaves the file as it was. Someone else's of the file waits on. */
async function inDrive(fileId: string, user: string, version?: string): Promise<void> {
  const headers = { "X-Leafen-Owner": user, ...(version ? { "X-Leafen-Version": version } : {}) };
  if ((await fromWorker(changeAt(fileId), { method: "DELETE", headers }))?.ok) return;
  const waiting = await waitingOf(fileId, user);
  if (waiting) await (await caches.open(FILES)).delete(waiting.key, { ignoreVary: true });
}

/** Whether this device keeps the file, to open it without the server. */
async function isKept(fileId: string): Promise<boolean> {
  return (await listed())?.files?.some((file) => file.id === fileId) ?? false;
}

/** Keeps on this device what the drive has now, so that the server gone the next moment the file opens here as it was left. */
async function keepNewest(fileId: string, content: Content, user: string): Promise<void> {
  if (content.version && (await isKept(fileId)) && (await keepHere(fileId, content, user))) await inDrive(fileId, user, content.version);
}

const notHere = () => Promise.reject(new Unreached());

const contentAs = ({ over, bytes, changed, locale, unheard }: Here): Content => ({ version: over, bytes, changed, locale, unheard });
/** What this device has of the file, as an editor opens it: over the version it was changed over, with what it may have in the drive already. */
const contentOf = ({ over, bytes, changed, locale, unheard, save, asks }: Here): Content => ({ version: over, bytes, changed, locale, unheard: unheardWith(unheard, save), asks });

/** The host's operations on the file as this device has it. */
function deviceHost(fileId: string, here: Here): File {
  const { facts, over } = here;
  // Nothing is let go of, or held, where no one is told.
  const untold = () => Promise.resolve(new Response(null, { status: 503 }));
  return {
    id: fileId,
    info: async () => ({ BaseFileName: facts.name ?? fileId, UserFriendlyName: "", UserCanWrite: facts.capabilities?.canEdit !== false, Version: over, HostEditUrl: "" }),
    content: async () => contentOf(here),
    // One page here edits it at a time, as with the drive there: of two, the one saved last took the other's words with it.
    lock: async () => editedHere(fileId),
    refresh: untold,
    unlock: untold,
    // The drive had again, it asks whoever has the file then.
    handOn: () => undefined,
    letGo: async () => host(await openForEditing(fileId)).letGo(),
    takeHere: async (lock) => host(await openForEditing(fileId)).takeHere(lock),
    save: notHere,
    savedIn: notHere,
    restoreVersion: notHere,
    saveCopy: notHere,
  };
}

export type Reached = { opened: Opened; file: File; here: boolean };

/**
 * The file as its editor opens it from the drive: with what was changed in it here where that couldn't go there now — a
 * network that lets no save through, a drive that has no room —, to be edited on and saved as it was. Else what was
 * written showed as gone, and went in a copy once something was written over it. A save a page left later has it in it
 * (leftSaves.ts withLeft).
 */
async function withChanged(fileId: string, opened: Opened): Promise<File> {
  const file = host(opened), left = await withLeft(fileId, opened, file);
  if (left !== file || !opened.canWrite || (opened.editing && !opened.editing.me)) return left;
  const here = await hereOf(fileId, person()).catch(() => null);
  return here?.changed && !(await openHere(fileId)) ? { ...file, content: async () => contentOf(here) } : file;
}

/** The files the person changed here without the drive: none where that can't be read. */
const changedOf = (user: string) => changedHere(user).catch((): string[] => []);

/**
 * Sends the drive what this device has of a file that no editor here has open: what was changed in it here without the
 * drive, and a save a page of it left. What went in a copy, or to the file's owner, is said as the file
 * opens here or on the next screen. One made here goes by itself. `gone` where no screen of the file's will ask of it.
 */
export async function sendLeft(fileId: string, gone = false): Promise<void> {
  if (madeHere(fileId)) return;
  const user = person(), changed = (await changedOf(user)).includes(fileId), here = changed ? await hereOf(fileId, user).catch(() => null) : null;
  const sent = changed ? await sendHere(fileId).catch(() => null) : null;
  if (sent?.how === "copied") sayKeptApart(fileId, sent.copy);
  if (sent?.how === "left") sayLeft(user, "left", sent.name);
  // Asked again and again by a screen that is gone (screenGone.tsx).
  if (sent?.how === "kept") sayHereOnce(user, "kept", `${fileId}:${here?.save}`, sent.name);
  await sendLeftSave(fileId, gone);
}

/** Whether this device has something of the file that the drive hasn't: with `cells`, those entered that wait for its next opening too. */
export async function isLeft(fileId: string, cells: boolean): Promise<boolean> {
  const user = person();
  return (await changedOf(user)).includes(fileId) || Boolean(await leftHere(user, fileId)) || (cells && (await enteredLeft(user, fileId)));
}

/**
 * Opens a file to edit: from the drive, or as this device has it where the
 * drive can't be reached. What was changed in it here and isn't in the drive
 * yet goes there first, and so does a save a page of it left (leftSaves.ts).
 */
export async function openFile(fileId: string): Promise<Reached> {
  await sendLeft(fileId);
  try {
    // The drive has none of a file made here yet, there or not.
    if (madeHere(fileId)) throw new Unreached();
    const opened = await openForEditing(fileId);
    return { opened, file: await withChanged(fileId, opened), here: false };
  } catch (error) {
    if (!(error instanceof Unreached)) throw error;
    const here = await lastHere(fileId, person(), { alone: true });
    if (!here) throw error;
    return { opened: { wopiSrc: "", accessToken: "", canWrite: here.facts.capabilities?.canEdit !== false, editing: null }, file: deviceHost(fileId, here), here: true };
  }
}

/** Why what was changed went in a copy: another version had come in, the person may only read the file now, or can't open it any more. */
export type Since = "newer" | "read" | "away";
/**
 * What became of one sent, and the copy it went in, by its ID, and why; "left" with the file's owner, of one no longer the
 * person's to change and not theirs to take either, or "kept" here as the drive refused that.
 */
export type Sent = { how: "saved" | "failed" } | { how: "left" | "kept"; name: string } | { how: "copied"; copy: string; since: Since };
const SAVED: Sent = { how: "saved" }, FAILED: Sent = { how: "failed" };
/** One that went in a copy, told of by the name of the file it was changed in. */
export type Copied = { name: string; copy: string; since: Since };

/**
 * Puts a file made here in the drive, once (shared-web offlineMade.ts): what it is there; what was written in it since it
 * got there waits on as a change of that. `along` has what is kept beside it go there too, before it goes from here.
 */
async function putMade(local: string, here: Here, user: string, along?: (id: string) => Promise<unknown>): Promise<Arrived> {
  const type = here.facts.mimeType, name = here.facts.name ?? local;
  const arrived = await sendMade({ person: user, local, bytes: here.bytes, facts: here.facts }, (parent, id) => {
    if (!signedInAs(user)) throw new NotOpened(401);
    return uploadFile(new File([here.bytes as BlobPart], name, { type }), parent, here.facts.appProperties ?? {}, id);
  });
  new BroadcastChannel(channel).postMessage({ local, ...arrived });
  await along?.(arrived.id);
  await inDrive(local, user);
  return arrived;
}

/**
 * Sends what the person made and changed on this device and no editor here has open, as the drive's page does where it
 * is open: a turn at a time, and only as they are the one signed in. Answers what went in a copy.
 */
export async function sendWaiting(user: string, live: () => boolean): Promise<Copied[]> {
  // Only with the drive there: one it couldn't take would only be tried, and a blank one let go of with nothing to say it is no longer wanted.
  const there = await fetchSignedIn("/drive/v3/about?fields=kind").catch(() => null);
  if (!there?.ok || there.headers.has("X-Leafen-Kept")) return [];
  const apart: Copied[] = [];
  for (const fileId of await changedHere(user)) {
    if (!live() || !signedInAs(user)) break;
    const here = await hereOf(fileId, user).catch(() => null), name = here?.facts.name ?? "";
    const sent = await sendHere(fileId).catch(() => FAILED);
    if (sent.how === "copied") apart.push({ name, copy: sent.copy, since: sent.since });
    if (sent.how === "left") sayLeft(user, "left", name);
    if (sent.how === "kept") sayHereOnce(user, "kept", `${fileId}:${here?.save}`, name);
  }
  return apart;
}

/** Sends what was changed in a file on this device to the drive, or the file made here, where no editor has it open here. */
export async function sendHere(fileId: string): Promise<Sent> {
  const user = person();
  if (madeHere(fileId)) {
    const sent = await whereFree(fileId, async (): Promise<Sent> => {
      // As its page left it, which is gone by now.
      const here = await lastHere(fileId, user, { free: true });
      if (!here?.changed) return here ? SAVED : FAILED;
      // Nothing was written in it: it goes, as one made in the drive does (untouchedNew.ts). Not where a cell was left open
      // in it, or something was typed as it opened, which waits here for its next opening, nor where the disk doesn't say.
      if (here.blank) {
        await writtenWaiting(user);
        if (![...await filesWithCells(user), ...await filesTypedAhead(user)].includes(fileId)) return await inDrive(fileId, user), SAVED;
      }
      const { id, over } = await putMade(fileId, here, user, async (became) => (await cellsWentIn(user, fileId, here.over, became, here), await typedAheadIn(user, fileId, became)));
      return over === undefined ? SAVED : sendHere(id);
    });
    return sent ?? FAILED;
  }
  const last = await lastHere(fileId, user), here = last?.asks ? await hereOf(fileId, user) : last;
  if (!here?.changed) return here ? SAVED : FAILED;
  // A save its page left later has all of it in it, and goes by itself, but where that waits to be asked about.
  if (!last?.asks && here.save && (await leftHas(user, fileId, here.save))) return await inDrive(fileId, user), SAVED;
  const send = async (lock: string): Promise<Sent> => {
    const name = here.facts.name ?? fileId;
    // Out of the person's reach, there is no copy beside it.
    const apart = async (since: Since, file?: File): Promise<Sent> => {
      const copy = await keepApart(file ?? { id: fileId }, here.bytes, name, here.facts.mimeType, user, here.locale, here.save ? copyIdOf(here.save, here.unheard) : newId(),
        here.facts.capabilities?.canDownload === false).catch((error: unknown) => {
        if (notMade(error) === "kept") return null;
        throw error;
      });
      if (copy === null) return { how: "kept", name };
      if (copy && copy !== LEFT) await cellsWentIn(user, fileId, here.over, copy, here);
      await inDrive(fileId, user);
      return copy === LEFT ? { how: "left", name } : { how: "copied", copy, since };
    };
    const opened = await openForEditing(fileId).catch((error: unknown) => {
      if (error instanceof NotOpened && (error.status === 403 || error.status === 404)) return null;
      throw error;
    });
    if (!signedInAs(user)) return FAILED;
    if (!opened) return apart("away");
    const file = host(opened);
    // A later save of the page that kept it got to the drive, its answer never come: this one is in that (leftSaves.ts).
    const inLater = async () => {
      const version = here.save ? await file.savedIn(here.save) : null;
      if (version === null) return false;
      await enteredOver(user, fileId, here.over, version, here);
      // What is kept here isn't that version's bytes.
      await inDrive(fileId, user);
      return true;
    };
    if (await inLater()) return SAVED;
    if (!opened.canWrite) return apart("read", file);
    // Someone edits it now: it waits for them, as two would write over each other.
    if (!(await file.lock(lock))) return FAILED;
    // Kept while it goes, as an open editor keeps it: a large file on a slow line takes minutes.
    const keep = window.setInterval(() => void file.refresh(lock).catch(() => null), renewEvery);
    try {
      const { version } = await file.save(lock, here.bytes, {
        from: { version: here.over, bytes: here.bytes, changed: true, unheard: here.unheard }, locale: here.locale, ...(here.save ? { named: () => here.save } : {}),
      });
      await enteredOver(user, fileId, here.over, version, here);
      await inDrive(fileId, user, version);
      return SAVED;
    } catch (error) {
      if (error instanceof NewerVersion) return (await inLater()) ? SAVED : apart("newer", file);
      if (error instanceof LockedElsewhere) return FAILED;
      throw error;
    } finally {
      window.clearInterval(keep);
      void file.unlock(lock).then((gone) => gone.ok && lockGone(fileId, lock), () => undefined);
    }
  };
  return (await whereFree(fileId, send)) ?? FAILED;
}

export type Reach = {
  /**
   * The name of what the editor hands over now (saveNames.ts), taken as it does: one is longer on its way to where it is
   * put than another, and named there, an earlier one was taken for having in it what was kept as the page was left.
   */
  name: () => string;
  /** The name of the last that was handed over, of the one to come, and in which of its versions the drive has one by a name. */
  names: Pick<ReturnType<typeof saveNames>, "last" | "toCome"> & Pick<File, "savedIn">;
  /** Writes the file to the drive, or on this device while the drive can't be reached. */
  save: (bytes: Uint8Array, options: { from: Content | null; byItself?: boolean; locale?: string; name?: string }) => Promise<Content>;
  /** Keeps on this device what was changed while no save gets through, until the next is tried (leftSaves.ts): whether it is. */
  keep: (bytes: Uint8Array, options: { from: Content | null; byItself: boolean; locale?: string; name?: string; asks: Unsent["asks"] }) => Promise<boolean>;
  /** Keeps it as the page is left, with nothing waited for, and what is kept `beside` it: whether the device took them. */
  keepAtOnce: (bytes: Uint8Array, options: { from: Content | null; locale?: string; beside?: EntryAtOnce[]; asks: Unsent["asks"] }) => boolean;
  /** Whether the person may no longer change the file, so that what was changed goes to one of their own. */
  apart: () => boolean;
  /** The ID a copy of what was changed over `from` is to have, the same till one is made. */
  copyId: (from: Content | null) => string;
  /** What was changed is in a copy now: nothing of it waits on this device, for the file `left` for its copy, or this one, its editor done with it. */
  copied: (left?: string) => Promise<void>;
  stop: () => void;
};

/**
 * How an open editor's saves reach the file. `away` is told when they go to
 * the device and when the drive is had again; `again` has the editor save
 * once more, what it has being only here; `changed` opens the file again
 * where nothing was changed here but the person may no longer change it;
 * `became` is told the file one made here became in the drive, and its
 * version there.
 */
export function reachFile({ user, fileId, held, lock, here, away, again, changed, became }: {
  /** Who opened the file: what is kept here is theirs (whose.ts). */
  user: string; fileId: () => string; held: Held; lock: string; here: Reached["here"]; away: (now: boolean) => void;
  again: () => void; changed: () => void; became: (id: string, version: string) => void;
}): Reach {
  let off = false;
  let kept = false;
  /** How many copies were made of what is kept here, and whether the editor was done with the file by one. */
  let copies = 0, done = false;
  /** What is being kept here, on its way to the disk. */
  const keeping = new Set<Promise<unknown>>();
  const during = <T>(work: Promise<T>): Promise<T> => {
    keeping.add(work);
    void work.catch(() => undefined).finally(() => keeping.delete(work));
    return work;
  };
  let apart = false;
  let stopped = false;
  let trying = false;
  let made: Pick<Arrived, "id" | "over"> | null = null;
  let timer = 0;
  const go = (now: boolean) => {
    off = now;
    away(now);
    window.clearInterval(timer);
    if (now) timer = window.setInterval(() => void back(), tryEvery);
  };
  const back = async () => {
    if (stopped || !off || trying || !signedInAs(user)) return;
    trying = true;
    try {
      if (madeHere(fileId()) && !(await sendNew(fileId()))) return;
      const id = made?.id ?? fileId();
      const opened = await openForEditing(id);
      if (stopped) return;
      held.switchTo(host(opened), opened);
      apart = !opened.canWrite;
      if (id !== fileId()) {
        became(id, made?.over ?? (await held.file().info()).Version);
        if (!kept) void watchBecame(id);
      }
    } catch (error) {
      // Their sign-in ended while the drive was away: they sign in again first.
      if (error instanceof NotOpened && error.status === 401) void held.readmit();
      // An answer that it isn't there for them any more is the drive's too.
      if (!(error instanceof NotOpened) || (error.status !== 403 && error.status !== 404)) return;
      apart = true;
    } finally {
      trying = false;
    }
    go(false);
    if (kept) return again();
    if (apart) return changed();
    void held.retake();
  };
  const online = () => void back();
  window.addEventListener("online", online);
  // The drive's page may have sent a file made here before this one does.
  const heard = new BroadcastChannel(channel);
  heard.onmessage = ({ data }: MessageEvent<{ local?: string; id?: string; over?: string }>) => {
    if (data?.local !== fileId() || !data.id) return;
    made = { id: data.id, over: data.over };
    void back();
  };
  /** Puts a file made here in the drive: whether it is there now. No other page sends one that is open here. */
  const sendNew = async (local: string) => {
    const file = made ? null : await hereOf(local, user).catch(() => null);
    if (file) made ??= await putMade(local, file, user).catch(() => null);
    return made !== null;
  };
  const names = saveNames();
  if (!here) readyToKeep(user, fileId());
  const onDevice = async (bytes: Uint8Array, from: Content | null, locale?: string, save = names.next()): Promise<Content | null> => {
    if (!from || (!from.version && !madeHere(fileId()))) return null;
    const content = { version: from.version, bytes, changed: true, locale, unheard: from.unheard };
    if (!(await keepHere(fileId(), content, user, save))) return null;
    // What the page put here as it was asked to go, and stayed, is in it.
    await letGoHere(user, fileId(), save, from.unheard);
    kept = true;
    return content;
  };
  if (here) {
    void hereOf(fileId(), user).then((file) => (kept = kept || Boolean(file?.changed && !file.blank)));
    go(true);
  }
  return {
    name: names.next,
    names: { last: names.last, toCome: names.toCome, savedIn: (save) => held.file().savedIn(save) },
    async save(bytes, { from, byItself, locale, name }) {
      if (apart) throw new LockedElsewhere("the person may no longer change the file");
      if (!off) {
        try {
          // Kept on the device until the drive has it (leftSaves.ts), and what was kept without the drive no more.
          const waits = kept || from?.changed;
          const keep = keepWhileSent(user, async () => (waits ? inDrive(fileId(), user) : undefined), from?.bytes);
          const saved = await held.under((at) => at.save(lock, bytes, { from, byItself, locale, keep, named: () => name ?? names.next() }), true);
          // What waited may be older than what the drive has now, which this device keeps in its place.
          if (waits) await inDrive(fileId(), user);
          void keepNewest(fileId(), saved, user).catch(() => undefined);
          kept = false;
          return saved;
        } catch (error) {
          if (!(error instanceof Unreached)) throw error;
          const mine = await onDevice(bytes, from, locale, name);
          if (!mine) throw error;
          go(true);
          return mine;
        }
      }
      const mine = await onDevice(bytes, from, locale, name);
      if (!mine) throw new Unreached();
      return mine;
    },
    keep: (bytes, { from, byItself, locale, name, asks }) => during((async () => {
      const file = fileId(), before = copies;
      if (done) return false;
      if (off && !asks) return Boolean(await onDevice(bytes, from, locale, name));
      const mine = await keepLeft(user, file, lock, { bytes, over: from?.version ?? "", byItself, locale, unheard: from?.unheard, asks },
        name ?? names.next(), from?.bytes);
      // On its way here as the copy with it was made, it is for the file no more.
      if (copies !== before) await letGoHere(user, file);
      // Handed over after the editor was done with the file, it goes from the next page all the same.
      if (stopped) leaveHere(fileId());
      return mine;
    })()),
    keepAtOnce: (bytes, { from, locale, beside, asks }) =>
      !done && keepAtOnce(user, fileId(), lock, { bytes, over: from?.version ?? "", byItself: true, locale, unheard: from?.unheard, asks }, names.next(), beside),
    apart: () => apart,
    copyId: (from) => copyIdOf(names.last(), from?.unheard),
    async copied(left) {
      const of = left ?? fileId();
      copies += 1;
      done ||= left === undefined;
      // What lands on the disk after that is let go of is there as the file opens next, and goes from there over the copy
      // itself, which has the same name (saveNames.ts copyIdOf): what was written last in it was gone.
      await Promise.race([Promise.allSettled([...keeping]), new Promise((over) => window.setTimeout(over, landsWithin))]);
      await letGoHere(user, of);
      if (kept) await inDrive(of, user);
      kept = false;
    },
    stop() {
      stopped = true;
      leaveHere(fileId());
      window.clearInterval(timer);
      window.removeEventListener("online", online);
      heard.close();
    },
  };
}
