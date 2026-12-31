// An editor's save is kept on this device from before it is sent until the drive has it, whatever it fails by — the
// drive can't be reached, has no room, refuses it, the sign-in ended — and however its page is left: by the person, by
// the Leafen app that ends, with the computer. One the browser keeps going past its page (wopi.ts: keepalive, 64 KiB in
// all) is sent at once, and may get there so; a larger one is cut by its page's going, unless the page's worker carries
// it on (web/public/sw-saves.js). Kept, it goes to the
// drive from the person's next office page here: one already open, as soon as the page that kept it is gone; or the
// file's own as it opens, before the file is read, so that it opens with it — or, where it can't go yet, opens with it as
// it is kept, unsaved as it was left (withLeft). It goes as the file's next version where
// the drive still has the version it was made over; where someone else saved another meanwhile, in a copy beside the
// file, as what is changed in an editor does when another version comes in; where the person may no longer change the
// file, in a copy of their own. Where it would lose something of the file the person is asked about first (savesAsked.ts),
// it says so, and goes over the file for no one but them: it waits here till the file opens, which opens with it and asks.
// One that got there anyway — its page's worker carried it, or it went as its page did —
// is only let go of. Kept for the person who made it (shared-web writtenHere.ts): counted, and asked about, before
// they sign out, and gone with a sign-out by hand.
//
// One in the place of another page's that it hasn't in it has that moved beside (shared-web keptAside.ts): its page
// couldn't read this device as it opened, or it was in another tab. The file goes on with the later, so the one beside
// goes in a copy, once no editor here has the file, but where one of the file's versions is just that already.
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { browserSha256 } from "@leafen/shared-web/browserCrypto";
import { asideAs, asideOf, fileOfEntry, hasIn, openingOf, savesIn, UNSENT_SAVES } from "@leafen/shared-web/keptAside";
import { changedHere } from "@leafen/shared-web/offlineKept";
import { newId } from "@leafen/shared-web/offlineMade";
import { sendsWhatWaits } from "@leafen/shared-web/serverMoved";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { readyAtOnce, writeAtOnce, type EntryAtOnce } from "@leafen/shared-web/writtenAtOnce";
import { changeWrittenEntries, readWrittenEntry, writtenEntries } from "@leafen/shared-web/writtenHere";
import { uploadCopy } from "./api";
import type { FileResource } from "./filesWire.generated";
import type { RevisionList } from "./revisionsWire.generated";
import { copyName } from "./copyName";
import { enteredIn, enteredOver, type Went } from "./enteredKept";
import { renewEvery } from "./hold";
import { isWorkbook, lostOver } from "./leftLooked";
import { lastOneGone, lockGone, openHere, whenFree, whereFree } from "./lockName";
import { takenAlong } from "./keptBeside";
import { opensWhatWaits } from "./leftOpened";
import { heldHere } from "./heldHere";
import { sayHereOnce, sayLeft } from "./leftTold";
import { keepApart, LEFT, sayKeptApart } from "./reopen";
import { copyIdOf, unheardWith } from "./saveNames";
import type { ToAsk } from "./savesAsked";
import { forgetTyped, typedAheadIn } from "./typedAhead";
import { officeJson } from "./shownNames";
import { keepInCopy, madeAs, sayWaiting, type Copied } from "./unsentCopies";
import { signedInAs } from "./whose";
import { host, LockedElsewhere, nameOf, NewerVersion, NotOpened, openForEditing, type Content, type KeepWhileSent, type Opened, type Unsent, Unreached } from "./wopi";

type Host = ReturnType<typeof host>;

/** Each file's save kept, by its ID, under the person. */
const NAME = UNSENT_SAVES;
/**
 * A save kept: by the name it was sent by, under the lock it was made in, with the file's name as it was known, and
 * `by` who opened the file it was changed in, and `held` where they might not take that. One an earlier version kept says no
 * one: it went under whoever was signed in as it was kept, who may be another than wrote it, and is only taken out by a
 * press (EarlierUnsent.tsx).
 */
