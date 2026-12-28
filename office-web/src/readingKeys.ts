// The keys that scroll, pressed before anything on a page was: the file's that is read there. A file read scrolls in a
// box of its own under the page's head, not the page itself, so what the page had of them went nowhere until the file
// was pressed. Given as they come, not as the file is drawn: Tab still begins at the page's top, and a page of another
// site's with the file in a frame keeps its keys, as none come to a frame not pressed or gone into.
import { windowOver } from "./keysBack";

const scrolls = new Set(["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "]);

/** What the file read in the page scrolls in: a workbook's grid, or the box its pages are drawn in; none while it is drawn out of sight. */
function readIn(): HTMLElement | undefined {
  const drawn = [...document.querySelectorAll<HTMLElement>("main.light, main.hwp-pages")].find((one) => one.checkVisibility({ visibilityProperty: true }));
  return drawn?.querySelector<HTMLElement>(".grid") ?? drawn;
}

/** Has what the page's file is read in take the keys that scroll while nothing else on the page has the keys. */
export function giveReadingKeys(): void {
  document.addEventListener("keydown", (event) => {
    if (!scrolls.has(event.key) || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
    if ((document.activeElement ?? document.body) !== document.body || windowOver()) return;
    const box = readIn();
    if (!box) return;
    // A box that only scrolls takes no keys everywhere. The keys are in the whole of what is read: no ring says so.
    if (box.tabIndex < 0) box.tabIndex = 0;
    box.dataset.keysGiven = "";
    box.addEventListener("blur", () => delete box.dataset.keysGiven, { once: true });
    box.focus({ preventScroll: true });
  }, true);
}
