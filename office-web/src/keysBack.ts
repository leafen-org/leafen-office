// Where the keys are while something is over the page, and after it goes. A window has them while it is
// up — whatever asks for them behind it, an engine starting under the editors' introduction, say — and
// Tab goes round in it. Once what had them goes — a window, a menu, the version history, one of the
// drive's windows, the name written at the head, the cover over an editor while its file opens — the
// next key is an editor's document's again, wherever the press that opened it was, but where a pane
// beside it still asks something; on a home it is the button's that opened it. One place for every one the office has or gets: each only takes the keys as
// it comes (autoFocus), and one that gives them back itself does it through here (keysBackTo).
// A button of the page's over or beside the document — the star at the head, the account's, the comments' — is pressed and done with:
// it doesn't keep the keys, or the next space pressed it again and the words after it were lost. One come to by the keys keeps them.

import { flushSync } from "react-dom";
import { letTypingGo, typedAheadIn } from "@leafen/shared-web/typedOnTheWay";

/** The windows: nothing behind one is used. A still copy playing its way out (motion.ts) is none, nor a drive's frame while the page is dimmed for its dialog to come (DriveDialog.tsx). */
const windows = ".scrim:not(.leaving), .versions-page, .drive-wait, .drive-frame:not([hidden]):not([data-waiting])";
/** What else comes over the page and goes. */
const small = ".menu, .menu-lines, .emoji-window, .split-box, .account-card, .status-card, .outside-said";
/** The cover over an editor while its file opens, under which the document may be hidden yet, as the spreadsheet's is when it was drawn first. */
const cover = ".office-opening";
const takesKeys = "input:not(:disabled), button:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]";

// The key pressed last. What had the keys last; the last of it that wasn't over the page; and what in a window had them.
let key: KeyboardEvent | null = null;
let now: HTMLElement | null = null;
let last: HTMLElement | null = null;
const inWindow = new WeakMap<HTMLElement, HTMLElement>();

const windowNow = () => [...document.querySelectorAll<HTMLElement>(windows)].at(-1);
/** Whether a window is over the page: it has the keys. */
export const windowOver = () => Boolean(windowNow());
const there = (one: HTMLElement | null | undefined) => (one?.isConnected && one.checkVisibility() ? one : null);
/** The page's own around an editor's document: not a pane that is worked in beside it, whose keys are its own. */
const around = ".office-head, .menu-bar, .tool-bar, .mode-pill, .slides-foot, .sum-chip, .live-count, .slide-rail, .theme-band, .doc-outline, .doc-outline-open";
// The button there a pointer pressed last, and whether the keys go back from it: a finger's press brings up no keyboard that wasn't up.
let pressedOn: { button: HTMLElement; back: boolean } | null = null;
/** Whether it is done with: what it opens, while that is up, is still its own. */
const doneWith = (on: Element | null) => Boolean(pressedOn?.back && on === pressedOn.button && on.ariaExpanded !== "true");

/** Gives the keys back to what had them before something over the page took them: an editor's document, or a button come to by the keys. */
export function keysBackTo(to: HTMLElement | null | undefined): void {
  to?.focus({ preventScroll: true });
  // The Hangul studio's frame given the keys leaves them on its page: its bridge puts them on what it types through —
  // unless what was pressed took them meanwhile, as Rename does for the name at the head: told then, it took them back.
  if (to instanceof HTMLIFrameElement && to.matches(".studio")) window.setTimeout(() => document.activeElement === to && to.contentWindow?.postMessage({ leafenStudio: "focus" }, "*"));
}

/**
 * Has what is over the page go (`goes` sets what draws it), and gives the keys back with it (`back`). Given a moment after it
 * had gone, they were the page's till then, and what was typed right after it was lost. The key that closed it was its own:
 * the browser would do the rest of it, an Enter's new line, where the keys are by then.
 */
export function goneWithKeysBack(goes: () => void, back: () => void): void {
  flushSync(goes);
  key?.preventDefault();
  back();
}

/** What stands over an editor's document in its stage and isn't it: a document's outline beside the page (OutlinePane.tsx), and its comments' cards (EditorMargin.tsx). */
export const besideDocument = ".doc-outline, .doc-outline-open, .editor-margin";

/** An editor's document: what its engine takes keys by — its own hidden box, else its canvas — or the Hangul studio's frame. */
function documentIn(stage: HTMLElement): HTMLElement | null {
  // What is typed before it can take the keys is kept in a field beside it, which has them till then (keptKeys.ts).
  const kept = stage.querySelector<HTMLElement>(":scope > .typed-ahead");
  if (kept) return kept;
  if (last?.isConnected && stage.contains(last) && !last.closest(besideDocument) && !(last instanceof HTMLCanvasElement)) return last;
  const drawn = stage.querySelector<HTMLElement>(".studio-stage:not([hidden]) iframe, canvas:not([hidden])");
  // The spreadsheet has its box for letters whatever is chosen in it: on its canvas an input method makes none, and the first typed at once was parted.
  return (drawn?.id === "gridcraft_canvas" && drawn.parentElement?.querySelector<HTMLElement>(":scope > input:not([type=file])")) || drawn;
}

/**
 * Puts an editor aside while what it has is read another way over it — a presentation in Commenting or Viewing
 * (editorModes.tsx), a document in Viewing, its suggestions previewed (changesPreview.ts) — or takes it back: neither its canvas nor the
 * box beside it the engine types through (which has the keys while a slide's or a cell's words are edited) takes a press
 * or a key meanwhile, so the keys given back as a menu or a window goes go to neither, and the engine can't take them itself.
 */
