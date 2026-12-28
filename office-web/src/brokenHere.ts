// A file some of which can't be read (shared-web brokenFile.js), as an editor's page has it: read by everyone, one who may
// edit it too, as its engine would take what it can't read for not being there and save the file without it. What is
// said of it, and what someone who may edit it still does with it from here: an earlier version made its newest again.
import { brokenIn } from "@leafen/shared-web/brokenFile";
import type { MessageKey } from "./i18n";
import { whereFree } from "./lockName";
import { FileBroken } from "./read";
import { Refusal } from "./refusals";
import { openAgain } from "./reopen";
import { onPhone, type DriveFacts, type host } from "./wopi";

/** Whether some of a file can't be read; one that can't be told of is left to its engine. */
export const isBroken = (bytes: Uint8Array): Promise<boolean> => brokenIn(bytes).then((parts) => parts.length > 0, () => false);

/** How long an opening waits to hear of it before it goes on: a file of the usual size is looked through by then. */
export const noneSoon = (): Promise<false> => new Promise((done) => window.setTimeout(() => done(false), 100));

/** What is said over a broken file as it is read. */
export const brokenSaid = (facts: DriveFacts): MessageKey => (facts.capabilities?.canEdit ? "editor.broken" : "editor.brokenRead");

/** Of a broken file nothing could be drawn: that is why, whatever drew it says. */
export const drawnBroken = (): never => {
  throw new FileBroken("the file is broken");
};

/**
 * Restores a version of a file that is read here, for one who may edit it; null for anyone else. The file's lock is
 * taken for the restoring alone: no one holds it who only reads.
 */
export const restoreRead = (file: ReturnType<typeof host>, facts: DriveFacts): ((version: string) => Promise<void>) | null =>
  facts.capabilities?.canEdit !== true || onPhone() ? null : async (version) => {
    const restored = await whereFree(file.id, async (lock) => {
      if (!(await file.lock(lock))) return false;
      await file.restoreVersion(lock, version).finally(() => file.unlock(lock));
      return true;
    });
    if (!restored) throw new Refusal(409, "conflict", "another editor holds the file");
    openAgain(file.id, "restored");
  };