type Left = Unsent & { save: string; lock: string; name: string; by?: string; held?: boolean };

/** One page of this browser at a time has a file's save on its way or sends one: the next waits till it is done, or its page gone. */
const inTurn = <T>(fileId: string, work: () => Promise<T>): Promise<T> =>
  typeof navigator.locks === "undefined" ? work() : (navigator.locks.request(`leafen-office-left-save:${fileId}`, work) as Promise<T>);
/** Where a page tells the person's other pages here that it keeps a save while it goes. */
const told = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("leafen-office-left-saves");
const person = () => loadSession()?.user.id ?? "";

const types: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  hwp: "application/x-hwp",
  hwpx: "application/hwp+zip",
};
const typeOf = (name: string) => types[/\.([a-z0-9]+)$/iu.exec(name)?.[1]?.toLowerCase() ?? ""] ?? "";

/** Each file's turn this page has, from its first save the drive hasn't to the last it has: the next page waits till then, or till this one is gone. */
const turns = new Map<string, () => void>();
const takeTurn = (fileId: string) => new Promise<void>((taken) => {
  if (turns.has(fileId)) return taken();
  turns.set(fileId, () => undefined);
  void inTurn(fileId, () => new Promise<void>((end) => {
    turns.set(fileId, end);
    taken();
  }));
  // One that another page sends something of just now is kept all the same.
  window.setTimeout(taken, 1_000);
});
const endTurn = (fileId: string) => {
  turns.get(fileId)?.();
  turns.delete(fileId);
};
/** The files whose last save this device couldn't keep. */
const notKept = new Set<string>();
let times = 0;
/** How many times an editor's content was kept here. */
export const keeps = (): number => times;
/** Whether what an editor here couldn't save is on this device, to go from here later. */
export const keptHere = (): boolean => !notKept.size;

/** Gives an earlier version's save, which says no one's, a place of its own: its file's is taken by what is kept now. */
const earlierAside = (all: Record<string, Left>, fileId: string) => {
  const before = all[fileId];
  if (before && !before.by) (all[asideAs(fileId, openingOf(before.save))] = before, delete all[fileId]);
};
/** Has this device ready to keep a file's save as its page is left (keepAtOnce). */
export function readyToKeep(user: string, fileId: string): void {
  readyAtOnce();
  void changeWrittenEntries<Left>(NAME, user, [fileId], (all) => earlierAside(all, fileId));
}
/**
 * Keeps it as keepHere does, with nothing waited for: the page is being left. With it what is kept `beside` it. The person's
 * other pages here are told of it as of any other: a page that isn't told looks no more, and this one is gone.
 */
export const keepAtOnce = (user: string, fileId: string, lock: string, unsent: Unsent, save: string, beside: EntryAtOnce[] = []): boolean => {
  const kept = writeAtOnce(user, [{ name: NAME, entry: fileId, value: leftOf(user, fileId, lock, unsent, save) }, ...beside]);
  if (kept) told?.postMessage({ user, fileId });
  return kept;
};
const leftOf = (user: string, fileId: string, lock: string, { bytes, over, byItself, locale, unheard, asks }: Unsent, save: string): Left =>
  ({ bytes, over, byItself, locale, unheard, asks, save, lock, name: nameOf(fileId), by: user, held: heldHere.now });

/**
 * Keeps what the person's editor has of a file on this device, where no save of it can go now: whether it is kept. `grewFrom`
 * is the content it was made over: a save there of just that reached the drive, its answer lost, and is in this.
 */
