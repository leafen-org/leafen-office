// Where a copy, a cut or a paste by the keys is heard: where the keys are. A browser sends it there but for one, Firefox,
// which sends it so only to a box for words, and else to where the page's own selection stands. The keys are on the
// engine's canvas itself from a press till the engine has drawn, and has them in its box again: a moment, or a third of a
// second where it draws slowly. What came then went to what holds the canvas, and all that knows an engine's copy or
// paste by its canvas and its box, the page's own and its package's, took it for no one's. The engine had it alone, before
// the press it came after or in one drawing with it: it went in the cell chosen before, or nowhere, or was of the copy
// before the one still going on. So it is sent again to the canvas, and is heard as one that came there.
import { clipboardEvent } from "@leafen/shared-web/clipboardEvent";

const types = ["text/plain", "text/html"];

/** What an event brings, read now: the browser lets go of it when the event ends. */
export function broughtBy(from: DataTransfer | null): DataTransfer {
  const data = new DataTransfer();
  for (const type of types) if (from?.getData(type)) data.setData(type, from.getData(type));
  for (const file of from?.files ?? []) data.items.add(file);
  return data;
}

for (const kind of ["copy", "cut", "paste"] as const) {
  window.addEventListener(kind, (event) => {
    const { activeElement: at } = document, { clipboardData: brought, target } = event;
    if (!event.isTrusted || target === at || !(at instanceof HTMLCanvasElement) || !at.matches(".office-stage canvas")) return;
    event.stopImmediatePropagation();
    const again = clipboardEvent(kind, broughtBy(brought));
    if (at.dispatchEvent(again)) return;
    event.preventDefault();
    if (kind !== "paste") for (const type of types) if (again.clipboardData?.getData(type)) brought?.setData(type, again.clipboardData.getData(type));
  }, true);
}
