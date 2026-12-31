// An editor whose screen is taken away under it: a part of it couldn't be drawn, and the error screen stands in its
// place (shared-web reportIssue.tsx ScreenFault). What was written a moment before is with its engine alone then, which is
// whole as it was: its stage stays on the page, out of sight, till that is saved as it is before the person leaves
// (saves.ts `finish`). What the drive hasn't by then is on this device, and goes from there as what a page that was left
// keeps does (offline.ts sendLeft): in a copy, where someone else changed the file meanwhile. The error screen says which.
import { useLayoutEffect, useSyncExternalStore } from "react";
import type { Edited } from "./useHolding";
import { savedOrHere } from "./aboutToLeave";
import { t, type MessageKey } from "./i18n";
import { isLeft, sendLeft } from "./offline";

type Written = "saving" | "saved" | "here" | "lost";
const words: Record<Written, MessageKey> = { saving: "fault.saving", saved: "fault.saved", here: "fault.here", lost: "fault.lost" };

let written: Written | null = null;
/** Till what was written is saved, or on this device: the page may be loaded again then. */
let kept: Promise<unknown> = Promise.resolve();
const heard = new Set<() => void>();
const tell = (now: Written) => {
  written = now;
  for (const hear of heard) hear();
};
const follow = (hear: () => void) => {
  heard.add(hear);
  return () => void heard.delete(hear);
};

/** What the error screen says became of what was written in the editor it stands in the place of: nothing where none was edited. */
export function WrittenSaid() {
  const now = useSyncExternalStore(follow, () => written);
  return now && <p data-written={now}>{t(words[now])}</p>;
}

/** The error screen's "Try again": the page loaded again, once that waits for nothing here. */
export const loadAgain = (): void => void kept.then(() => window.location.reload());

/**
 * Whether it is the page's whole screen that is taken away. An editor alone gives its place, with nothing unsaved, to
 * whoever signed in here meanwhile (App.tsx): it lets its file go at once, or it would stand in the way of theirs.
 */
let gone = false;
export const wholeScreenGone = (): boolean => gone;
/** Heard by the whole screen, whose end comes before those of what is in it. */
export const useWholeScreen = (): void =>
  useLayoutEffect(() => {
    gone = false;
    return () => void (gone = true);
  }, []);

let taken: () => void = () => undefined;
/** Once the screen is gone: what was asked on it is answered by no one. */
export const screenIsGone = new Promise<void>((done) => (taken = done));

/** How long between two tries to send what is on this device. */
const tryEvery = 10_000;
const nextTry = () => new Promise<void>((next) => {
  const go = () => (window.clearTimeout(timer), window.removeEventListener("online", go), next());
  const timer = window.setTimeout(go, tryEvery);
  window.addEventListener("online", go);
});

/** Has the stage stay on the page, out of sight and as large as it was: whether what is in it goes on. A frame moved starts anew, but where the browser moves it as it is. */
function standAside(stage: HTMLElement): boolean {
  const { width, height } = stage.getBoundingClientRect();
  stage.classList.add("screen-gone");
  Object.assign(stage.style, { width: `${width}px`, height: `${height}px` });
  stage.ariaHidden = "true";
  const page: HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void } = document.body;
  if (!page.moveBefore) page.append(stage);
  else page.moveBefore(stage, null);
  return Boolean(page.moveBefore) || !stage.querySelector("iframe");
}

/**
 * Has what is written in the editor saved, its screen about to be taken off the page: heard while it is there still.
 * Answers what the editor is stopped by, `stop` letting its file go, once nothing more of it is on its way.
 */
export function screenGoes(stage: HTMLElement, edited: Edited): (stop: () => unknown) => void {
  taken();
  tell("saving");
  const how = savedOrHere(standAside(stage) ? edited.finish : async () => false, edited.here);
  kept = how;
  return (stop) => void how.then(async (now) => {
    if (now !== "saved") tell(now);
    await edited.sent();
    await stop();
    stage.remove();
    const file = edited.file();
    for (await sendLeft(file, true); await isLeft(file, now !== "saved"); await sendLeft(file, true)) {
      if (now === "saved") tell("here");
      await nextTry();
    }
    if (now !== "lost") tell("saved");
  });
}