export async function keepHere(user: string, fileId: string, lock: string, unsent: Unsent, save: string, grewFrom?: Uint8Array): Promise<boolean> {
  if (!user || !fileId) return false;
  // Its own bytes, not a view of more: a view would keep all the buffer it is of.
  const { bytes } = unsent, own = bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
  await takeTurn(fileId);
  // Of what is kept here, this file's alone is read and written (writtenHere.ts).
  const kept = await changeWrittenEntries<Left>(NAME, user, [fileId], (all) => {
    const there = all[fileId], comes = leftOf(user, fileId, lock, { ...unsent, bytes: own }, save);
    // What was kept as the page was being left, meanwhile, has this in it.
    if (there?.by && there.save !== save && savesIn(there, save)) return;
    const aside = asideOf(NAME, fileId, there, comes);
    if (aside && !(there.by && grewFrom && same(there.bytes, grewFrom))) all[aside] = there;
    all[fileId] = comes;
  });
  if (!kept) return notKept.add(fileId), false;
  times += 1;
  notKept.delete(fileId);
  told?.postMessage({ user, fileId });
  return true;
}

/**
 * Keeps the person's saves on the device until the drive has them (wopi.ts `save` with `keep`): theirs, whoever is signed
 * in by then (whose.ts). `kept` is told of one that is: what was kept another way before has nothing more in it.
 */
export const keepWhileSent = (user: string, kept?: () => Promise<void>, grewFrom?: Uint8Array): KeepWhileSent => async (fileId, lock, unsent, save, send, goesOn) => {
  const sent = goesOn ? send() : null;
  void sent?.catch(() => undefined);
  if (await keepHere(user, fileId, lock, unsent, save, grewFrom)) await kept?.().catch(() => undefined);
  const response = await (sent ?? send());
  if (response.ok) await letGoHere(user, fileId, save);
  return response;
};

/**
 * The drive has what was kept of the person's of a file, as its next version or in a copy, or this device has it as what is
 * written without the drive: nothing of it waits here — of what the save by that name has in it, or those it says it has
 * (`unheard`), where one is given: what the page put here since, as it was asked to go, stays.
 */
export async function letGoHere(user: string, fileId: string, save?: string, unheard?: string[]): Promise<void> {
  // All of it to go, it goes with the page where that is left before the disk has done so.
  const goes = () => void (save === undefined && writeAtOnce(user, [{ name: NAME, entry: fileId, value: undefined }]));
  window.addEventListener("pagehide", goes, true);
  await letGo(user, fileId, save, unheard).finally(() => window.removeEventListener("pagehide", goes, true));
  notKept.delete(fileId);
  endTurn(fileId);
}

const letGo = (user: string, fileId: string, save?: string, unheard: string[] = []) => {
  const beside = save ? [save, ...unheard].map((one) => asideAs(fileId, openingOf(one))) : [];
  return changeWrittenEntries<Left>(NAME, user, [fileId, ...beside], (all) => {
    for (const [entry, left] of Object.entries(all)) if (left.by && (!save || savesIn({ save, unheard }, left.save))) delete all[entry];
  });
};

/** What was beside the file's own place is in a copy or in the drive: it is let go of, none its page put there since. */
const letGoBeside = (user: string, entry: string, save: string) => changeWrittenEntries<Left>(NAME, user, [entry], (all) => {
  if (all[entry]?.by && hasIn(save, all[entry].save)) delete all[entry];
});

/** What an earlier version kept of a file here, whoever wrote it: said to be there, its words shown to no one. */
export type Earlier = { save: string; name: string; type: string };
/**
 * Those of the files the person can open, by the names the drive has for them: of one they can't nothing is said, and it
 * stays, as one does that the drive can't be asked about now. One whose words the file has already — the save got there,
 * its page gone before it heard — is let go of.
 */
