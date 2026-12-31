// A link pressed in an editor shows its small box (linkBox.ts), as the file read does: where it leads, to go there, and
// to copy its address, to change it and to take it away. The press does what it did in the file besides: the caret goes
// where it was, the cell or the object is chosen, and the keys stay with the file. The box goes with the next press or
// key, Escape its alone, or with what is written in the file by none it heard — letters that waited for a slow engine —,
// and stays by a document's words as the pages move. A word of a document that may be spelled wrong
// has a box of its own the same way (spelled.ts), where it is no link.
import { useEffect, useRef } from "react";
import { copyText } from "@leafen/shared-web/copyText";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import type { Kind } from "../../engine";
import { t } from "../../i18n";
import { linkIcons, showLinkBox, type LinkBox, type LinkBoxLine } from "@leafen/shared-web/linkBox";
import { showPlaying } from "../../showPlaying";
import type { Control } from "../context/place";
import type { Do } from "../types";
import { framesPass, holds, type LinkAt, type LinkHere } from "./link";
import { onlyChooses, sheetLink } from "./sheet";
import { slideLink } from "./slide";
import { showSpelled, spelledAt } from "./spelled";
import { wordLink } from "./word";
import { dropTip, keepTipsAway } from "./wordTips";

const readsOf: Record<Kind, LinkAt> = { docx: wordLink, xlsx: sheetLink, pptx: slideLink };
/** How far a press may go and still be one, as the engines have it. */
const still = 4;
/** The keys that do nothing by themselves. */
const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);

/** The box's lines for a link. */
function linesOf({ address, edits, choose, remove }: LinkHere, act: (what: Do) => unknown): LinkBoxLine[] {
  const lines: (LinkBoxLine | false)[] = [
    address !== null && { name: "copy", label: t("context.linkCopy"), icon: linkIcons.copy, press: () => copyText(address), done: t("share.linkCopied") },
    edits && { name: "edit", label: t("context.linkEdit"), icon: linkIcons.edit, closes: true, press: () => act(async (doing) => (await choose?.(), doing.link(address ?? ""))) },
    remove !== undefined && { name: "remove", label: t("context.linkRemove"), icon: linkIcons.remove, closes: true, press: () => act(remove) },
  ];
  return lines.filter((line): line is LinkBoxLine => line !== false);
}

/** Turns the file by a wheel over the box: from right beside it, as an engine takes nothing from where it is covered. */
function turnedUnder(event: WheelEvent, canvas: HTMLCanvasElement): void {
  event.preventDefault();
  const { left, right, top, bottom } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const { deltaX, deltaY, deltaMode, clientX: x, clientY: y, ctrlKey, shiftKey, altKey, metaKey } = event;
  const beside = [[x, bottom + 8], [x, top - 8], [right + 8, y], [left - 8, y]].find(([one, other]) => document.elementFromPoint(one, other) === canvas);
  if (!beside) return;
  const [clientX, clientY] = beside;
  canvas.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, view: window, deltaX, deltaY, deltaMode, clientX, clientY, ctrlKey, shiftKey, altKey, metaKey }));
}

/**
 * What the editor open now does as the person presses. That is heard from the first, before the editor's package comes:
 * a press it keeps from its engine till it knows what is pressed (the Office Editor's dragged-words.js) went no further,
 * and no link in a document or on a slide had its box. Its end is heard after the package, as the engine has it.
 */
let pressed: ((event: PointerEvent) => void) | null = null;
if (typeof window !== "undefined") window.addEventListener("pointerdown", (event) => pressed?.(event), true);

export function usePressedLinks({ control, kind, act }: { control: Control | null; kind: Kind | null; act: (what: Do) => unknown }): void {
  const acts = useRef(act);
  acts.current = act;
  useEffect(() => {
    if (!control || !kind) return;
    let shown: { box: LinkBox; canvas: HTMLCanvasElement; at: DOMRect; stop?: () => void } | null = null;
    let began: PointerEvent | null = null;
    let turn = 0;
    const close = () => (turn++, shown?.box.close());
    const show = async (canvas: HTMLCanvasElement, { clientX: x, clientY: y }: PointerEvent) => {
      const mine = ++turn;
      // The engine takes the press as it next draws.
      await framesPass(1);
      const link = await readsOf[kind](control, { canvas, x, y }).catch(() => null);
      if (mine !== turn) return;
      const word = !link && kind === "docx" ? await spelledAt(control, { canvas, x, y }).catch(() => null) : null;
      const here = link ?? word;
      if (mine !== turn || !here) return;
      const closed = () => (shown?.stop?.(), (shown = null));
      const box = !link ? showSpelled(word!, (what) => acts.current(what), closed)
        : showLinkBox(document.body, link.at, { ...link, go: link.go && (() => void link.go!()), lines: linesOf(link, (what) => acts.current(what)) }, closed, link.from);
      // The keys stay with the file.
      box.box.addEventListener("mousedown", (event) => event.preventDefault());
      box.box.addEventListener("wheel", (event) => turnedUnder(event, canvas), { passive: false });
      shown = { box, canvas, at: here.at };
      shown.stop = here.follow?.((at) => box.stand(at));
      if (kind !== "pptx") dropTip(canvas);
    };
    const plain = (event: PointerEvent) => event.button === 0 && event.isPrimary && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
    const down = (event: PointerEvent) => {
      if (!event.isTrusted || shown?.box.box.contains(event.target as Node)) return;
      close();
      began = event.target instanceof HTMLCanvasElement && event.target.closest(".office-stage") && plain(event) && !showPlaying() ? event : null;
    };
    // Let go of, a press may be told the engine anew by its package, which had a part in it (press-on-words.js).
    const up = (event: PointerEvent) => {
      const from = began;
      began = null;
      if (!from || !plain(event) || Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > still) return;
      if (kind === "xlsx") onlyChooses(event);
      void show(from.target as HTMLCanvasElement, event);
    };
    const key = (event: KeyboardEvent) => {
      if (modifiers.has(event.key) || shown?.box.box.contains(event.target as Node)) return;
      const mine = shown !== null && fieldEscape(event);
      close();
      if (mine) (event.preventDefault(), event.stopImmediatePropagation());
    };
    const written = (event: Event) => event.target instanceof Element && event.target.closest(".office-stage") && close();
    // The tip a sheet shows of a cell that is pointed at doesn't come beside its box: as wide as that, as the cell's width isn't told.
    const over = (event: MouseEvent) => {
      if (kind !== "xlsx" || shown === null || event.target !== shown.canvas || event.buttons) return;
      const { left, top, height } = shown.at;
      if (holds(new DOMRect(left, top, shown.box.box.offsetWidth, height), { canvas: shown.canvas, x: event.clientX, y: event.clientY }, 4)) event.stopImmediatePropagation();
    };
    // What isn't followed goes as it may move.
    const moved = (event: Event) => shown && !shown.stop && !shown.box.box.contains(event.target instanceof Node ? event.target : null) && close();
    const tips = kind === "docx" ? keepTipsAway(control) : undefined;
    pressed = down;
    window.addEventListener("pointerup", up, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("input", written, true);
    window.addEventListener("wheel", moved, { capture: true, passive: true });
    window.addEventListener("resize", moved);
    window.addEventListener("mousemove", over, true);
    return () => {
      close();
      tips?.();
      if (pressed === down) pressed = null;
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("input", written, true);
      window.removeEventListener("wheel", moved, true);
      window.removeEventListener("resize", moved);
      window.removeEventListener("mousemove", over, true);
    };
  }, [control, kind]);
}