export function editorAside(canvas: HTMLCanvasElement | null, aside: boolean): void {
  if (!canvas) return;
  canvas.inert = aside;
  for (const box of canvas.parentElement?.querySelectorAll<HTMLElement>(":scope > input") ?? []) box.inert = aside;
}

/** Gives an editor's document the keys, unless a window is over it. */
export function keysToDocument(): void {
  const stage = document.querySelector<HTMLElement>(".office-stage");
  if (stage && !windowNow()) keysBackTo(documentIn(stage));
}

function giveWindow(window: HTMLElement, tab: "on" | "back" | null): void {
  if (window instanceof HTMLIFrameElement) return keysBackTo(window);
  const all = [...window.querySelectorAll<HTMLElement>(takesKeys)];
  keysBackTo(tab ? all.at(tab === "on" ? 0 : -1) : there(inWindow.get(window)) ?? all[0]);
}

/** One of the drive's panes beside the document that has a window of its own open — a request for approval being written —, which a window over the page goes back to. */
const paneAsking = () => [...document.querySelectorAll<HTMLIFrameElement>("iframe.drive-pane")].find((pane) => pane.contentDocument?.querySelector("[aria-modal=true]"));

/** Puts the keys where they go once something came over the page or went (`went`), or what had them did. */
function settle(went: boolean): void {
  const on = document.activeElement;
  const free = !on || on === document.body || doneWith(on);
  const window = windowNow();
  if (window) {
    if (typedAheadIn(on)) return;
    if (free || !(on === window || window.contains(on) || on.closest(small))) giveWindow(window, null);
    return;
  }
  if (!free || !(went || (now && !there(now)))) return;
  now = null;
  // A file only read has nothing that takes them, and the page itself has them again.
  if (doneWith(on)) (on as HTMLElement).blur();
  const asking = paneAsking();
  if (asking) keysBackTo(asking);
  else if (document.querySelector(".office-stage")) keysToDocument();
  else keysBackTo(there(last));
}

/** Has the keys go on in the page after a box couldn't be drawn (shared-web boxFault.tsx): what was typed for it has no place, and none waits for it. */
export function keysAfterFault(): void {
  letTypingGo();
  settle(true);
}

/** Watches the page for what comes over it and goes. */
export function watchKeys(root: HTMLElement = document.body): () => void {
  // Which way Tab was pressed, if it was what moved the keys.
  let tab: "on" | "back" | null = null;
  const pressed = (event: KeyboardEvent) => void ((key = event), (tab = event.key !== "Tab" ? null : event.shiftKey ? "back" : "on"));
  const held = (event: PointerEvent) => {
    tab = null;
    const stage = document.querySelector(".office-stage");
    const button = stage && event.target instanceof Element ? event.target.closest<HTMLElement>("button") : null;
    pressedOn = button?.closest(around) ? { button, back: event.pointerType === "mouse" || stage!.contains(document.activeElement) } : null;
  };
  // Once what it does is done; not a key's press of it, which has no count.
  const released = (event: MouseEvent) => {
    const { button, back } = pressedOn ?? {};
    if (event.detail === 0 || !button || !back || !(event.target instanceof Node) || !button.contains(event.target)) return;
    window.setTimeout(() => button.ariaExpanded !== "true" && settle(true));
  };
  const taken = (event: FocusEvent) => {
    const at = event.target;
    // What is typed for a box on its way is taken by no place of the page (typedToBox.ts).
    if (!(at instanceof HTMLElement) || typedAheadIn(at)) return;
    now = at;
    const its = at.closest<HTMLElement>(windows);
    if (its) return void inWindow.set(its, at);
    if (at.closest(small)) return;
    const window = windowNow();
    if (tab && at === pressedOn?.button) pressedOn = null;
    if (window) giveWindow(window, tab);
    else if (at !== pressedOn?.button) last = at;
  };
  // A frame of the drive's says nothing here of having the keys, so one that goes is known by its going.
  const goes = (node: Node) => node instanceof HTMLElement && node.matches(`.scrim, .versions-page, .drive-wait, .drive-frame, .drive-pane, ${small}, ${cover}`) && !node.classList.contains("leaving");
  let timer = 0;
  let went = false;
  // At once where nothing has them; and after what opened or closed it has done its own with them.
  const watcher = new MutationObserver((records) => {
    // A window has the keys the moment it is there: what is typed right after those that opened it is no document's.
    if (windowNow() && document.activeElement?.closest(".office-stage")) settle(false);
    went ||= records.some((record) => (record.type === "attributes" ? goes(record.target) : [...record.removedNodes].some(goes)));
    if (went && document.activeElement === document.body) settle(true);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (settle(went), (went = false)));
  });
  // An engine hears of the keys having gone from it as it next draws, and till then takes a paste made anywhere on the page:
  // one made in a field of the page's is that field's.
  const fields = (event: Event) => event.target instanceof Element && event.target !== root && !event.target.closest(".office-stage") && event.stopPropagation();
  const clipboard = ["copy", "cut", "paste"];
  for (const kind of clipboard) root.addEventListener(kind, fields);
  document.addEventListener("keydown", pressed, true);
  document.addEventListener("pointerdown", held, true);
  document.addEventListener("click", released, true);
  document.addEventListener("focusin", taken);
  // One of the drive's windows is kept, out of sight, until its notice goes.
  watcher.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  return () => {
    for (const kind of clipboard) root.removeEventListener(kind, fields);
    document.removeEventListener("keydown", pressed, true);
    document.removeEventListener("pointerdown", held, true);
    document.removeEventListener("click", released, true);
    document.removeEventListener("focusin", taken);
    window.clearTimeout(timer);
    watcher.disconnect();
  };
}
