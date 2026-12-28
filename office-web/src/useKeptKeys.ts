// The keys kept while an editor opens its file (keptKeys.ts), by what shows.
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { HeldKeys, Tell } from "@leafen/shared-web/keptKeys";
import { keepKeys } from "./keptKeys";

/**
 * The keys the person presses while `holding`: theirs (`user`), over the file `fileId`; and of the shortcuts, `commands`, which its editor will answer.
 * With no file named they are kept in the page alone, which the browser asks about before it goes with any.
 */
export function useKeptKeys(stage: RefObject<HTMLElement | null>, holding: boolean, told: Tell, user: string, fileId: string,
  commands?: (event: KeyboardEvent) => boolean): RefObject<HeldKeys | null> {
  const keys = useRef<HeldKeys | null>(null);
  useLayoutEffect(() => {
    const all = stage.current?.closest<HTMLElement>(".office-stage");
    if (!holding || !all) return;
    const held = (keys.current = keepKeys(all, told, { user, fileId, commands }));
    const asks = (event: BeforeUnloadEvent) => held.waits() && event.preventDefault();
    if (!fileId) window.addEventListener("beforeunload", asks);
    return () => (window.removeEventListener("beforeunload", asks), held.release());
  }, [stage, holding, told, user, fileId, commands]);
  return keys;
}
