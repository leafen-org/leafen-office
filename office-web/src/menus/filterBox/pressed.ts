// A press on an arrow of a sheet's filter, taken before the engine has it, so that the page's box opens by it and not the
// engine's small one. The page doesn't always know where the arrows are: the sheet may have been scrolled, or a column made
// wider, since it last asked. Then a press on the cells waits for the answer — the way a press waits behind a paste, with
// all that comes after it (the package's keys-held.js) — and is given to the engine as it came where it is on no arrow.
// On a sheet with no filter, and where nothing has changed since, nothing waits.
//
// The engine answers where a cell is by pressing it, far out of sight, and counts that as it counts a person's: a double
// press made right after would be the third in a row, which does nothing. So it is not asked where it was before and the
// sheet stands as it did, and else the first of the two is given it once more when those are forgotten. For a while longer
// the engine counts no two presses that come to it in one drawing, and so it draws that one before it has the second.
//
// What misses — the sheet frozen in some way not reckoned with, a finger's press, which the engine hears of as a touch — opens
// the engine's own box, as it did.
import type { EngineControl, Pastes } from "../../engine";
import { whenShown } from "../../engineShows";
import type { Chosen } from "../types";
import { arrowAt, arrowsDrawn, farFrom, filteredOf, sizesAsked, within, type Arrow, type Drawn, type FilteredSheet, type Seen, type SheetSeen, type Sizes } from "./arrows";

/** The package's way to give the engine a press kept from it, before what came after it; and to do a thing in its turn among the presses at one `place`, which are given in one go. */
type Presses = Pastes & { press?: (target: EventTarget, events: Event[]) => void; keep: (again: () => void, among?: { place: string }) => void };
/** How long after a key or a press what the engine says of itself is surely of after it. */
const settles = 150;
/** And how long the places last asked for are gone by, though nothing was pressed: someone else may be at the sheet too. */
const lasts = 300_000;
/** Presses as near and as soon after one another as this are counted together, and three of them within less than that. */
const near = 8, soon = 500, forgets = 700;
/** Keys that change nothing of where the cells are, pressed with Ctrl or ⌘. */
const harmless = /^(?:[abcisu]|Arrow.*|Home|End|PageUp|PageDown|Control|Meta|Alt|Shift)$/iu;
const now = () => performance.now();
/** The person's last press, and how many it is in a row; when they last pressed a key, and one that may move the cells. Heard from the page's start: what waits, and a menu's key, is kept from whoever hears it later. */
let last: PointerEvent | null = null, count = 0, keyed = 0, turned = 0;
/** Done as the second of two presses is made while the first is kept from the engine: before that one waits behind it. */
let between: ((second: PointerEvent) => void) | null = null;
window.addEventListener("pointerdown", (event) => {
  if (!event.isTrusted) return;
  const again = last !== null && event.timeStamp - last.timeStamp < soon && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) < near;
  count = again ? count + 1 : 1;
  last = event;
  if (count === 2) between?.(event);
}, true);
window.addEventListener("keydown", (event) => {
  if (event.target instanceof Element && event.target.closest(".filter-box")) return;
  keyed = now();
  // In a field of the page's, a size may be written.
  const beside = event.target instanceof Element && !event.target.closest(".office-stage");
  if (beside || ((event.ctrlKey || event.metaKey || event.altKey) && !harmless.test(event.key))) turned = keyed;
}, true);
const frame = () => new Promise((done) => requestAnimationFrame(done)), twoFrames = () => frame().then(frame);

export type Arrows = {
  /** The arrow of a heading, where the cell is one, the engine's keys and presses before this taken. */
  of: (column: number, row: number) => Promise<Arrow | null>;
  /** Rows or columns were hidden or shown by what the page did: where the arrows are is asked anew. */
  changed: () => void;
  stop: () => void;
};

