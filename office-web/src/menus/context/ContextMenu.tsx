// The right button's menu over an engine's document, drawn as the menu bar's (Lines.tsx): it opens where the
// button was pressed, and by ⌘⇧\, Shift+F10 or the Menu key where the person is — but over a slideshow, where there is none.
// It is there at once, with the lines of what is likely there (meanwhile.ts), and has those of the place once that is known.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { fromStart } from "@leafen/shared-web/readingSides";
import type { Kind } from "../../engine";
import { goneWithKeysBack, keysToDocument } from "../../keysBack";
import { showPlaying } from "../../showPlaying";
import { t } from "../../i18n";
import { onMac, pressed } from "../keys";
import { Lines } from "../Lines";
import type { Do, Here, Line, Page } from "../types";
import { linesAt } from "./lines";
import { lineNamed, linesMeanwhile, meantBy, stoodIn, type LastTold, type Stood } from "./meanwhile";
import { pictures } from "./pictures";
import { placeAt, placeNow, type Control, type Place, type Press } from "./place";

/** `waits`: with the lines of what is likely there, till it is known; `picked` of them already, by its name. */
type Open = { x: number; y: number; lines: Line[]; tab: boolean; waits?: true; picked?: string };
type Seen = { window: [number, number]; caret?: { x: number; y: number; h: number } | null };

/** Where the menu opens by its keys: under the caret, as the engine tells where it is. */
function underCaret({ window: whole, caret }: Seen): { x: number; y: number } {
  const canvas = document.querySelector<HTMLCanvasElement>(".office-stage canvas:not([hidden])")?.getBoundingClientRect(), scale = (canvas?.width ?? 0) / whole[0];
  return caret ? { x: (canvas?.left ?? 0) + caret.x * scale, y: (canvas?.top ?? 0) + (caret.y + caret.h) * scale } : { x: window.innerWidth / 2 - 160, y: window.innerHeight / 3 };
}

