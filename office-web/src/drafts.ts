// Words written for a comment and not sent yet: closing the page would lose them, so the browser asks
// first, as over changes the drive hasn't (saves.ts).
import { useEffect, useRef } from "react";
import { fieldEnter, imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import { losesTab } from "@leafen/shared-web/tabRest";
import type { Kind } from "./engine";
import { onMac } from "./menus/keys";
import { isUnsaved } from "./unsaved";

const held = new Set<object>();
const leaving = (event: BeforeUnloadEvent) => event.preventDefault();

losesTab(() => held.size > 0);

/** Whether `who` holds words not sent. */
export function holdDraft(who: object, holds: boolean) {
  if (holds) held.add(who);
  else held.delete(who);
  if (held.size) window.addEventListener("beforeunload", leaving);
  else window.removeEventListener("beforeunload", leaving);
}

/** Holds the page while a box of a screen has words not sent. */
export function useDraft(holds: boolean) {
  const who = useRef({});
  useEffect(() => {
    const one = who.current;
    holdDraft(one, holds);
    return () => holdDraft(one, false);
  }, [holds]);
}

/** How each box of the file's own — a comment, an answer to one, a cell's note — puts what is written in it in the file; false where it put nothing. */
const goIn = new Set<() => unknown>();

/** Has what is written in a box of the file's own put in the file as the file is let go of, where anything is (`holds`). */
export function useGoesIn(holds: boolean, put: () => unknown) {
  const now = useRef(put);
  now.current = put;
  useEffect(() => {
    if (!holds) return;
    const one = () => now.current();
    goIn.add(one);
    return () => void goIn.delete(one);
  }, [holds]);
}

/** How long at most the engine has to take what is put in, and the file to be known to have changed by it. */
const putMost = 3_000;
const until = async (done: () => boolean | Promise<boolean>) => {
  for (const end = Date.now() + putMost; !(await done()) && Date.now() < end;) await new Promise((next) => window.setTimeout(next, 50));
};

/** Puts what is being written in the file's own boxes in the file, which its editor is about to let go of: a copy kept of it has it then. */
export async function putDraftsIn(): Promise<void> {
  const put = await Promise.all([...goIn].map(async (one) => one())).catch(() => []);
  if (put.every((it) => it === false)) return;
  // The engine says nothing of a file changed by its own card: it is asked a moment after a hand was on the page (watchEdits.ts).
  window.dispatchEvent(new Event("input"));
  await until(isUnsaved);
}

type Seen = { balloon?: unknown; focused?: boolean; canvasRect?: number[] | null; grid?: number[] | null; window?: number[] } | null;
/** Where a presentation's slide, or a sheet's cells, end and the engine's pane beside them begins, across the window. */
function paneFrom(seen: Seen): number {
  const canvas = document.querySelector(".office-stage canvas:not([hidden])")?.getBoundingClientRect();
  const file = seen?.canvasRect ?? seen?.grid;
  if (!canvas || !file) return Infinity;
  // The spreadsheet tells of itself in points of its own size.
  return canvas.x + (file[0] + file[2]) * (seen?.canvasRect ? 1 : canvas.width / (seen?.window?.[0] || canvas.width));
}

/**
 * The same for words written in a box the engine draws and tells nothing of. In the word processor that is a comment
 * in its own list of them all: what is typed while one is chosen and the page hasn't the keys is that one's, until its
 * Save, its Cancel or the page is pressed, or a key that does as much. In the others it is a box of the pane beside the
 * file, a reply's to a comment say, which Enter sends, or a press in the pane; pressed on the file, the words stay there
 * unsent. Answers how to stop.
 */
export function watchCardDraft(control: { uiInspect: () => Promise<unknown>; onBar?: (event: MouseEvent) => boolean }, kind: Kind): () => void {
  const who = {}, cards = kind === "docx";
  let turn = 0, pane = Infinity;
  const typed = async () => {
    const mine = ++turn;
    const seen = (await control.uiInspect().catch(() => null)) as Seen;
    if (mine !== turn) return;
    if (cards) return holds((seen?.balloon ?? null) !== null && seen?.focused === false);
    pane = paneFrom(seen);
    const field = document.activeElement;
    if (field instanceof HTMLInputElement && field.matches(".office-stage > input") && field.getBoundingClientRect().x > pane) holds(true);
  };
  const done = () => (turn++, holds(false));
  // Scrolled by its bar, what is written in it is held still.
  const press = (event: PointerEvent) => (cards ? !control.onBar?.(event) : event.clientX > pane) && done();
  const key = (event: KeyboardEvent) => {
    // Written in a card of the page's own (EditorMargin.tsx), it is none of the engine's.
    if (event.target instanceof Element && event.target.closest(".editor-margin")) return;
    // ⌘Enter sends the letter being put together with the rest; an Enter or an Escape of the letter's ends the letter alone.
    if (event.key === "Enter" && (onMac ? event.metaKey : event.ctrlKey)) done();
    else if (imeComposing(event)) void typed();
    else if (event.key === "Escape" || (!cards && fieldEnter(event))) done();
    else if (event.key.length === 1) void typed();
  };
  const inCard = async () => {
    const seen = (await control.uiInspect()) as Seen;
    return !cards || ((seen?.balloon ?? null) !== null && seen?.focused === false);
  };
  // Sent by the keys that send it there (card-keys.js).
  const put = async () => {
    const field = document.querySelector<HTMLElement>(".office-stage > input") ?? document.querySelector<HTMLElement>(".office-stage canvas");
    if (!field || !(await inCard())) return false;
    const sent = { key: "Enter", code: "Enter", keyCode: 13, ctrlKey: !onMac, metaKey: onMac, bubbles: true, cancelable: true };
    for (const kind of ["keydown", "keyup"]) field.dispatchEvent(new KeyboardEvent(kind, sent));
    if (cards) await until(async () => !(await inCard()));
  };
  const holds = (now: boolean) => (holdDraft(who, now), void (now ? goIn.add(put) : goIn.delete(put)));
  window.addEventListener("keydown", key, true);
  window.addEventListener("compositionend", typed, true);
  window.addEventListener("pointerdown", press, true);
  return () => {
    done();
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("compositionend", typed, true);
    window.removeEventListener("pointerdown", press, true);
  };
}