export async function earlierLeft(user: string): Promise<Earlier[]> {
  const found: Earlier[] = [];
  for (const [entry, left] of await earlierKept(user)) {
    const fileId = fileOfEntry(entry);
    const response = signedInAs(user)
      ? await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=name,mimeType`).catch(() => null) : null;
    if (!response?.ok || !signedInAs(user)) continue;
    const { name, mimeType } = (await officeJson(response).catch(() => ({}))) as Partial<Pick<FileResource, "name" | "mimeType">>;
    if (!name) continue;
    if ((await inDrive(fileId, left.bytes)) !== null) await letGoEarlier(user, entry, left.save);
    else found.push({ save: left.save, name, type: mimeType ?? typeOf(name) });
  }
  return found;
}
/** An earlier version's, by its own name, not by where it is: it gives its file's place to what is kept now. */
const isEarlier = (left: Left | undefined, save: string) => Boolean(left?.bytes) && !left?.by && left?.save === save;
const letGoEarlier = (user: string, entry: string, save: string) => changeWrittenEntries<Left>(NAME, user, [entry], (all) => {
  if (isEarlier(all[entry], save)) delete all[entry];
});
/** What earlier versions kept here, by where each is: read one at a time, as one may be large. */
async function earlierKept(user: string): Promise<[string, Left][]> {
  const found: [string, Left][] = [];
  for (const entry of await writtenEntries(NAME, user)) {
    const left = await readWrittenEntry<Left>(NAME, user, entry);
    if (left?.bytes && !left.by) found.push([entry, left]);
  }
  return found;
}

/** Takes it out, as the person asked: a copy in their own drive — beside its file, of one they may not take —, and it is let go of here once that is made. */
export async function takeEarlier(user: string, { save, name, type }: Earlier): Promise<Copied | "left" | null> {
  const [entry, left] = (await earlierKept(user)).find(([, one]) => isEarlier(one, save)) ?? [];
  if (!entry || !left || !signedInAs(user)) return null;
  const of = fileOfEntry(entry);
  const made = await uploadCopy(new File([left.bytes as BlobPart], copyName(name), { type }), await takenAlong(of), newId(), of);
  await letGoEarlier(user, entry, save);
  return madeAs(made);
}

/**
 * What the person's page left of a file as it was let go of, later than what this device `has` of it (by `save`, over the
 * same version), so that it has that in it, and what is to be asked of it; null where it left none, or another tab has
 * the file open (`free` where it is known that none has).
 */
export async function leftOver(user: string, fileId: string, has: { over: string; bytes: Uint8Array }, save: string, free = false):
  Promise<Pick<Left, "bytes" | "locale" | "unheard" | "save"> & { asks?: ToAsk } | null> {
  const left = await readWrittenEntry<Left>(NAME, user, fileId);
  if (!left?.bytes || left.by !== user || left.over !== has.over || (save && !hasIn(left.save, save)) || !(free || !(await openHere(fileId)))) return null;
  const asks = await toAsk(user, fileId, left, async () => has.bytes).catch(() => stillAsked(left));
  return { ...left, asks: asks ?? undefined };
}
/**
 * What was left of a file went in another, a copy or the one it became in the drive: a cell still being typed in as its
 * page was left is beside it, and goes in there as that opens. Whether the drive says now which version that has or not,
 * the line gone in that moment: kept by the file it was typed in, which goes from here next, no one would look for it.
 * So does what was typed in a document since the last that was kept of it (typedAfter.ts).
 */
export async function cellsWentIn(user: string, fileId: string, over: string, copy: string, went: Went, beside = false): Promise<void> {
  const made = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(copy)}?supportsAllDrives=true&fields=headRevisionId`).catch(() => null);
  const facts = made?.ok ? ((await made.json().catch(() => null)) as Pick<FileResource, "headRevisionId"> | null) : null;
  await enteredIn(user, fileId, over, copy, facts?.headRevisionId ?? "", went, beside);
  if (!beside) await typedAheadIn(user, fileId, copy, true);
}

/** Whether a save left here has in it what another of its opening's had (saveNames.ts). */
export async function leftHas(user: string, fileId: string, save: string): Promise<boolean> {
  const left = await readWrittenEntry<Left>(NAME, user, fileId);
  return Boolean(left?.bytes && left.by === user && hasIn(left.save, save));
}

