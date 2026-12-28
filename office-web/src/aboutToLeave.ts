// The moments before a page with something unsaved is left. What was typed last is on this device a moment after it is
// typed (saves.ts), and a page left within that moment took it along: the browser runs nothing of the page's while it
// asks whether to leave, nor after. So what comes before leaving is heard — the pointer going out to the browser's own
// tabs and buttons, the keys going to its address, the key a shortcut of its begins with — and it is kept then; and
// where the page itself is what goes, a link of its own pressed or its reload by the keys, it goes once that is kept.
import { holdDraft } from "./drafts";
import type { ToldByStudio } from "./hangul";
import { t } from "./i18n";
import { onMac, pressed } from "./menus/keys";

/** How long the drive is waited for as the Leafen app closes the page, or its screen is gone: what it hasn't by then is on this device. */
const closingMost = 12_000;
/** The keys a page is loaded again by, which a frame that has the keys tells the page of (HangulEditor.tsx). */
export const reloadKeys = ["Mod+R", "Mod+Shift+R"];

/** A link that takes this page elsewhere as it is pressed: not to another tab, a file, or a place in the page. */
function goesFrom(event: MouseEvent): HTMLAnchorElement | null {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self") || !/^https?:$/u.test(link.protocol)) return null;
  const { origin, pathname, search } = window.location;
  return link.origin === origin && link.pathname === pathname && link.search === search && link.hash ? null : link;
}

/**
 * `soon` is told each time the page may be left next, by the pointer or the keys gone out of it or by a key; `kept` has
 * what is changed kept, asked as the page is about to go by itself: null where all is, else a promise it waits for.
 * Answers how to stop.
 */
export function watchLeave(soon: (how: "out" | "key") => void, kept: () => Promise<unknown> | null): () => void {
  const stop = new AbortController(), at = { capture: true, signal: stop.signal };
  // Let through the second time: the link pressed again once all is kept.
  let through = false;
  window.addEventListener("click", (event) => {
    const link = through ? null : goesFrom(event);
    const keeping = link && kept();
    if (!link || !keeping) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void keeping.catch(() => undefined).then(() => {
      through = true;
      link.click();
      through = false;
    });
  }, at);
  window.addEventListener("keydown", (event) => {
    if (event.key === (onMac ? "Meta" : "Control")) return soon("key");
    if (!(reloadKeys.some((keys) => pressed(keys, event)) || (event.key === "F5" && !event.shiftKey && !event.altKey && !event.metaKey))) return;
    const keeping = kept();
    if (!keeping) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void keeping.catch(() => undefined).then(() => window.location.reload());
  }, at);
  window.addEventListener("blur", (event) => event.target === window && soon("out"), at);
  document.documentElement.addEventListener("pointerleave", () => soon("out"), { signal: stop.signal });
  return () => stop.abort();
}

const memo = {};
/** What a Hangul file's frame, which has the keys, tells of its page being left next: `leaves` hears how; words of a memo not put in yet are asked about. */
export function toldByFrame({ leafenStudio, how, keys, holds }: ToldByStudio, leaves: (how: "out" | "key" | "reload") => void): void {
  if (leafenStudio === "draft") holdDraft(memo, Boolean(holds));
  else if (leafenStudio === "leaves") leaves(how === "key" ? "key" : "out");
  else if (leafenStudio === "key" && reloadKeys.includes(keys ?? "")) leaves("reload");
}

/**
 * Has what is unsaved saved (`save`), waited for a while at most, and what the drive doesn't take in time put on this
 * device (`here`): where it is then, "lost" where neither has it.
 */
export async function savedOrHere(save: () => Promise<boolean>, here: () => Promise<boolean>): Promise<"saved" | "here" | "lost"> {
  const late = new Promise((resolve) => window.setTimeout(resolve, closingMost));
  if (await Promise.race([save().catch(() => false), late])) return "saved";
  return (await here().catch(() => false)) ? "here" : "lost";
}

/**
 * The Leafen app closing the page — it ends, or loads the page again — waits while the page asks it to (a cancelable
 * event, as the pages answer it): what the drive hasn't is saved first (`save`, unless all is `saved`), then the page
 * `goes` where the app would have taken it. Left at once, the last changes went with the page. What the drive doesn't
 * take in time is put on this device (`here`), and goes from there the next time (leftSaves.ts, enteredCells.ts); only
 * what this device doesn't take either is asked about. Answers how to stop.
 */
export function appClosesAfter({ saved, save, here, goes }: { saved: () => boolean; save: () => Promise<boolean>; here: () => Promise<boolean>; goes: () => void }): () => void {
  const closes = (event: Event) => {
    if (!event.cancelable || event.defaultPrevented || saved()) return;
    event.preventDefault();
    const how = event instanceof CustomEvent ? (event.detail as unknown) : null, reload = how === "reload";
    // A tab of the app's window was asked about before it closed, or the app ended, and out of sight it can't be now
    // (tabRest's losesTab, saves.ts).
    const asked = how === "tab-closes" || how === "tab-stays";
    void savedOrHere(save, here).then((how) => {
      if (how === "lost" && !asked && !window.confirm(t("save.leaveWithout"))) return;
      goes();
      if (reload) window.location.reload();
      else window.location.replace("about:blank");
    });
  };
  window.addEventListener("leafen:app-closes-page", closes);
  return () => window.removeEventListener("leafen:app-closes-page", closes);
}
