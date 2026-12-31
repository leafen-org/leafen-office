// The name an editor locks a file by. It is kept in this browser while the
// file is locked by it, so that where the lock could not be let go — the
// network gone as the page closed, the browser killed — the next to open the
// file here, or to send what was changed in it, goes on with the same lock
// instead of finding the file held by someone: themself. One editor of a file
// at a time here takes it, held by the browser's own lock of that name. Kept
// on the disk before the lock is taken (shared-web writtenHere.ts): kept in
// localStorage, which Chrome writes to the disk a while later, it could go
// with a browser killed within the minute, and the file opened again here was
// held by its own lost name till the lock lapsed.
import { randomUUID } from "@leafen/shared-web/browserCrypto";
import { changeKept, readKept } from "@leafen/shared-web/writtenHere";

const NAMES = "leafen-office-lock-names";
/** Where an earlier version kept a file's name, taken in as it is next asked for. */
const keptBefore = (fileId: string) => `leafen:office:lock:${fileId}`;
const editorOf = (fileId: string) => `leafen-office-${fileId}`;

const before = (fileId: string, forget = false): string | null => {
  try {
    if (forget) window.localStorage.removeItem(keptBefore(fileId));
    return forget ? null : window.localStorage.getItem(keptBefore(fileId));
  } catch {
    return null;
  }
};

/** The name the file was last locked by here, or a new one — on the disk once it is answered. */
const left = async (fileId: string): Promise<string> => {
  const kept = (await readKept<string>(NAMES, ""))[fileId];
  if (kept) return kept;
  const name = before(fileId) ?? randomUUID();
  if (await changeKept<string>(NAMES, "", (names) => void (names[fileId] = name))) before(fileId, true);
  return name;
};

const handedTo = (fileId: string) => `leafen:office:lock-handed:${fileId}`;
/** Leaves the name this page has locked the file by to itself, for as it is opened again in its tab. */
export function handName(fileId: string, name: string): void {
  try {
    window.sessionStorage.setItem(handedTo(fileId), name);
  } catch { /* A browser that keeps nothing: the file is held by a name lost with the page, till the lock lapses. */ }
}
/** The name the page before this one left it, once. */
const handed = (fileId: string): string | null => {
  try {
    const name = window.sessionStorage.getItem(handedTo(fileId));
    window.sessionStorage.removeItem(handedTo(fileId));
    return name;
  } catch {
    return null;
  }
};

/** The files this page is the one editor of here. */
const edited = new Set<string>();

/**
 * The name to lock a file by, held as the one editor of it in this browser until `until` settles; a new one where another
 * page here has it. One this page locked it by before it was opened again (hold.ts takenForHere) stays its name.
 */
export function lockName(fileId: string, until: Promise<void>): Promise<string> {
  const mine = handed(fileId);
  const another = () => mine ?? randomUUID();
  if (!navigator.locks) return Promise.resolve(another());
  return new Promise((named) => {
    void navigator.locks.request(editorOf(fileId), { ifAvailable: true }, async (held) => {
      if (held) (edited.add(fileId), window.addEventListener("beforeunload", leaving));
      if (held && mine) await lockKept(fileId, mine).catch(() => undefined);
      named(held && !mine ? await left(fileId).catch(another) : another());
      return held ? until.finally(() => edited.delete(fileId) && !edited.size && window.removeEventListener("beforeunload", leaving)) : undefined;
    }).catch(() => named(another()));
  });
}

/** Whether this page is that one editor, or a browser can't tell. */
export const editedHere = (fileId: string): boolean => !navigator.locks || edited.has(fileId);

/** Tells, once, as no editor in this browser has the file any more. Answers what stops it. */
export function whenFree(fileId: string, told: () => void): () => void {
  const stop = new AbortController();
  void navigator.locks?.request(editorOf(fileId), { signal: stop.signal }, () => told()).catch(() => undefined);
  return () => stop.abort();
}

