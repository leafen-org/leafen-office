// Holding a file while it is edited — the one way both editors (Word,
// Excel, PowerPoint and Hangul) keep it: the WOPI lock renewed, and taken
// back under the same lock when it lapsed while no one else took it (a
// computer asleep, a network away); the access token renewed before it
// runs out; and a save refused for a lapsed lock made again once the lock
// is back. What only someone else's lock or a failure can stop is told
// (lost), never dropped; and so is another version of the file put in the
// drive outside the editor (newer), which the lock doesn't stop. The access
// token ends with the sign-in it was given in: refused, another is asked for
// — the person may have signed in anew — and where none is given, that the
// sign-in ended is told (signedOut), and once more when it is back. The page
// left, the lock is let go of; a page the browser kept whole and shows again
// by Back takes it back under the same name before anything is saved, or,
// someone else holding the file now, is told lost and reads it.
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { tellTab } from "@leafen/shared-web/tabState";
import { handName, lockGone, lockKept, openHere } from "./lockName";
import { Refusal } from "./refusals";
import { host, LockedElsewhere, NewerVersion, NotOpened, openForEditing, Unreached, type Opened } from "./wopi";

type File = ReturnType<typeof host>;

/**
 * How often the lock is renewed: every minute, which a browser keeps to even
 * for a page out of sight. The server lets a lock of Leafen's own editors go
 * a few minutes after it was last renewed, so a file left open in a browser
 * that died, on a computer gone or a network lost, is soon free for others.
 */
export const renewEvery = 60_000;
/** A gap between ticks this long is a computer that slept. */
const tickEvery = 30_000;
const sleptGap = 2 * 60_000;
/** How long before the access token runs out it is renewed. */
const tokenMargin = 30 * 60_000;

export type Held = {
  /** The file as it is reached now (its access token renewed). */
  file: () => File;
  /** Runs a write under the lock, taking a lapsed lock back once and trying again; `saves`, one of what the editor has, tried again where no answer came. */
  under: <T>(write: (file: File) => Promise<T>, saves?: boolean) => Promise<T>;
  /** Takes the lock back where it lapsed: false when someone else holds it. */
  retake: () => Promise<boolean>;
  /** Asks for a new access token, the one held being refused: whether one was given. */
  readmit: () => Promise<boolean>;
  /** Goes on with another file (a copy saved beside it), already locked. */
  switchTo: (file: File, opened: Opened) => void;
  /** Stops holding: no renewing; the lock let go when `release` is true, answered once it is. */
  stop: (release: boolean) => Promise<void>;
};

/**
 * Takes a file from another of the person's own windows for this page as it is opened again (wopi.ts takeHere), which goes
 * by the same name then (lockName.ts). This browser's name for the file is left to an editor it has of it here: that one,
 * opened again once it has lost the file, would have it back by this page's name.
 */
export const takenForHere = (fileId: string, file: File, lock: string) => async (): Promise<boolean> => {
  if (!(await file.takeHere(lock))) return false;
  handName(fileId, lock);
  if (!(await openHere(fileId))) await lockKept(fileId, lock);
  return true;
};

