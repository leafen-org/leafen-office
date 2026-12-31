// A box that opens to be written in only once the engine has answered: whether the sheet takes what it gives. Till then the
// keys were the document's still, and what was typed took the place of what was chosen there. From the press that asks for
// the box on they are kept (shared-web typedOnTheWay.ts) and go into it. Those that are there with the press itself, unseen
// till what they show is known (menus/seen.ts), have the keys themselves.
import { useLayoutEffect, useState } from "react";
import { holdTyping, letTypingGo, typedInto, typingHeld } from "@leafen/shared-web/typedOnTheWay";
import { writtenIn } from "./held";

/**
 * Keeps what is typed while `opens` finds out whether its box opens, and says so; where it doesn't, the keys go back to where
 * they were. What was typed goes with them where the press does something else instead (`orElse`), after that.
 */
export async function typedToBox(label: string, opens: () => Promise<boolean>, orElse?: () => Promise<unknown>): Promise<void> {
  const from = document.activeElement;
  const drop = holdTyping(label);
  let opened = false;
  try {
    opened = await opens();
  } finally {
    if (!opened) {
      const back = () => from instanceof HTMLElement && from.focus({ preventScroll: true });
      if (!orElse) drop(), back();
      // An engine takes no key while it hasn't the focus: it has that first, and what was typed waits there till this is done.
      else await new Promise<void>((there) => typedInto(() => (back(), from && writtenIn(from), there()))).then(orElse);
    }
  }
}

/** Whether the box's field takes the keys as it is drawn (its autoFocus); while what is typed for it is on the way it doesn't, and `caret` puts them in it. */
export function useTypedTo(caret: () => void): boolean {
  const [atOnce, setAtOnce] = useState(() => !typingHeld());
  useLayoutEffect(() => {
    if (atOnce) return;
    typedInto(() => (caret(), setAtOnce(true)));
    return letTypingGo;
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return atOnce;
}
