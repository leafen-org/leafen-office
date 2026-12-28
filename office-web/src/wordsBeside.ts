// What is written beside a file and not sent — a comment, an answer to one —,
// held by the page for as long as it is open: the panes beside a file stand
// one at a time, and one closed, or gone as another opens, has its words as it
// is opened again, those too that couldn't be sent and came back meanwhile.
import { useCallback, useSyncExternalStore } from "react";
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { useDraft } from "./drafts";

type Words = Record<string, string>;

const none: Words = {};
const held = new Map<string, Words>();
const heard = new Set<() => void>();
const hears = (change: () => void) => {
  heard.add(change);
  return () => void heard.delete(change);
};

/** The words in the boxes of a pane beside a file, by box, for the person signed in; and how a box's are changed. The page isn't left without asking while there are any (drafts.ts). */
export function useWordsBeside(pane: string): [Words, (box: string, change: (now: string) => string) => void] {
  const key = `${loadSession()?.user.id ?? ""} ${pane}`;
  const words = useSyncExternalStore(hears, () => held.get(key) ?? none);
  const change = useCallback((box: string, change: (now: string) => string) => {
    const { [box]: now = "", ...others } = held.get(key) ?? none;
    const next = change(now);
    if (next) held.set(key, { ...others, [box]: next });
    else if (Object.keys(others).length) held.set(key, others);
    else held.delete(key);
    heard.forEach((tell) => tell());
  }, [key]);
  useDraft(Object.values(words).some((one) => one.trim()));
  return [words, change];
}