export function holdFile(fileId: string, opened: Opened, first: File, lock: string, { lost, seen, unsaved, newer, signedOut }: {
  /** Someone else holds the file now, or the person themself elsewhere: nothing more is saved in it from here. */
  lost: () => void;
  /** The version the editor's content is of, "" where it isn't known. */
  seen: () => string;
  /** Whether the person is writing, or anything they wrote isn't saved. */
  unsaved: () => boolean;
  newer: () => void;
  /** The sign-in the file was opened with ended (true), and the person signed in again (false). */
  signedOut: (now: boolean) => void;
}): Held {
  let file = first;
  let ticket = opened;
  let stopped = false;
  // Edited in one tab at a time: the Leafen app's window offers no second one.
  tellTab({ single: true });
  const person = loadSession()?.user.id;
  let out = false;
  let asked: Promise<boolean> | null = null;
  // A person whose access was lowered is refused by the same status, with why: signing in again wouldn't help them.
  const refusedSignIn = (error: unknown) => error instanceof Refusal && error.status === 401 && error.reason !== "insufficientFilePermissions";
  const ask = async () => {
    try {
      // Someone else signed in here meanwhile: the file isn't theirs to save.
      const fresh = loadSession()?.user.id === person ? await openForEditing(fileId) : null;
      if (stopped) return false;
      if (fresh) {
        ticket = fresh;
        file = host(fresh);
        window.clearTimeout(tokenTimer);
        planToken();
        if (out) {
          out = false;
          signedOut(false);
        }
        return true;
      }
    } catch (error) {
      if (!(error instanceof NotOpened) || error.status !== 401 || stopped) return false;
    }
    if (!out) {
      out = true;
      signedOut(true);
    }
    return false;
  };
  const readmit = () => (asked ??= ask().finally(() => (asked = null)));
  // Signed in again in another tab, or back at this one.
  const heard = () => void (out && readmit());
  window.addEventListener("storage", heard);
  // Taken back, or told lost when someone else holds it; a network away is tried again later.
  const retake = async () => {
    if (stopped) return false;
    let taken: boolean;
    try {
      taken = await file.lock(lock).catch(async (error: unknown) => {
        if (!refusedSignIn(error) || !(await readmit())) throw error;
        return file.lock(lock);
      });
    } catch {
      return false;
    }
    if (!taken) lost();
    return taken;
  };
  const renew = async () => {
    const answer = await file.refresh(lock).catch(() => null);
    if (answer?.status === 409) await retake();
    if (answer?.status === 401) await readmit();
  };
  let renewer = window.setInterval(() => void renew(), renewEvery);
  // The editor's own writes on their way, and the version the last of them made: the drive has it before its answer is
  // heard here, and asked in between it says a version no one has seen yet, which is no one else's. A save no answer
  // came to may be there too (`unheard`): while there is anything to lose by it, the next, whose answer says whose the
  // version is, is waited for.
  let sending = 0, own = "", unheard = false;
  const maybeOwn = () => sending > 0 || (unheard && unsaved());
  // Looked for only while the page shows: one out of sight finds it when it is come back to, or as it saves.
  const look = async () => {
    const before = seen();
    if (!before || maybeOwn() || document.visibilityState !== "visible") return;
    const info = await file.info().catch((error: unknown) => {
      if (refusedSignIn(error)) void readmit();
      return null;
    });
    if (!stopped && !maybeOwn() && info?.Version && info.Version !== own && info.Version !== before && seen() === before) newer();
  };
  // A computer that slept may have let the lock lapse: it is taken back first thing.
  let lastTick = Date.now();
  const tick = () => {
    const now = Date.now();
    if (now - lastTick > sleptGap) void retake();
    lastTick = now;
    void look();
  };
  let ticker = window.setInterval(tick, tickEvery);
  // The page left: nothing renewed, the lock let go of — the person may not come back to it.
  let away: Promise<void> | null = null;
  const letGoHere = (leaving = false) => file.unlock(lock, leaving).then((gone) => void (gone.ok && lockGone(fileId, lock)), () => undefined);
  const left = () => {
    if (stopped || away) return;
    window.clearInterval(renewer);
    window.clearInterval(ticker);
    away = letGoHere(true);
  };
  // Shown again as it was left: opened again, as a page of another name (wopi.ts), and held again, under the lock's
  // name it had, once the lock let go of is gone.
  const back = async (event: PageTransitionEvent) => {
    if (!event.persisted || stopped || !away) return;
    await away;
    away = null;
    if (stopped) return;
    lastTick = Date.now();
    renewer = window.setInterval(() => void renew(), renewEvery);
    ticker = window.setInterval(tick, tickEvery);
    await readmit();
    if (await retake()) void lockKept(fileId, lock);
  };
  // Heard before the page's own letting go of the locks it asked for (wopi.ts), which leaves this one to its holder.
  window.addEventListener("pagehide", left, true);
  window.addEventListener("pageshow", back);
  const returned = () => {
    if (document.visibilityState !== "visible") return;
    heard();
    void renew();
    void look();
  };
  document.addEventListener("visibilitychange", returned);
  // A new ticket for the file before the one it was opened with runs out.
  let tokenTimer = 0;
  const planToken = () => {
    const ttl = ticket.accessTokenTtl;
    if (!ttl) return;
    tokenTimer = window.setTimeout(async () => {
      const fresh = loadSession()?.user.id === person ? await openForEditing(fileId).catch(() => null) : null;
      if (fresh && !stopped) {
        ticket = fresh;
        file = host(fresh);
        planToken();
      }
    }, Math.max(60_000, ttl - Date.now() - tokenMargin));
  };
  planToken();
  return {
    file: () => file,
    retake,
    readmit,
    async under(write, saves = false) {
      sending += 1;
      try {
        for (let tries = 0; ; tries += 1) {
          try {
            const sent = await write(file);
            own = (sent as { version?: string } | undefined)?.version ?? own;
            if (saves) unheard = false;
            return sent;
          } catch (error) {
            const again = tries < 2 && (error instanceof LockedElsewhere ? await retake() : refusedSignIn(error) && (await readmit()));
            if (again) continue;
            if (saves) unheard = error instanceof Unreached || (unheard && !(error instanceof NewerVersion || error instanceof LockedElsewhere));
            throw error;
          }
        }
      } finally {
        sending -= 1;
      }
    },
    switchTo(next, nextOpened) {
      file = next;
      ticket = nextOpened;
      fileId = /\/files\/([^/?]+)/u.exec(nextOpened.wopiSrc)?.[1] ?? fileId;
      window.clearTimeout(tokenTimer);
      planToken();
    },
    async stop(release) {
      if (stopped) return;
      stopped = true;
      tellTab({ single: false });
      window.clearInterval(renewer);
      window.clearInterval(ticker);
      window.clearTimeout(tokenTimer);
      document.removeEventListener("visibilitychange", returned);
      window.removeEventListener("storage", heard);
      window.removeEventListener("pagehide", left, true);
      window.removeEventListener("pageshow", back);
      // Let go of already as the page was left: nothing more to.
      if (release && !away) await letGoHere();
    },
  };
}