export function useContextMenu({ control, kind, here, page, onDo, again }: {
  control: (Control & { last?: LastTold }) | null; kind: Kind | null; here: Here; page: Page; onDo: (act: Do) => void; again: () => void;
}): ReactNode {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null), stood = useRef<Stood | null>(null), focused = useRef<string | undefined>(undefined);
  // The one open as it is now, for what is told of between two drawings.
  const now = useRef<Open | null>(null), turn = useRef(0);
  const shows = (next: Open | null) => ((now.current = next), setOpen(next));
  const close = () => ((turn.current += 1), shows(null));
  const last = useRef({ again, here, page, onDo });
  last.current = { again, here, page, onDo };
  const does = (act: Do) => (close(), last.current.onDo(act));
  const menu = () => box.current?.querySelector<HTMLElement>(".menu-lines");
  useEffect(() => {
    if (!control || !kind) return;
    // A right press handed on to the engine, where the menu is its own.
    let handing = false;
    const isCanvas = (target: EventTarget | null): target is HTMLCanvasElement => target instanceof HTMLCanvasElement && Boolean(target.closest(".office-stage"));
    const right = (event: PointerEvent) => event.button === 2 || (onMac && event.button === 0 && event.ctrlKey);
    const hand = ({ canvas, x, y, pointer }: Press) => {
      handing = true;
      for (const [type, buttons] of [["pointerdown", 2], ["pointerup", 0]] as const) {
        canvas.dispatchEvent(new PointerEvent(type, { pointerId: pointer, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, button: 2, buttons, bubbles: true, cancelable: true }));
      }
      handing = false;
    };
    /** Opens with what is likely there (`meanwhile`), and has the lines of the place once it is known; "engine" where the menu isn't this one. */
    const opens = async (meanwhile: Open | null, asks: () => Promise<Place | "engine" | null>, at: () => { x: number; y: number }): Promise<"engine" | void> => {
      const mine = (turn.current += 1);
      stood.current = null;
      shows(meanwhile);
      const place = await asks().catch(() => null);
      last.current.again();
      if (mine !== turn.current) return;
      const was = now.current, picked = was?.picked;
      if (!place || place === "engine") {
        shows(null);
        // Pressed already, it isn't let go of without a word.
        if (picked) last.current.onDo((doing) => doing.tell?.(t("menu.notHere")));
        return place ?? undefined;
      }
      const lines = linesAt(place), line = lineNamed(lines, picked, last.current.here, last.current.page);
      if (line) return void does(line.do!);
      if (was) {
        stood.current = stoodIn(menu(), was.lines);
        const on = document.activeElement?.closest(".menu-lines > *");
        const lit = on && menu() ? [...menu()!.children].indexOf(on) : -1, one = was.lines[lit];
        focused.current = one && one !== "line" ? one.label : undefined;
      }
      shows({ ...(was ?? at()), lines, tab: place.in === "tab", waits: undefined, picked: undefined });
    };
    const show = async (press: Press) => {
      if (showPlaying()) return;
      const { x, y } = press, meanwhile = linesMeanwhile(kind, press, control.last);
      if ((await opens(meanwhile && { x, y, ...meanwhile, waits: true }, () => placeAt[kind](control, press), () => ({ x, y }))) === "engine") hand(press);
    };
    const down = (event: PointerEvent) => {
      if (handing || !isCanvas(event.target) || !right(event)) return;
      close();
      // The spreadsheet takes the press itself (place.ts); from the others it is kept.
      if (kind === "xlsx" && event.button === 2) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const up = (event: PointerEvent) => {
      if (handing || !isCanvas(event.target) || !right(event)) return;
      const press: Press = { canvas: event.target, x: event.clientX, y: event.clientY, pointer: event.pointerId };
      if (kind !== "xlsx" || event.button !== 2) event.stopImmediatePropagation();
      // A press with Control on a Mac is the right button's.
      if (kind === "xlsx" && event.button !== 2) hand(press);
      void show(press);
    };
    // The engine is pressed for the person meanwhile, and takes the keys by it: they are the menu's.
    let on: Element | null = null;
    const takes = (event: FocusEvent) => {
      const { target } = event;
      if (!now.current?.waits || !(target instanceof Element)) return;
      if (box.current?.contains(target)) on = target;
      else if (target.closest(".office-stage")) {
        // Nobody hears that the engine had them: they would not be given back to the document as the menu goes (keysBack.ts).
        event.stopImmediatePropagation();
        (on?.isConnected && on instanceof HTMLElement ? on : menu())?.focus({ preventScroll: true });
      }
    };
    const key = (event: KeyboardEvent) => {
      const own = pressed("Mod+Shift+\\", event) || (event.key === "F10" && event.shiftKey) || event.key === "ContextMenu";
      if (!own || !(event.target instanceof Element) || !event.target.closest(".office-stage")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (showPlaying()) return;
      const meanwhile = linesMeanwhile(kind, null, control.last);
      let seen = control.last?.window as Seen;
      void opens(meanwhile && { ...underCaret(seen), ...meanwhile, waits: true }, async () => {
        const place = await placeNow(kind, control);
        seen = (await control.uiInspect()) as Seen;
        return place;
      }, () => underCaret(seen));
    };
    const names = [["pointerdown", down], ["pointerup", up], ["keydown", key], ["focusin", takes]] as const;
    for (const [name, act] of names) window.addEventListener(name, act as EventListener, true);
    return () => {
      turn.current += 1;
      for (const [name, act] of names) window.removeEventListener(name, act as EventListener, true);
    };
  }, [control, kind]);
  useEffect(() => {
    if (!open) return;
    // The page's own press for the person is none of theirs.
    const away = (event: PointerEvent) => event.isTrusted && !box.current?.contains(event.target as Node) && close();
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open]);
  // Known now, the menu has the keys again, on the line they were on.
  useLayoutEffect(() => {
    if (!open || open.waits || !stood.current) return;
    const at = open.lines.findIndex((line) => line !== "line" && line.label === focused.current), line = menu()?.children[at];
    if (focused.current && line instanceof HTMLButtonElement && !line.disabled) line.focus({ preventScroll: true });
    else if (!menu()?.contains(document.activeElement)) menu()?.focus({ preventScroll: true });
  }, [open]);
  if (!open) return null;
  const picks = (act: Do) => {
    const line = open.lines.find((one) => one !== "line" && one.do === act);
    if (open.waits && line && line !== "line") shows({ ...open, picked: line.label });
    else does(act);
  };
  // Other lines may have come under the pointer as it was pressed: what is done is what stood there.
  const presses = (event: MouseEvent<HTMLDivElement>) => {
    const button = (event.target as Element).closest(".menu-lines > *"), top = button?.parentElement === menu() && button ? open.lines[[...menu()!.children].indexOf(button)] : null;
    if (open.waits || !top) return;
    const meant = meantBy(stood.current, event, top === "line" ? "" : top.label);
    if (meant === null) return;
    event.stopPropagation();
    const line = lineNamed(open.lines, meant, here, page);
    if (line) does(line.do!);
  };
  return (
    <div ref={box} className="context-menu" data-kind={kind} aria-busy={open.waits} onContextMenu={(event) => event.preventDefault()} onClickCapture={presses}>
      <Lines key={`${open.x},${open.y}`} lines={open.picked ? open.lines.map((line) => (line !== "line" && line.label === open.picked ? { ...line, lit: () => true } : line)) : open.lines}
        here={here} page={page} at={{ start: fromStart(open.x), top: open.y }} label={t("context.menu")} pictures={open.tab ? undefined : pictures} quiet
        onClose={() => goneWithKeysBack(close, keysToDocument)} onDo={picks} />
    </div>
  );
}
