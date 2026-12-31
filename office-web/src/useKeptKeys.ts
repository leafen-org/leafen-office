// The keys kept while an editor opens its file (keptKeys.ts), by what shows.
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Tell } from "@leafen/shared-web/keptKeys";
import { keepKeys, type Held } from "./keptKeys";
import { takeTyped } from "./typedAhead";

/**
 * The keys the person presses while `holding`: theirs (`user`), over the file `fileId`; and of the shortcuts, `commands`, which its editor will answer.
 * Over one a password keeps `shut` they are kept in the page alone, what of them is on this device by then too, where
 * anyone could read it; the browser asks before the page goes with any.
 */
export function useKeptKeys(stage: RefObject<HTMLElement | null>, holding: boolean, told: Tell, user: string, fileId: string,
  commands?: (event: KeyboardEvent) => boolean, shut = false): RefObject<Held | null> {
  const keys = useRef<Held | null>(null);
  useLayoutEffect(() => {
    const all = stage.current?.closest<HTMLElement>(".office-stage");
    if (!holding || !all) return;
    const held = (keys.current = keepKeys(all, told, { user, fileId: shut ? "" : fileId, commands }));
    const asks = (event: BeforeUnloadEvent) => held.waits() && event.preventDefault();
    if (shut) {
      window.addEventListener("beforeunload", asks);
      if (user) void takeTyped(user, fileId, all).then((typed) => typed.length && held.before(typed), () => undefined);
    }
    return () => (window.removeEventListener("beforeunload", asks), held.release());
  }, [stage, holding, told, user, fileId, commands, shut]);
  return keys;
}
