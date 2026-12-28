// A slideshow's pen and laser pointer. The engine has no command for them, only the buttons of its own bar, which is
// past the stage's edge (showRoom.ts): they are pressed there, as a pointer would.
import type { ShowControl } from "./showRun";

export type ShowTool = "pen" | "laser";
/** Where the pointer is, in the window. */
export type Pointed = { x: number; y: number };
/** Where the engine's bar has them, from its canvas's start and foot; the laser pointer is further along with the pen taken up. */
const at = { pen: 77, laser: 94, laserPastPen: 116, foot: 33 };
/** How far over the canvas's foot a move has the engine's bar come back, gone with the pointer at rest: nearer to it none does. */
const wakes = 200;
/** The pointer's own moves, one of which between the press and its letting go has the engine take neither for a press. */
const moves = ["pointermove", "pointerleave", "pointerout", "mousemove", "mouseleave", "mouseout"];

/**
 * Takes a tool up, or puts it down where it is in hand (`held`), and has the engine's pointer back where the person's is,
 * at `pointed` or moved on from there: the laser pointer shows there at once. Answers what is in hand then.
 */
export async function takeTool(control: ShowControl, canvas: HTMLCanvasElement, tool: ShowTool, held: ShowTool | null, pointed: Pointed | null): Promise<ShowTool | null> {
  const ours = new WeakSet<Event>();
  let last = pointed;
  const wait = (event: Event) => {
    if (ours.has(event)) return;
    event.stopImmediatePropagation();
    if (event.type === "pointermove") last = { x: (event as PointerEvent).clientX, y: (event as PointerEvent).clientY };
  };
  // Each is heard in a frame of its own: a press is a button's once the bar has been drawn under the pointer.
  // The engine hears of moves by the mouse's own events, of presses by the pointer's.
  const send = async (type: string, { x, y }: Pointed, button = 0, buttons = 0) => {
    const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button, buttons };
    const event = type === "mousemove" ? new MouseEvent(type, init) : new PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true });
    ours.add(event);
    canvas.dispatchEvent(event);
    await control.uiInspect?.();
  };
  const { left, bottom } = canvas.getBoundingClientRect();
  const place = { x: left + (tool === "laser" && held === "pen" ? at.laserPastPen : at[tool]), y: bottom - at.foot };
  // The engine's bar comes back with a move from a place it knows: one after the pointer came from beside the canvas isn't.
  const over = [1, 2].map((by) => ({ x: (last ?? place).x + by, y: Math.min((last ?? place).y, bottom - wakes) }));
  for (const kind of moves) window.addEventListener(kind, wait, true);
  try {
    for (const one of [...over, place]) await send("mousemove", one);
    await send("pointerdown", place, 0, 1);
    await send("pointerup", place);
  } finally {
    for (const kind of moves) window.removeEventListener(kind, wait, true);
    if (last) void send("mousemove", last);
  }
  return tool === held ? null : tool;
}
