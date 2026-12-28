// A page that is asked to go keeps what was changed the moment before, and says whether the person is to be asked
// (saves.ts). Safari's engine closes a tab whose page took longer than 50 ms over it, and Firefox one that took a second:
// they ask no one, and cut off what the page was writing to its databases. An editor is over what it hands a page for
// longer than that: in Safari's engine any file, on a computer that is a little slow, in Firefox a large one. So there the
// page has them asked at once, and keeps it after: in Firefox as they are asked, in Safari as the page goes. A file too
// large for the quick place (shared-web writtenAsLeft.ts) doesn't get to the disk so in Safari, the cells typed in do: who
// goes then has been told. Elsewhere a page is waited for.
import { signInEnded } from "@leafen/shared-web/commonSignIn";

/** A file larger than this is in the database alone as its page is left. */
const large = 1_300_000;
/** Who made the browser's engine, as it says of itself: Safari's, which is every browser's on an iPhone, or Chrome's, which waits for a page. */
const maker = typeof navigator === "undefined" ? "Google" : navigator.vendor;
/** Whether the person is to be asked before a file of so many bytes is kept, not after. */
export const asksFirst = (size: number): boolean => /Apple/u.test(maker) || (size > large && !/Google/u.test(maker));

/**
 * Heard once what was changed was kept as the page is asked to go: only then may it be known that something was changed
 * the moment before. Too large to be on the disk at once, it would be cut off as the tab goes, and is asked about: it
 * gets there while the person answers.
 */
export const asksUnless = (isKept: () => (() => boolean) | undefined) => (event: BeforeUnloadEvent): void => {
  const kept = isKept();
  if (kept && !kept() && !signInEnded()) event.preventDefault();
};

/** The shortcuts that change nothing in a file, by their keys: the browser's own, and the editors' to copy, find, print and get about. */
const changesNothing = /^(?:[acfglmnopqrstw0-9=+\-,/[\]`]|Arrow.*|Home|End|Page.*|Tab|Escape|F\d+|Control|Meta|Alt|Shift|CapsLock|Dead|Process)$/iu;
const writes = /^(?:.|Enter|Tab|Backspace|Delete)$/u;
let pressed = 0;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", (event) => {
    const held = event.ctrlKey || event.metaKey;
    if (held ? !changesNothing.test(event.key) : writes.test(event.key) && event.target instanceof Element && event.target.closest(".office-stage")) pressed = Date.now();
  }, true);
  for (const kind of ["paste", "cut", "drop", "compositionend"]) window.addEventListener(kind, () => (pressed = Date.now()), true);
}
/** How long an editor may be over telling that a key changed something, with a large file on a slow computer. */
const tellsWithin = 2_000;
/** Whether something that changes a file was pressed since `then`. */
export const pressedSince = (then: number): boolean => pressed > then;
/** Whether it was only now, and the editor may have said nothing of it yet. */
export const pressedNow = (then: number): boolean => pressedSince(then) && Date.now() - pressed < tellsWithin;

/** Does it once the person is asked, or as the page goes, whichever comes first. */
export function onceAsked(does: () => void): void {
  const now = () => {
    window.clearTimeout(timer);
    window.removeEventListener("pagehide", now, true);
    does();
  };
  const timer = window.setTimeout(now);
  window.addEventListener("pagehide", now, true);
}
