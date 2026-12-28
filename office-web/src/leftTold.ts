// What an editor's page left unsaved of a file its person might not take, sent from another page of theirs or as this one
// goes on to another: it is with the file's owner, or stays on this device, and the next screen says so once
// (LeftSaid.tsx) — in this tab, whatever page of it shows by then.
const KEY = "leafen:office:left", TOLD = "leafen-office-left";

/** `name` is the file's it was changed in. */
export type LeftSaying = { user: string; what: "left" | "kept"; name: string };

export function sayLeft(user: string, what: LeftSaying["what"], name: string): void {
  window.sessionStorage.setItem(KEY, JSON.stringify([...leftSaid(user), { user, what, name } satisfies LeftSaying]));
  window.dispatchEvent(new Event(TOLD));
}

/** Says that a change of a file stays here, once in a tab however often the drive is asked to take it. */
export function sayKeptOnce(user: string, change: string, name: string): void {
  const told = `${KEY}:${change}`;
  if (window.sessionStorage.getItem(told)) return;
  window.sessionStorage.setItem(told, "1");
  sayLeft(user, "kept", name);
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
  window.sessionStorage.setItem(KEY, JSON.stringify(leftSaid(user).slice(1)));
  window.dispatchEvent(new Event(TOLD));
}

export function onLeftSaid(heard: () => void): () => void {
  window.addEventListener(TOLD, heard);
  return () => window.removeEventListener(TOLD, heard);
}