/** The editor of a file here is done with it: what it has left goes from the next page that looks. */
export const leaveHere = endTurn;

/**
 * What the person's own page left of a file here, to be shown while it goes to the drive (firstLook.ts): read, and nothing
 * done with it. None of what was kept as another's, or by an earlier version, which can't say whose it is, however the
 * accounts here are named. (Its sending holds the file's name among the editors here meanwhile, as an open one does.)
 */
export async function leftHere(user: string, fileId: string): Promise<Uint8Array | null> {
  if (!signedInAs(user)) return null;
  const left = await readWrittenEntry<Left>(NAME, user, fileId);
  return left?.bytes && left.by === user && signedInAs(user) ? left.bytes : null;
}

/**
 * The file as its editor opens it: with what was left of it here where that couldn't go to the drive yet (sendLeftSave),
 * to be edited on and saved as it was; else as the drive has it. Not where someone else edits it now, nor in another tab.
 */
export async function withLeft(fileId: string, opened: Opened, file: Host): Promise<Host> {
  if (!opened.canWrite || (opened.editing && !opened.editing.me)) return file;
  const left = await readWrittenEntry<Left>(NAME, person(), fileId);
  if (!left?.bytes || !left.by || (await openHere(fileId))) return file;
  const content = { version: left.over, bytes: left.bytes, changed: true, locale: left.locale, unheard: unheardWith(left.unheard, left.save), asks: stillAsked(left) };
  return { ...file, content: async () => content };
}
/** What the editor that opens with it is to ask first: anything, where it couldn't be looked at. */
const stillAsked = ({ asks, bytes, name }: Left): ToAsk | undefined => (asks === undefined && isWorkbook(bytes, name) ? { lost: [], judged: false } : asks ?? undefined);

/**
 * What the person is to be asked about before it goes over the file: as it says itself, or, where it wasn't looked at —
 * kept at the moment its page was left, or by a version before that said nothing of it — by the file as it is now, and
 * said from then on.
 */
async function toAsk(user: string, fileId: string, left: Left, file: () => Promise<Uint8Array>): Promise<ToAsk | null> {
  if (left.asks !== undefined || !isWorkbook(left.bytes, left.name)) return left.asks ?? null;
  const asks = await lostOver(await file(), left.bytes);
  await changeWrittenEntries<Left>(NAME, user, [fileId], (all) => {
    if (all[fileId]?.by === user && all[fileId].save === left.save) all[fileId] = { ...all[fileId], asks };
  });
  return asks;
}
/** Whether the file's newest version is one someone else put there. */
async function byAnother(fileId: string, over: string): Promise<boolean> {
  const response = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=headRevisionId,lastModifyingUser(me)`).catch(() => null);
  const now = response?.ok ? ((await response.json().catch(() => null)) as Pick<FileResource, "headRevisionId" | "lastModifyingUser"> | null) : null;
  return Boolean(now?.headRevisionId) && now?.headRevisionId !== over && now?.lastModifyingUser?.me === false;
}

export const same = (one: Uint8Array, other: Uint8Array): boolean => one.length === other.length && one.every((byte, at) => byte === other[at]);

/** The file's newest version as the drive gives it; null where it can't be had, or isn't as long as `size`, asked first. */
async function newest(fileId: string, size: number): Promise<Content | null> {
  const at = `/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`;
  const facts = await fetchSignedIn(`${at}&fields=size,headRevisionId`).catch(() => null);
  const now = facts?.ok ? ((await facts.json().catch(() => null)) as Pick<FileResource, "size" | "headRevisionId"> | null) : null;
  if (Number(now?.size) !== size) return null;
  const response = await fetchSignedIn(`${at}&alt=media`).catch(() => null);
  const taken = response?.ok ? await response.arrayBuffer().catch(() => null) : null;
  return taken && { version: now?.headRevisionId ?? "", bytes: new Uint8Array(taken) };
}

/**
 * The file's newest version in the drive, where it is these bytes: by its checksum, where this browser makes one, else —
 * at a plain http address, or of a file with none — by its content; null where it isn't, or neither can be told.
 */
async function inDrive(fileId: string, bytes: Uint8Array, file?: Host): Promise<string | null> {
  const digest = await browserSha256(bytes);
  if (digest) {
    const response = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=sha256Checksum,headRevisionId`).catch(() => null);
    const now = response?.ok ? ((await response.json().catch(() => null)) as Pick<FileResource, "sha256Checksum" | "headRevisionId"> | null) : null;
    if (now?.sha256Checksum) return now.sha256Checksum === digest ? now.headRevisionId ?? "" : null;
  }
  const now = file ? await file.content().catch(() => null) : await newest(fileId, bytes.length);
  return now && same(now.bytes, bytes) ? now.version : null;
}

