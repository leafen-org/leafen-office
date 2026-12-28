// A box or a window that opens with the keys pressed for it, and has what is typed right after them, waits unseen for what
// the engine says of the file: whether it takes what is asked for at all, and what is to be read in it.
import { useEffect, useState } from "react";

/** The longest it does, in milliseconds: an engine long in answering has the window seen as it is, and not a page that takes no press. */
const most = 400;

/** Whether it is to be seen: once that is `known`, or late. */
export function useSeen(known: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (known) return;
    const timer = window.setTimeout(() => setLate(true), most);
    return () => window.clearTimeout(timer);
  }, [known]);
  return known || late;
}
