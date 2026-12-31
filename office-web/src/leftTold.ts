// What an editor's page left unsaved of a file its person might not take, sent from another page of theirs or as this one
// goes on to another: it is with the file's owner, or stays on this device — for good, or till the drive takes it: one
// with no room for it, whoever's file it is of —, and the next screen says so once
// (LeftSaid.tsx) — in this tab, whatever page of it shows by then. Said to wait here, it is said where it went as it
// goes, in each tab that says so still.
const KEY = "leafen:office:left", TOLD = "leafen-office-left";

/** Its copy in the drive: `beside` the file it is of, or in the person's own. */
export type LeftCopy = { id: string; name: string; type: string; beside: boolean };
/** `name` is the file's it was changed in, `change` what it is known by while it waits, and `copy` where it went since. */
export type LeftSaying = { user: string; what: "left" | "kept" | "waits" | "heldWaits"; name: string; change?: string; copy?: LeftCopy };

function sayings(all: LeftSaying[]): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(TOLD));
}

export const sayLeft = (user: string, what: LeftSaying["what"], name: string, change?: string): void => sayings([...leftSaid(user), { user, what, name, change }]);

/** Says that a change of a file stays or waits here, once in a tab however often the drive is asked to take it. */
export function sayHereOnce(user: string, what: Exclude<LeftSaying["what"], "left">, change: string, name: string): void {
  const told = `${KEY}:${change}`;
  if (window.sessionStorage.getItem(told)) return;
  window.sessionStorage.setItem(told, "1");
  sayLeft(user, what, name, change);
}

type Gone = { user: string; change: string; to: LeftCopy | "left" };
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("leafen-office-left-gone");
/** What this tab says waits here is said where it went; false where it says nothing of it. */
function goneHere({ user, change, to }: Gone): boolean {
  const all = leftSaid(user), said = all.find((one) => one.change === change);
  if (!said) return false;
  const now: LeftSaying = to === "left" ? { user, what: to, name: said.name } : { user, what: "waits", name: said.name, copy: to };
  sayings(all.map((one) => (one === said ? now : one)));
  return true;
}
tabs?.addEventListener("message", ({ data }: MessageEvent<Gone>) => void goneHere(data));

/** Says where what waited here went, wherever it is said to wait; answers whether this tab said so. */
export function sayGone(user: string, change: string, to: Gone["to"]): boolean {
  tabs?.postMessage({ user, change, to } satisfies Gone);
  return goneHere({ user, change, to });
}

/** What is still to be read of it by the person. */
export function leftSaid(user: string): LeftSaying[] {
  try {
    return (JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]") as LeftSaying[]).filter((one) => one.user === user);
  } catch {
    return [];
  }
}

/** The first of it is read. */
export function leftRead(user: string): void {
  sayings(leftSaid(user).slice(1));
}

export function onLeftSaid(heard: () => void): () => void {
  window.addEventListener(TOLD, heard);
  return () => window.removeEventListener(TOLD, heard);
}