/** Whether an editor in this browser has the file. */
export const openHere = async (fileId: string): Promise<boolean> =>
  Boolean((await navigator.locks?.query().catch(() => null))?.held?.some(({ name }) => name === editorOf(fileId)));

/**
 * How long a page that says nothing is waited for (ms): closed, or dead, it may have its file here a while longer, over a
 * drawing, or over writing out what it leaves, which takes a slow computer seconds.
 */
const goesWithin = 5_000;
/** How long one that sends the drive what was left of the file is waited for. */
const sendsWithin = 10_000;
/** The files this page does something with as no editor here has them (whereFree). */
const sending = new Set<string>();
type Asked = { who?: string; me?: string; stays?: boolean };
const asking = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("leafen-office-editors");
/**
 * Asked whether it may be left, or a link of its own pressed, a page is taken to be going: told to go, it hears a question
 * more before it is gone. Still there after so many turns of its own (a tenth of a second each, none while it asks the
 * person, or keeps what is to be left first), it stays after all.
 */
const turnsLeft = 20;
let going = 0, keeping = 0;
const askedOf = new Set<string>();
const answers = (fileId: string) => {
  if (going) askedOf.add(fileId);
  asking?.postMessage({ me: fileId, stays: edited.has(fileId) && !going } satisfies Asked);
};
const turn = () => {
  if (!keeping) going -= 1;
  if (going > 0) return void window.setTimeout(turn, 100);
  askedOf.forEach((fileId) => edited.has(fileId) && answers(fileId));
  askedOf.clear();
};
const leaving = () => {
  if (!going) window.setTimeout(turn, 100);
  going = turnsLeft;
};
/** The page goes elsewhere by itself, once what it has is `kept`. */
export function goesOnce(kept: Promise<unknown>): void {
  if (!edited.size) return;
  leaving();
  keeping += 1;
  void kept.catch(() => undefined).then(() => ((keeping -= 1), leaving()));
}
asking?.addEventListener("message", ({ data }: MessageEvent<Asked>) => {
  if (data?.who && (edited.has(data.who) || sending.has(data.who))) answers(data.who);
});

/**
 * Waits for a page here that has the file and is on its way out, or sends what one left of it: opened meanwhile, the file
 * was held by a page no longer there, and read alone, without what was typed last. A tab that edits it says so, and isn't
 * waited for.
 */
export async function lastOneGone(fileId: string): Promise<void> {
  if (!asking || edited.has(fileId) || !(await openHere(fileId))) return;
  let stops: () => void = () => undefined, most = 0;
  const heard = new AbortController();
  await new Promise<void>((done) => {
    most = window.setTimeout(done, goesWithin);
    stops = whenFree(fileId, done);
    asking.addEventListener("message", ({ data }: MessageEvent<Asked>) => {
      if (data?.me !== fileId) return;
      window.clearTimeout(most);
      if (data.stays) done();
      else most = window.setTimeout(done, sendsWithin);
    }, { signal: heard.signal });
    asking.postMessage({ who: fileId } satisfies Asked);
  });
  window.clearTimeout(most);
  heard.abort();
  stops();
}

/** Does something with a file that no editor in this browser has, by the name it was last locked by here; null where one has it. */
export async function whereFree<T>(fileId: string, work: (lock: string) => Promise<T>): Promise<T | null> {
  if (!navigator.locks) return work(randomUUID());
  return navigator.locks.request(editorOf(fileId), { ifAvailable: true }, async (held) => {
    if (!held) return null;
    sending.add(fileId);
    return work(await left(fileId)).finally(() => sending.delete(fileId));
  });
}

/** The drive has let the lock go: its name is no more. */
export function lockGone(fileId: string, name: string): void {
  void changeKept<string>(NAMES, "", (names) => {
    if (names[fileId] === name) delete names[fileId];
  });
}

/** The drive holds the lock by that name again, taken back after it was let go of: it is kept again, on the disk once this is answered. */
export async function lockKept(fileId: string, name: string): Promise<void> {
  await changeKept<string>(NAMES, "", (names) => void (names[fileId] = name));
}