/** Whether one of the file's versions is these bytes, by its checksum; null where the drive can't be asked now. */
async function inVersions(fileId: string, bytes: Uint8Array): Promise<boolean | null> {
  const digest = await browserSha256(bytes);
  if (!digest) return false;
  for (let page = ""; ;) {
    const at = `/drive/v3/files/${encodeURIComponent(fileId)}/revisions?fields=nextPageToken,revisions(sha256Checksum)&pageSize=1000`;
    const response = await fetchSignedIn(page ? `${at}&pageToken=${encodeURIComponent(page)}` : at).catch(() => null);
    // Out of the person's reach, it has none they can have.
    if (response?.status === 403 || response?.status === 404) return false;
    const now = response?.ok ? ((await response.json().catch(() => null)) as RevisionList | null) : null;
    if (!now) return null;
    if (now.revisions?.some(({ sha256Checksum }) => sha256Checksum === digest)) return true;
    if (!(page = now.nextPageToken ?? "")) return false;
  }
}

/**
 * Waits while the worker of this page still carries a save of that name on to the drive (web/public/sw-saves.js): it
 * is sent again only where it didn't get there. A worker of an earlier version answers nothing, and carries none so.
 */
function carriedOn(save: string): Promise<void> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve();
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    let wait = window.setTimeout(done, 2_000);
    port1.onmessage = ({ data }: MessageEvent<{ carried?: boolean; done?: boolean }>) => {
      window.clearTimeout(wait);
      // Carried: told once it is done, and given up waiting for as the drive gives up on a save on its way (turns.go).
      if (data?.carried) return void (wait = window.setTimeout(done, 6 * 60_000));
      port1.close();
      done();
    };
    worker.postMessage({ type: "leafen-office-save-carried", name: save }, [port2]);
  });
}

/**
 * Sends the file's save kept here, where no editor in this browser has the file: in its turn, once the page that kept
 * it is gone. `opening` where the file is opening on this page, which then says if it went in a copy. The one place it
 * goes over the file from: only with nothing to ask of it. `gone` where no screen will ask: it goes in a copy then. It
 * throws where it can't go just now, and may later: the drive not reached or with no room, someone else at the file.
 */
