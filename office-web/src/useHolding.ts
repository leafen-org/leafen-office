// What an editor's page holds of its open file for what stands around it — its version history, the person signing out,
// the file gone elsewhere, its own screen taken away —, one for the editors of every kind.
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { Leaving } from "./AccountMenu";
import { screenGoes, wholeScreenGone } from "./screenGone";
import type { Content } from "./wopi";

/** An open file as it is edited here: how it is saved and let go of, what of it is on this device, and what is on its way. */
export type Edited = Leaving & {
  /** Has what the drive hasn't put on this device: whether all of it is. */
  here: () => Promise<boolean>;
  /** Till the drive has answered what is on its way to it. */
  sent: () => Promise<void>;
  /** The file edited: the one opened, or what it became. */
  file: () => string;
};

/** `stage` is what the editor's engine draws in. */
export function useHolding(stage: RefObject<HTMLElement | null>) {
  // What the drive has of the file that the editor holds too: the next save, or a version read, is sent as its difference from it.
  const latest = useRef<Content | null>(null);
  // What is saved and let go of before the person signs out (AccountMenu.tsx); null where nothing is edited.
  const leaving = useRef<Edited | null>(null);
  const held = useCallback(() => (latest.current?.changed ? null : latest.current), []);
  const toLeave = useCallback(() => leaving.current, []);
  const settle = useCallback(() => leaving.current?.finish() ?? Promise.resolve(true), []);
  const letGo = useCallback(() => leaving.current?.letGo() ?? Promise.resolve(), []);
  // A screen taken off the page tells its layout's effects while it still stands there: the file's end waits from then on.
  const waits = useRef<((stop: () => unknown) => void) | null>(null);
  useLayoutEffect(() => () => {
    if (wholeScreenGone() && stage.current && leaving.current) waits.current = screenGoes(stage.current, leaving.current);
  }, [stage]);
  /** Ends the file's editing by `stop`: at once, but after what is written is saved where it is the screen that goes. */
  const end = useCallback((stop: () => unknown) => void (waits.current ? waits.current(stop) : stop()), []);
  return { latest, leaving, held, toLeave, settle, letGo, end };
}