/** Has `opens` open a box by each press on an arrow of the sheet shown (`sheet`), what is chosen in it known or not (`chosen`); `hand` gives the press to the engine after all. */
export function watchArrows({ control, sheet, chosen, opens }: {
  control: EngineControl; sheet: () => FilteredSheet | null; chosen: () => Chosen | null; opens: (arrow: Arrow, hand: () => void) => void;
}): Arrows {
  const pastes = control.pastes as Presses | undefined;
  let drawn: Drawn | null = null, drawnFor = "";
  /** How large the rows and columns are, of what sheet, when that was asked, and since when they may be others. */
  let sizes: Sizes | null = null, sizedFor = "", askedAt = -Infinity, doubted = 0;
  let seen: Seen | null = null, told = 0, moved = 0;
  // The rest of a press that was an arrow's: none of it is the engine's.
  let dropping = false;
  /** The mouse's last event: a press, till it is moved. */
  let at: Event | null = null;
  /** When the engine was given the first of the last presses in a row: null as that was an arrow's. */
  let gaveAt: number | null = 0;
  // Asked of a cell, the engine takes the mouse to be there, and for a moment shows it as over nothing.
  let away = false, asking = false;
  /** Whether the mouse is over the cells by the shape the engine gives it: over a list opened from one it is another. */
  const overCells = (canvas: HTMLCanvasElement) => {
    if (canvas.style.cursor === "cell" && !asking) away = false;
    return away || canvas.style.cursor === "cell";
  };
  const doubts = () => void ([doubted, drawn] = [now(), null]);
  /** What the sizes hang on. The places, how the sheet is scrolled too. */
  const sizing = (of: FilteredSheet) => JSON.stringify([of, seen?.window]);
  /** Has `drawn` as the sheet stands now; false where the sizes are to be asked first: by a press, only near the headings, which nothing done since moves further. */
  const stands = (canvas: HTMLCanvasElement, press: PointerEvent | null, of = sheet()): boolean => {
    if (!of || !seen || !sizes || sizedFor !== sizing(of)) return false;
    const { left, top } = canvas.getBoundingClientRect(), standing = JSON.stringify([sizedFor, askedAt, seen.scroll, seen.grid, left, top]);
    if (!drawn || drawnFor !== standing) [drawn, drawnFor] = [arrowsDrawn(canvas, of, sizes, seen), standing];
    return askedAt > Math.max(doubted, turned, now() - lasts) || (press !== null && farFrom(drawn, press));
  };
  const known = (canvas: HTMLCanvasElement, press: PointerEvent) => told > Math.max(moved, keyed) + settles && stands(canvas, press);
  /** Where the arrows are: of a press, those it may be on. */
  const draw = async (canvas: HTMLCanvasElement, press: PointerEvent | null = null) => {
    // Another sheet turned to a moment ago, the page may not know of it yet.
    const [{ sheets, activeSheet }, shown] = (await Promise.all([control.execute("document.inspect", {}), control.uiInspect()])) as unknown as
      [{ sheets: SheetSeen[]; activeSheet: number }, Seen];
    const of = filteredOf(sheets[activeSheet]);
    seen = shown;
    told = now();
    if (stands(canvas, press, of)) return drawn!;
    away = asking = true;
    ({ sizes, seen } = await sizesAsked(control, canvas, of, seen.scroll).finally(() => (asking = false)));
    sizedFor = sizing(of);
    told = askedAt = now();
    stands(canvas, null, of);
    return drawn!;
  };
  /** The arrow a press is on: asked of the engine, but for a cell being written in. What is written goes in first where the press is on an arrow by all that is known; a formula takes the cell pressed. */
  const pressedOn = async (canvas: HTMLCanvasElement, event: PointerEvent): Promise<Arrow | null> => {
    const editor = chosen()?.boxed === false ? null : ((await control.uiInspect()) as unknown as Seen).editor;
    if (editor) {
      if (!drawn || !arrowAt(drawn, event) || /^[=+-]/u.test(editor.text ?? "")) return null;
      await control.execute("file.saveBytes", { format: "xlsx" });
    }
    return arrowAt(await draw(canvas, event), event);
  };
  /** Has the engine know again where the mouse is: for a second after it was asked of a cell it takes in no move of the mouse, and the wheel turns nothing. A press it takes at once. */
  const found = async (canvas: HTMLCanvasElement) => {
    for (const end = now() + 3000; away && now() < end; overCells(canvas)) {
      if (!(at instanceof MouseEvent) || at.target !== canvas) return;
      const { clientX, clientY } = at;
      pastes!.tell(canvas, new MouseEvent("mousemove", { clientX, clientY, bubbles: true, cancelable: true, view: window }));
      await twoFrames();
    }
  };
  /** Gives the engine a press kept from it, as of now: one as of before those it made itself, where it was asked of cells, is lost to it. */
  const give = (canvas: HTMLCanvasElement, event: PointerEvent, ...rest: PointerEvent[]) =>
    pastes!.press!(canvas, [Object.defineProperty(new PointerEvent(event.type, event), "timeStamp", { value: Infinity }), ...rest]);
  /** Gives the engine the first of two presses, which it counts with its own, once more when it has forgotten those; what comes next is the second. */
  const anew = async (canvas: HTMLCanvasElement, event: PointerEvent) => {
    if (gaveAt === null) return;
    const left = gaveAt + forgets - now();
    if (left > 0) await new Promise((done) => setTimeout(done, left));
    for (const kind of ["pointerdown", "pointerup"]) pastes!.tell(canvas, new PointerEvent(kind, event));
    // By its drawings it counts how long the second was after it.
    await frame();
  };
  const open = (canvas: HTMLCanvasElement, event: PointerEvent, arrow: Arrow) => {
    opens(arrow, () => give(canvas, event, new PointerEvent("pointerup", event)));
    // What closes as something else is pressed hears of the press all the same.
    gaveAt = null;
    canvas.parentElement?.dispatchEvent(new PointerEvent("pointerdown", event));
    void found(canvas);
    dropping = true;
  };
  const down = (event: PointerEvent) => {
    dropping = false;
    const canvas = event.target;
    if (!event.isTrusted || (canvas instanceof Element && canvas.closest(".filter-box"))) return;
    at = event;
    const sure = canvas instanceof HTMLCanvasElement && known(canvas, event);
    moved = now();
    if (count === 1) gaveAt = moved;
    // Pressed beside the cells, or dragged by their edges, the sheet may be another, or its columns of other widths.
    if (!(canvas instanceof HTMLCanvasElement) || !canvas.closest(".office-stage") || !overCells(canvas)) return doubts();
    if (event.button || event.pointerType === "touch" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!sheet()?.filtered.length || !pastes?.press || pastes.holds(event)) return;
    if (count > 1 && gaveAt !== null) {
      if (now() > askedAt + forgets) return;
      event.stopImmediatePropagation();
      return void pastes.wait(anew(canvas, event).then(() => give(canvas, event)));
    }
    const writing = chosen()?.boxed ?? false;
    if (sure || writing) {
      const arrow = drawn && arrowAt(drawn, event);
      if (!arrow) return;
      if (!writing) {
        told = now() + settles + 1;
        return event.stopImmediatePropagation(), open(canvas, event, arrow);
      }
    } else if (drawn && !within(drawn.cells, event.clientX, event.clientY)) return;
    event.stopImmediatePropagation();
    between = ({ clientX, clientY }) => pastes.keep(() => void (now() < askedAt + forgets && pastes.wait(anew(canvas, event))), { place: `${Math.floor(clientX)} ${Math.floor(clientY)}` });
    void pastes.wait(pressedOn(canvas, event).catch(() => null).then((arrow) => {
      between = null;
      if (arrow) return open(canvas, event, arrow);
      gaveAt = now();
      give(canvas, event);
    }));
  };
  const rest = (event: Event) => {
    if (event.type === "pointerup" && !dropping) moved = now();
    if (!dropping || !(event.target instanceof HTMLCanvasElement)) return;
    event.stopImmediatePropagation();
    // The keys stay where they are.
    if (event.type === "mousedown") event.preventDefault();
  };
  const over = (event: MouseEvent) => {
    if (!event.isTrusted) return;
    at = event;
    if (event.target instanceof HTMLCanvasElement) overCells(event.target);
  };
  const wheeled = () => void (moved = now());
  const stops = whenShown(control, (told_: unknown) => ([seen, told] = [told_ as Seen, now()]));
  const hears: [string, (event: never) => void][] = [["pointerdown", down], ...["mousedown", "pointerup", "mouseup", "click", "dblclick"].map((kind): [string, (event: Event) => void] => [kind, rest]),
    ["mousemove", over], ["wheel", wheeled], ["resize", doubts]];
  for (const [kind, hear] of hears) window.addEventListener(kind, hear as EventListener, { capture: true, passive: kind === "wheel" });
  return {
    of: async (column, row) => {
      const canvas = document.querySelector<HTMLCanvasElement>(".office-stage canvas:not([hidden])");
      if (!canvas || !pastes) return null;
      return (await draw(canvas)).arrows.find((arrow) => arrow.column === column && Number(/\d+/u.exec(arrow.of.range)?.[0]) === row) ?? null;
    },
    changed: doubts,
    stop: () => {
      stops();
      for (const [kind, hear] of hears) window.removeEventListener(kind, hear as EventListener, { capture: true });
    },
  };
}
