// Where the link box stands: right under what is linked, its start a little before it, or over it where there is no room under.
// A document's editor says where its caret is. A spreadsheet's and a presentation's don't, but keep the hidden field letters are
// put together in where they go: at the start of the cell chosen, in its middle, or on the caret in a slide's words, in the
// middle of their line. A shape chosen whole is under its box, which the editor tells. A row taller than usual isn't told: the
// box stands as by a usual one.
import { fromStart } from "@leafen/shared-web/readingSides";

type Control = { execute: (command: string, params?: object) => Promise<unknown>; uiInspect?: () => Promise<unknown> };
type Seen = { caret?: { x: number; y: number; h: number }; canvasScale?: number; slideRect?: number[] };

/** The box at its widest and tallest, and the room it keeps from the window's sides and its foot. */
const WIDE = 324, TALL = 348, EDGE = 16;
/** Half a sheet's usual row at its own size; the line a letter stands in, for one of size 1. */
const HALF_ROW = 10, LINE = 1.245;

/** Where the box stands: from the window's start, and from its top, or from its foot where it stands over what is linked. */
export type LinkPlace = { insetInlineStart: number } & ({ top: number } | { bottom: number });

/**
 * The box's place `before` the start of what is linked, under it (`foot`, and `gap` from there), or over it (`head`)
 * where the window has no room under it and has over it; whole in the window either way.
 */
function placed(left: number, before: number, head: number, foot: number, gap: number): LinkPlace {
  const insetInlineStart = Math.max(EDGE / 2, Math.min(window.innerWidth - WIDE - EDGE, Math.max(EDGE, fromStart(left) - before)));
  const room = window.innerHeight - EDGE / 2;
  if (foot + gap + TALL > room && head - 7 - TALL >= EDGE / 2) return { insetInlineStart, bottom: window.innerHeight - (head - 7) };
  return { insetInlineStart, top: Math.max(EDGE / 2, Math.min(room - TALL, foot + gap)) };
}

type Asks = <T>(command: string) => Promise<T | null>;
const asks = (control: Control): Asks => (command) => control.execute(command, {}).catch(() => null) as Promise<never>;
/** Where the field letters are put together in stands: at the start of what is written there, and in the middle of its line. */
function lettersAt(): { left: number; middle: number } | null {
  const canvas = document.querySelector<HTMLCanvasElement>(".office-stage canvas")?.getBoundingClientRect();
  const letters = document.querySelector<HTMLInputElement>(".office-stage > input")?.getBoundingClientRect();
  return canvas && letters?.width && letters.top > canvas.top ? { left: letters.left, middle: (letters.top + letters.bottom) / 2 - 1.5 } : null;
}
/** Where the start of a sheet's cell chosen stands on the screen, from its head to its foot; null in a protected sheet, where that field stays behind. */
export async function cellShown(control: Control): Promise<{ left: number; head: number; foot: number } | null> {
  const at = lettersAt();
  if (!at) return null;
  const book = await asks(control)<{ activeSheet?: number; sheets?: { zoom?: number; protected?: boolean }[] }>("document.inspect");
  const sheet = book?.sheets?.[book.activeSheet ?? 0];
  if (sheet?.protected) return null;
  const half = (HALF_ROW * (sheet?.zoom ?? 100)) / 100;
  return { left: at.left, head: at.middle - half, foot: at.middle + half };
}
/** Where the caret in a slide's words stands, from its line's head to its foot, at the slide's scale. */
export async function slideCaretShown(control: Control, scale: number): Promise<{ left: number; head: number; foot: number } | null> {
  const at = lettersAt();
  if (!at) return null;
  const half = (((await asks(control)<{ size?: number }>("format.state"))?.size ?? 18) * scale * LINE) / 2;
  return { left: at.left, head: at.middle - half, foot: at.middle + half };
}

/** The box's place by what is linked; null where the editor tells nothing of it, or it is scrolled out of sight. */
export async function linkPlace(kind: "docx" | "xlsx" | "pptx", control: Control): Promise<LinkPlace | null> {
  const canvas = document.querySelector<HTMLCanvasElement>(".office-stage canvas")?.getBoundingClientRect();
  if (!canvas) return null;
  const seen = (await control.uiInspect?.().catch(() => null)) as Seen | null;
  if (seen?.caret) return placed(canvas.left + seen.caret.x, 24, canvas.top + seen.caret.y, canvas.top + seen.caret.y + seen.caret.h, 6);
  if (kind === "xlsx") {
    const cell = await cellShown(control);
    return cell && placed(cell.left, 15, cell.head, cell.foot, 8);
  }
  const seenAt = lettersAt();
  const { canvasScale: scale, slideRect: slide } = seen ?? {};
  const { box } = (await asks(control)<{ box?: { x: number; y: number; w: number; h: number } }>("shape.inspect")) ?? {};
  if (kind !== "pptx" || !scale || !slide || !box) return null;
  const [left, top] = [canvas.left + slide[0] + box.x * scale, canvas.top + slide[1] + box.y * scale];
  const [wide, tall] = [box.w * scale, box.h * scale];
  // The field is in the middle of a shape chosen whole, and where it was before for a picture: neither is a caret in its words.
  const near = (one: number, other: number) => Math.abs(one - other) < 2;
  const inWords = seenAt && seenAt.left > left - 2 && seenAt.left < left + wide + 2 && seenAt.middle > top - 2 && seenAt.middle < top + tall + 2 &&
    !(near(seenAt.left, left + wide / 2) && near(seenAt.middle, top + tall / 2));
  if (!inWords) return placed(left, 16, top, top + tall, 6);
  const caret = await slideCaretShown(control, scale);
  return caret && placed(caret.left, 16, caret.head, caret.foot, 6);
}
