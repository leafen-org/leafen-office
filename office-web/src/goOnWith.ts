// An editor goes on with a copy it saved beside its file, as the person chose (savesAsked.ts): what they write from then
// on is the copy's, and the file is as it was.
import type { Held } from "./hold";
import { fileOf, host, openedCopy, type Copy, type Opened } from "./wopi";

/** Takes the copy's lock, lets the file's go, and has the page's address be the copy's: its ID; null where it can't be had. */
export async function goOnWith(copy: Copy, editing: Opened, lock: string, held: Held): Promise<string | null> {
  const reached = openedCopy(copy, editing), next = host(reached);
  if (!(await next.lock(lock).catch(() => false))) return null;
  void held.file().unlock(lock);
  held.switchTo(next, reached);
  if (copy.HostEditUrl) window.history.replaceState(window.history.state, "", `${copy.HostEditUrl}${window.location.search}`);
  return fileOf(copy.Url);
}
