// A double press on something of the engine's that the page opens something of its own by: a chart (chartPressed), a
// sheet's tab (tabName). The engine opens its own by it, and says nothing of that: so the second press is kept from it
// till what the first has done is known, which it tells a few drawings later, and given to it as it came where it is on
// nothing of the page's.
import type { EngineControl, Pastes } from "../engine";
import { whenShown } from "../engineShows";
import { onMac } from "./keys";

/** Whether a formula is being written in a cell: it takes what is pressed. */
export const inFormula = ({ editor }: { editor?: { text?: string } | null }) => /^[=+-]/u.test(editor?.text ?? "");

type Presses = Pastes & { press?: (target: EventTarget, events: Event[]) => void };

export type Twice<Seen, Found> = {
  /** Hears what the engine tells that it shows. */
  tells: (seen: Seen) => void;
  /** The first of presses in a row is made. */
  begins: (event: PointerEvent, canvas: HTMLCanvasElement) => void;
  /** Whether what it did is known sooner than by how often the engine has drawn since. */
  known?: () => boolean;
  /** Whether the second is the page's, or may be while that isn't `known`. */
  mine: (known: boolean) => boolean;
  /** What is pressed, once that is known; null where it is the engine's after all. */
  find: (canvas: HTMLCanvasElement, event: PointerEvent) => Promise<Found | null>;
  /** The second is kept, and what is pressed being found: `null` once it is the engine's. */
  finding?: (found: Promise<Found | null>) => void;
  opens: (found: Found) => void;
};

/** Presses as near and as soon after one another as this are counted together. */
const near = 8, soon = 500;
/** In how many of its drawings after a press was let go of the engine has told of what it did: in the first, or the one after. Where it draws no more, that is for so long. */
const drawings = 3, never = 2000;
/** Till how long after the first of two presses the engine surely counts the second with it, given to it then — it does for 300 ms —, and from when on surely not. */
const counts = 240, forgets = 520;
const drawing = () => new Promise((done) => requestAnimationFrame(done));

/** Watches the engine's canvas for it; answers what stops that. A finger's presses it hears of as touches (the package's finger-once.js), which aren't kept from it here: two of them are the engine's. */
export function watchTwice<Seen, Found>(control: EngineControl, twice: Twice<Seen, Found>): () => void {
  const pastes = control.pastes as Presses | undefined;
  /** Whether the engine has yet to tell of the first press: how many drawings it has for it still, of those after it was let go of. */
  let left = 0, up = true;
  /** The last press, by which button, which it is in a row, when the first of them was, and whether the page kept it: one more there is of the same. */
  let last = { x: 0, y: 0, button: 0, at: -Infinity, count: 0, first: 0, kept: false };
  /** How many presses are given back that the engine is still to have. */
  let handed = 0;
  // The rest of a press kept from the engine: none of it is the engine's.
  let dropping = false;
  const stops = whenShown(control, (seen: unknown) => {
    twice.tells(seen as Seen);
    if (up && left) left -= 1;
  });
  const known = () => !left || Boolean(twice.known?.());
  const found = async (canvas: HTMLCanvasElement, event: PointerEvent) => {
    // It draws as the mouse moves.
    const { clientX, clientY } = event, moves = { clientX, clientY, bubbles: true, cancelable: true, view: window };
    for (const end = performance.now() + never; !known() && performance.now() < end; await drawing()) pastes!.tell(canvas, new MouseEvent("mousemove", moves));
    return twice.mine(true) ? twice.find(canvas, event) : null;
  };
  /** Gives the engine the second of two presses, as one of two: both again where it no longer counts it with the first. */
  const givesBack = async (canvas: HTMLCanvasElement, event: PointerEvent, first: number) => {
    const late = performance.now() - first > counts;
    if (late) await new Promise((done) => setTimeout(done, first + forgets - performance.now()));
    handed += late ? 2 : 1;
    pastes!.press!(canvas, late ? [event, new PointerEvent("pointerup", event), event] : [event]);
  };
  const down = (event: PointerEvent) => {
    dropping = false;
    // With Control held, a press on a Mac is the right button's.
    const canvas = event.target, { clientX: x, clientY: y } = event, button = event.button || (onMac && event.ctrlKey ? 2 : 0);
    if (!(canvas instanceof HTMLCanvasElement) || !canvas.closest(".office-stage")) return;
    if (!event.isTrusted && handed) return void (handed -= 1);
    // One that waited behind a press kept here, and is given now, came right after it. The other button's is none of the row: it brings a menu.
    const at = performance.now(), again = button === last.button && (at - last.at < soon || (last.kept && !event.isTrusted)) && Math.hypot(x - last.x, y - last.y) < near;
    const { count, first, kept } = again ? last : { count: 0, first: at, kept: false };
    if (!again) [left, up] = [drawings, false], twice.begins(event, canvas);
    const press = (last = { x, y, button, at, count: count + 1, first, kept });
    if (press.kept) return (dropping = true), event.stopImmediatePropagation();
    if (button || press.count < 2 || event.pointerType === "touch" || !pastes?.press || !twice.mine(known())) return;
    event.stopImmediatePropagation();
    const finding = found(canvas, event).catch(() => null);
    twice.finding?.(finding);
    void pastes.wait(finding.then((one) => {
      if (one === null) return givesBack(canvas, event, first);
      dropping = press.kept = true;
      twice.opens(one);
    }));
  };
  const rest = (event: Event) => {
    if (event.type === "pointerup") up = true;
    if (!dropping || !(event.target instanceof HTMLCanvasElement)) return;
    event.stopImmediatePropagation();
    if (event.type === "mousedown") event.preventDefault();
  };
  const ends = ["mousedown", "pointerup", "mouseup", "click", "dblclick"];
  window.addEventListener("pointerdown", down, true);
  for (const kind of ends) window.addEventListener(kind, rest, true);
  return () => {
    stops();
    window.removeEventListener("pointerdown", down, true);
    for (const kind of ends) window.removeEventListener(kind, rest, true);
  };
}