async function sendLeft(user: string, entry: string, { opening = false, gone = false }: { opening?: boolean; gone?: boolean } = {}): Promise<void> {
  const left = await readWrittenEntry<Left>(NAME, user, entry), fileId = fileOfEntry(entry), beside = entry !== fileId;
  if (!left?.bytes || typeof left.save !== "string" || left.by !== user) return;
  // Written without the drive, it goes with what this device has of the file, as one (offline.ts `lastHere`).
  if ((await changedHere(user).catch((): string[] => [])).includes(fileId)) return;
  await carriedOn(left.save);
  if (!signedInAs(user)) return;
  await whereFree(fileId, async () => {
    const done = () => (beside ? letGoBeside(user, entry, left.save) : letGo(user, fileId, left.save));
    // There already, its answer never come: the cells entered since go on over the version it made.
    const there = async (file?: Host) => {
      const version = await inDrive(fileId, left.bytes, file);
      if (version) await enteredOver(user, fileId, left.over, version, left);
      if (version !== null) await done();
      return version !== null;
    };
    if (beside) {
      const has = await inVersions(fileId, left.bytes);
      if (has !== false) return has ? void (await done()) : undefined;
    } else if (await there()) return;
    const opened = await openForEditing(fileId).catch((error: unknown) => {
      if (error instanceof NotOpened && (error.status === 403 || error.status === 404)) return null;
      throw error;
    });
    if (!signedInAs(user)) return;
    const name = left.name || fileId;
    const wentIn = async (copy: string) => (await cellsWentIn(user, fileId, left.over, copy, left, beside), await done());
    // Out of the person's reach now: what they changed is in a copy of their own or waits for one, is with the file's owner,
    // or stays here (unsentCopies.ts). Of a file they might not take, a cell left open waits by that: no copy may ever be theirs.
    const nowhere = async () => (await forgetTyped(user, fileId), await done());
    const inOwn = async () => {
      // The one its page's copy of the same has, where that was making it as it went (fileFate.tsx).
      const id = copyIdOf(left.save, left.unheard), taken = left.held === true;
      const own = await keepInCopy(user, fileId, left.bytes, name, typeOf(name), left.locale, taken, id);
      if (own === "left" || own === "kept") sayLeft(user, own, name);
      if (own === "waits") sayHereOnce(user, taken ? "heldWaits" : "waits", id, name);
      if (own === "lost") return;
      if (typeof own !== "string") return wentIn(own.id);
      await (own === "waits" && !taken ? wentIn(id) : nowhere());
    };
    if (!opened) return inOwn();
    const file = host(opened);
    // Or in what a later save of the same page made, which got there as that went and was never answered, nor kept here:
    // all of this one is in it, and a copy of it would be of what the file has.
    const inLater = async () => {
      const version = await file.savedIn(left.save);
      if (version === null) return false;
      if (!beside) await enteredOver(user, fileId, left.over, version, left);
      await done();
      return true;
    };
    if (await inLater()) return;
    const apart = async () => {
      // Not reached, it waits here still.
      const copied = await keepApart(file, left.bytes, name, typeOf(name), user, left.locale, copyIdOf(left.save, left.unheard), left.held === true).catch((error: unknown) => {
        if (error instanceof Unreached) throw error;
        return "";
      });
      if (copied === LEFT) return sayLeft(user, "left", name), nowhere();
      if (!copied) return inOwn();
      // Sent from another page than the file's, its next opening here says so all the same.
      sayKeptApart(fileId, copied, opening ? "" : user);
      await wentIn(copied);
    };
    if (beside || !opened.canWrite) return apart();
    // To be asked about first, it waits for the person to open the file; over what someone else put there since, it goes in a copy, as all does.
    if (await toAsk(user, fileId, left, async () => (await file.content()).bytes)) return gone || (await byAnother(fileId, left.over)) ? apart() : undefined;
    // Someone edits it now: it waits for them, as two would write over each other.
    if (!(await file.lock(left.lock))) throw new LockedElsewhere("someone edits the file");
    // Kept while it goes, as an open editor keeps it: a large file on a slow line takes minutes.
    const keep = window.setInterval(() => void file.refresh(left.lock).catch(() => null), renewEvery);
    try {
      const { version } = await file.save(left.lock, left.bytes, {
        from: { version: left.over, bytes: left.bytes, changed: true, unheard: left.unheard }, byItself: left.byItself, locale: left.locale, named: () => left.save,
      });
      await enteredOver(user, fileId, left.over, version, left);
      await done();
    } catch (error) {
      if (error instanceof NewerVersion) return (await there(file)) || (await inLater()) ? undefined : apart();
      throw error;
    } finally {
      window.clearInterval(keep);
      // Let go of before the file opens here, which takes its own lock: but for one held already by that name, which the page
      // before this one left to it (wopi.ts takeHere). Another window of the person's had the file back in between.
      if (opening && opened.editing) file.handOn(left.lock);
      else if ((await file.unlock(left.lock).catch(() => null))?.ok) lockGone(fileId, left.lock);
    }
  });
}

