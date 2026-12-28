// The box a presentation's engine has the keys in, where that is none of the slide's: its notes' pane, under the slide.
// The Edit menu's lines are the box's then, and not of what stays chosen on the slide, which a cut took away with the
// caret in the notes, and a paste went beside. The engine gives the words in it no look: what changes how words, shapes and
// tables look or stand is greyed meanwhile, and does nothing, where it was the slide's words that turned bold.
import { frame } from "@leafen/shared-web/seenWithin";
import type { EngineControl } from "../engine";
import type { CopiedCells } from "./carriedCells";
import { shown } from "./clipboardKeys";

type Rect = [left: number, top: number, width: number, height: number];
type Boxed = Pick<EngineControl, "inBox">;

/** What an engine takes the keys by: its canvas, or its hidden field beside it, which stands where what is typed goes. */
export const engines = ".office-stage canvas, .office-stage > input";
const hasKeys = () => Boolean(document.activeElement?.matches(engines));

// Which of them had the keys last: a menu of the page's that has them now gives them back to it.
let had: Element | null = null;
// Where its page itself was pressed last, as it was told of last: no box beside it has the keys then, though the slide's
// own words' stands there where a large slide is scrolled away from them. Null for a press elsewhere on the canvas.
let onPage: [x: number, y: number] | null = null;
let told: Rect | null = null;
const beside = ([left, top, width, height]: Rect, x: number, y: number) => x < left || x > left + width || y < top || y > top + height;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", ({ target, button, ctrlKey, clientX, clientY }) => {
    if (!(target instanceof HTMLCanvasElement) || !target.matches(engines) || button !== 0 || ctrlKey) return;
    const at = target.getBoundingClientRect(), x = clientX - at.x, y = clientY - at.y;
    onPage = told !== null && !beside(told, x, y) ? [x, y] : null;
  }, true);
  window.addEventListener("focusin", ({ target }) => {
    if (target instanceof Element && target.matches(engines)) had = target;
  }, true);
}

/** Whether the field has the keys, or has them back after the page's menus, and stands beside the engine's page (in its points), over a box of a pane's. */
export function typesBeside(page: Rect | null | undefined): boolean {
  if (page) told = page;
  const field = hasKeys() ? document.activeElement : had;
  const canvas = document.querySelector(".office-stage canvas:not([hidden])")?.getBoundingClientRect();
  if (!page || !canvas || !(field instanceof HTMLInputElement) || !field.matches(".office-stage > input")) return false;
  // The page is taller for the moment that a save has the notes' pane shut: what was pressed then is on it only if it is still.
  return !(onPage && !beside(page, ...onPage)) && beside(page, field.getBoundingClientRect().x - canvas.x, field.getBoundingClientRect().y - canvas.y);
}

/** The commands of the menus, the toolbar and the keys that change how what is chosen on the slide looks, or double it. */
export const changesChosen = /^format\.(?!state$)|^edit\.duplicate$/u;

let words = "";
/** What is chosen in the box. The engine says it only while it has the keys: with a menu open over it, it is what it was as the menu was pressed. */
export function chosenInBox({ inBox }: Boxed): string {
  if (hasKeys()) words = inBox?.words() ?? "";
  return words;
}

/** How many pictures the keys may take to be the engine's again once a menu has closed. */
const back = 20;
/** Has the box do something as if by the keys, once the engine has them back. */
export async function inItsBox({ inBox }: Boxed, act: (box: NonNullable<EngineControl["inBox"]>) => void): Promise<void> {
  if (!inBox) return;
  for (let left = back; left > 0 && !hasKeys(); left -= 1) await frame();
  // It takes a key only from the picture on that it has seen that in.
  await frame();
  act(inBox);
}

let copied = "";
/** What is chosen in the box, to be copied: its words, a paragraph a line, which have no formatting there. */
export function copyInBox(control: Boxed): CopiedCells {
  copied = chosenInBox(control);
  return { text: copied, html: copied.split("\n").map((line) => `<p>${shown(line)}</p>`).join("") };
}
/** Takes what was copied out of the box, where it is what is chosen there still. */
export const cutInBox = (control: Boxed) => inItsBox(control, (box) => copied !== "" && box.words() === copied && box.remove());
