// Whose the comments in the file open here are, for what is done to them: what someone said is theirs to write anew and
// to take away, and anyone who edits the file may resolve it. A comment says the account it was written by (the
// package's comment-writers.js, whose rule this goes by), as two people may have one name. One that says none is by
// another program, or from before Leafen wrote it, and is told by its author's name: another's where someone else here
// has that name, else the person's own where it is theirs, and else of nobody here, which anyone who edits may take away,
// as is one of an account this server hasn't — a file could never be put in order otherwise.
import { useSyncExternalStore } from "react";
import { peopleHere, type PeopleHere } from "@leafen/shared-web/peopleHere";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import type { MessageKey } from "./i18n";

export type Whose = "mine" | "theirs" | "nobodys";
export type Writer = { name: string; account: string };
type Said = { author: string; date: string; text: string };
/** Whose a comment is. Till the file's are read, and where what is asked of the server isn't answered, it is another's. */
export type WhoseIs = (comment: Said) => Whose;
/** The package's (comment-writers.js): tells whose the comments of a file are, as more of it is known. */
export type WhoseAsKnown = (known: {
  /** The accounts of the comments the file was opened with, by their keys, "" where one says none, and the names those are under. */
  writers: Promise<Map<string, string>>; unsigned: Promise<Set<string>>;
  me: Writer; ask: (accounts: string[], names: string[]) => Promise<PeopleHere>; told: (whose: WhoseIs) => void;
}) => Promise<void>;

const another: WhoseIs = () => "theirs";
let whose: WhoseIs = another;
let turn = 0;
let person = "";
const heard = new Set<() => void>();
const follow = (tell: () => void) => {
  heard.add(tell);
  return () => void heard.delete(tell);
};
const now = (next: WhoseIs) => {
  whose = next;
  for (const tell of heard) tell();
};

/** Told as an engine starts on a file: what its keeper says of the comments it has, and who writes in it now. */
export function writersAre(asKnown: WhoseAsKnown | undefined, keeper: Pick<Parameters<WhoseAsKnown>[0], "writers" | "unsigned"> | undefined, me: Writer): void {
  const mine = ++turn;
  person = me.name;
  now(another);
  if (asKnown && keeper) void asKnown({ ...keeper, me, ask: (accounts, names) => peopleHere(fetchSignedIn, accounts, names), told: (next) => mine === turn && now(next) });
}

export const useWhose = (): WhoseIs => useSyncExternalStore(follow, () => whose);
/** The same as it is now, for what is no screen. */
export const whoseNow: WhoseIs = (comment) => whose(comment);

// Another's comment deleted in the spreadsheet's own list, put back (the package's their-comments.js), and what to say of
// it: one under the person's own name may be someone else's of that name.
const back = new Set<(why: MessageKey) => void>();
export const putBack = (author: string): void => back.forEach((tell) => tell(author === person ? "comments.maybeNotYours" : "comments.notYours"));
export const onPutBack = (tell: (why: MessageKey) => void): (() => void) => {
  back.add(tell);
  return () => void back.delete(tell);
};
