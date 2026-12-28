// What the person does to a file in a kind's home — out of the list, a new
// name, and each undone — shows in the list and is told as they press, as the
// drive's own lists do (leafen-drive drive-web files/doing.ts): the server is
// asked after, and what it refuses goes back as it was, with why. Here the
// notice comes with the press, and its undo may be pressed before the server
// has answered what it takes back: a file is asked of one thing at a time, in
// turn, and an undo of what was refused asks nothing.
import { useCallback, useRef } from "react";
import { backAsListed, gone, listEdits, placed, type ListEdit } from "@leafen/shared-web/listPages";
import { compareNames } from "@leafen/shared-web/nameOrder";
import { isSomeoneElses } from "@leafen/shared-web/someoneElses";
import { removeFromView, rename, trash, type OfficeFile, type Order, type Owner } from "./api";
import { t } from "./i18n";
import { Refusal, saidOf } from "./refusals";

export type Toast = { text: string; undo?: () => void };

/** What a home's list is of: the key it is read by. */
export const listKey = (mimeTypes: string[], owner: Owner, order: Order, words: string): string => JSON.stringify([mimeTypes, owner, order, words]);
const orderOf = (key: string): Order => (JSON.parse(key) as [string[], Owner, Order, string])[2];

/** What the person did that the home's list shows before the server says it. */
export const homeEdits = listEdits<OfficeFile>();

/** A file under another name, in its place by it where the list goes by names. */
const named = (id: string, name: string, language: string): ListEdit<OfficeFile> => (items, key, more) => {
  const file = items.find((item) => item.id === id);
  if (!file) return undefined;
  const now = { ...file, name };
  if (orderOf(key) !== "name_natural") return items.map((item) => (item === file ? now : item));
  const out = placed(items.filter((item) => item !== file), now, (one, other) => compareNames(language, one.name, other.name) || (one.id < other.id ? -1 : 1));
  // Last of those read, with more to read, it may belong further on.
  return more && out.at(-1) === now ? out.slice(0, -1) : out;
};

/** What came of a thing asked of the server: `unheard` where no answer of its came, so it may have been done. */
type Outcome = "done" | "refused" | "unheard";
// The last thing asked of each file, till it is answered.
const turns = new Map<string, Promise<Outcome>>();

// The page going waits for no answer: what is to be asked in turn is asked then, as the browser lets it go on past the page.
let going: Promise<Outcome>, go: () => void;
const wait = () => void (going = new Promise((left) => (go = () => left("done"))));
wait();
window.addEventListener("pagehide", () => (go(), wait()));

type Change = {
  /** What it makes of the list, and what puts that back. */
  shown: ListEdit<OfficeFile>; back: ListEdit<OfficeFile>;
  ask: () => Promise<void>;
};

const notThere = (error: unknown) => error instanceof Refusal && error.status === 404;

/**
 * Shows a change at once and has the server do it, in its file's turn; one that `undoes` what was last asked of the
 * file asks nothing where that was refused. Throws what refused it, the list as the server was last known to have it:
 * without a file no longer there.
 */
async function change(id: string, { shown, back, ask }: Change, undoes = false): Promise<void> {
  const release = homeEdits.hold(shown);
  const before = turns.get(id);
  let last = "done" as Outcome;
  const asked = (async () => {
    if (before) last = await Promise.race([before, going]);
    if (!undoes || last !== "refused") await ask();
  })();
  const outcome = asked.then((): Outcome => "done", (error: unknown) => (error instanceof Refusal ? "refused" : "unheard"));
  turns.set(id, outcome);
  try {
    await asked;
  } catch (error) {
    // What it was to take back never known as done, nor it: the list is as before both.
    const asBefore = undoes && last === "unheard" && !(error instanceof Refusal);
    homeEdits.show(notThere(error) ? gone([id]) : asBefore ? shown : back);
    throw error;
  } finally {
    release();
    if (turns.get(id) === outcome) turns.delete(id);
  }
}

/** What the home's files may have done to them, each told (`tell`) as it is pressed; `load` reads the list again. */
export function useHomeChanges({ key, files, language, load, tell }: {
  key: string; files: OfficeFile[] | null; language: string; load: () => void; tell: (toast: Toast) => void;
}) {
  const now = useRef({ key, files });
  now.current = { key, files };
  // Told as it is done, with a way back; refused, why is told instead — unless undone by then, when it is as the person wants it.
  const make = useCallback((id: string, words: string, undone: string, on: Change, off: Change) => {
    const refused = (error: unknown) => {
      // The server answered, and may know the list otherwise than it is shown; one not reached says so as it is again.
      if (error instanceof Refusal) load();
      tell({ text: t("home.failed", { message: saidOf(error) }) });
    };
    let takenBack = false;
    const from = now.current.key;
    void change(id, on).catch((error: unknown) => (!takenBack || notThere(error)) && refused(error));
    tell({
      text: words,
      undo: () => {
        takenBack = true;
        tell({ text: undone });
        // Another list shown by now can't tell where the file stands in it.
        void change(id, off, true).then(() => now.current.key !== from && load(), refused);
      },
    });
  }, [load, tell]);
  /** Out of the person's lists: to the trash, or a file of someone else's out of their view alone. */
  const take = useCallback((file: OfficeFile) => {
    const [out, words] = isSomeoneElses(file) ? ([removeFromView, "home.removedFromView"] as const) : ([trash, "home.removed"] as const);
    const [away, back] = [gone<OfficeFile>([file.id]), backAsListed([file], (visit) => visit(now.current.key, { items: now.current.files ?? [] }))];
    make(file.id, t(words), t("home.restored"),
      { shown: away, back, ask: () => out(file.id, true) }, { shown: back, back: away, ask: () => out(file.id, false) });
  }, [make]);
  /** Under another name. */
  const call = useCallback((file: OfficeFile, name: string) => {
    const [anew, asWas] = [named(file.id, name, language), named(file.id, file.name, language)];
    make(file.id, t("home.renamed"), t("home.nameRestored"),
      { shown: anew, back: asWas, ask: () => rename(file.id, name) }, { shown: asWas, back: anew, ask: () => rename(file.id, file.name) });
  }, [make, language]);
  return { take, rename: call };
}