/** Sends what a page of the file left on this device before the file opens here, so that it opens with it, or says that it waits here for a copy; or once its screen is `gone`. */
export async function sendLeftSave(fileId: string, gone = false): Promise<void> {
  if (!gone) await lastOneGone(fileId);
  const user = person(), left = user ? (await writtenEntries(NAME, user)).filter((entry) => fileOfEntry(entry) === fileId) : [];
  if (!left.length) return void (user && (await sayWaiting(user, fileId)));
  const sent = inTurn(fileId, async () => {
    for (const entry of left) await sendLeft(user, entry, { opening: true, gone }).catch(() => undefined);
  }).catch(() => undefined);
  // Another tab that has the file open sends its own: one on its way is waited for, one that can't go isn't.
  await ((await openHere(fileId)) ? Promise.race([sent, new Promise((done) => window.setTimeout(done, 5_000))]) : sent);
  await sayWaiting(user, fileId);
}

/** How long after one that couldn't go it is tried again: longer each time, the drive refusing a large one it has no room for once it has all of it (ms). */
const againFirst = 5_000, againMost = 10 * 60_000;

/**
 * Sends the saves the person's pages left on this device: now, as another page here keeps one (once that page is gone,
 * where it didn't send it), as the network comes back, and a while after one that couldn't go — but the file this page
 * opens (`opening`), whose opening sends its own. Where a browser can't tell when a page is gone, only a file's opening
 * sends it. Answers how to stop.
 */
export function sendLeftSaves(user: string, opening = ""): () => void {
  if (typeof navigator.locks === "undefined") return () => undefined;
  // What stops the waiting for each one's page to be gone, and how often each couldn't go.
  const waits = new Map<string, () => void>(), tries = new Map<string, { many: number; timer: number }>();
  let stopped = false;
  // Told as it is kept, its page is there still, and asks the person maybe whether to go: what goes is what it has left
  // by the time it is gone. Told again once that was read, it is looked at again after.
  const send = (entry: string) => {
    const fileId = fileOfEntry(entry);
    if (stopped || fileId === opening || waits.has(entry)) return;
    window.clearTimeout(tries.get(entry)?.timer);
    waits.set(entry, whenFree(fileId, () => void inTurn(fileId, () => {
      waits.delete(entry);
      return sendLeft(user, entry);
    }).then(() => tries.delete(entry), () => {
      const many = tries.get(entry)?.many ?? 0;
      if (!stopped) tries.set(entry, { many: many + 1, timer: window.setTimeout(send, Math.min(againMost, againFirst * 2 ** many), entry) });
    })));
  };
  const all = () => void writtenEntries(NAME, user).then((left) => left.forEach(send), () => undefined);
  const heard = ({ data }: MessageEvent<{ user?: string; fileId?: string }>) => {
    if (data?.user === user && data.fileId) send(data.fileId);
  };
  all();
  told?.addEventListener("message", heard);
  window.addEventListener("online", all);
  // What only a file's opening sends is sent so too then, behind what else goes.
  const moved = sendsWhatWaits(async () => {
    all();
    void opensWhatWaits(user, opening).catch(() => undefined);
  });
  return () => {
    stopped = true;
    moved();
    waits.forEach((stop) => stop());
    tries.forEach(({ timer }) => window.clearTimeout(timer));
    told?.removeEventListener("message", heard);
    window.removeEventListener("online", all);
  };
}
