// A picture on a slide keeps its own proportions, whatever is done with it. The presentations' engine draws what is
// left of a picture stretched over its frame, and leaves the frame as it was where another picture takes its place,
// where it is cropped and where it is reset: each would squash it. So each is followed here by what keeps it whole —
// another picture fills the frame, what it has over cropped evenly from both its sides, as one put in a placeholder
// is; a frame is cropped with its picture, what is left of it where it was; and one reset is as wide as it was, and as
// high as that has the whole picture, around the same middle. And the words that tell of it, where they are only its
// file's name, are the other picture's then.
//
// To the engine those are steps of their own, and it tells of its undo list only the names at its top. How the
// pictures are in between is remembered, then: undone or done again to there, it goes on to where the person was.
import { pictureInDeck } from "./deckFile";
import { together, type Call, type Control } from "./engineCalls";
import { isFileName } from "./menus/altWords";

export type Crop = [left: number, top: number, right: number, bottom: number];
type Size = { w: number; h: number };
type Box = Size & { x: number; y: number; rot?: number; flipH?: boolean; flipV?: boolean };
type Told = { box: Box; shape: { id: number; ph: unknown; descr?: string; kind: { type: string; fill?: { crop: Crop } } } };
type Picture = { id: number; box: Box; crop: Crop; held: boolean; words?: string };
type Deck = { undo: string | null; redo: string | null; slideSize: [width: number, height: number]; selection: { slide: number; shapes: number[] } };
/** Where the undo list stands between two steps of one thing — the steps' names on its both sides — and how the pictures are there. */
type Half = { slide: number; undo: string | null; redo: string | null; ids: number[]; state: string };

/** The pictures chosen on the slide, or those of `ids`. */
async function picturesOf(control: Control, ids?: number[]): Promise<{ deck: Deck | null; pictures: Picture[] }> {
  const deck = (await control.execute("document.inspect", {}).catch(() => null)) as Deck | null | undefined;
  const told = await Promise.all((ids ?? deck?.selection?.shapes ?? []).map((id) => control.execute("shape.inspect", { id }).catch(() => null))) as (Told | null)[];
  return { deck: deck ?? null, pictures: told.flatMap((one) => (one?.shape.kind.type === "picture" && one.box.w > 0 && one.box.h > 0
    ? [{ id: one.shape.id, box: one.box, crop: one.shape.kind.fill?.crop ?? [0, 0, 0, 0], held: Boolean(one.shape.ph), words: one.shape.descr }] : [])) };
}

/** What is cropped of the picture chosen, of 1; null where none is. */
export const cropNow = async (control: Control): Promise<Crop | null> => (await picturesOf(control)).pictures[0]?.crop ?? null;

/** A picture's pixels across and down; null where they can't be told. A photo's as they lie in it: the engine doesn't turn one that says it is to be turned. */
export async function pictureSize(bytes: Uint8Array): Promise<Size | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const whole = ({ w, h }: Size) => (w > 0 && h > 0 ? { w, h } : null);
  if (bytes.length > 24 && view.getUint32(0) === 0x89504e47) return whole({ w: view.getUint32(16), h: view.getUint32(20) });
  if (bytes.length > 4 && view.getUint16(0) === 0xffd8) {
    for (let at = 2; at + 9 <= bytes.length && bytes[at] === 0xff; ) {
      const mark = bytes[at + 1];
      // A frame's header, of any of a JPEG's ways to write one.
      if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return whole({ w: view.getUint16(at + 7), h: view.getUint16(at + 5) });
      at += mark === 0xff ? 1 : 2 + view.getUint16(at + 2);
    }
    return null;
  }
  const drawn = await createImageBitmap(new Blob([bytes as BlobPart])).catch(() => null);
  const size = drawn && whole({ w: drawn.width, h: drawn.height });
  drawn?.close();
  return size;
}

/** What is cropped of a picture that fills a frame whole and is as wide to its height as it came: evenly from both sides. Less than a thousandth isn't seen. */
export function filling(picture: Size, frame: Size): Crop {
  const wide = (picture.w / picture.h) / (frame.w / frame.h);
  const over = (1 - Math.min(wide, 1 / wide)) / 2;
  if (over < 0.0005) return [0, 0, 0, 0];
  return wide > 1 ? [over, 0, over, 0] : [0, over, 0, over];
}

/** A frame around the same middle, of another size. */
const resized = (box: Box, { w, h }: Size) => ({ x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });

/** The frame of a picture once it is cropped anew: what is left of the picture stays where it was, as large as it was, also in a frame turned or mirrored. */
export function recropped(box: Box, was: Crop, next: Crop) {
  const whole = { w: box.w / (1 - was[0] - was[2]), h: box.h / (1 - was[1] - was[3]) };
  const across = (whole.w * (next[0] - next[2] - was[0] + was[2])) / 2 * (box.flipH ? -1 : 1);
  const down = (whole.h * (next[1] - next[3] - was[1] + was[3])) / 2 * (box.flipV ? -1 : 1);
  const turn = ((box.rot ?? 0) * Math.PI) / 180;
  const frame = resized(box, { w: whole.w * (1 - next[0] - next[2]), h: whole.h * (1 - next[1] - next[3]) });
  return { ...frame, x: frame.x + across * Math.cos(turn) - down * Math.sin(turn), y: frame.y + across * Math.sin(turn) + down * Math.cos(turn) };
}

/** The same frame moved as little as has it on the slide, where the one it takes the place of was. */
function onSlide(next: Size & { x: number; y: number }, was: Box, [width, height]: [number, number]) {
  const moved = (at: number, length: number, from: number, to: number) => Math.max(Math.min(at, to - length), from);
  return { ...next, x: moved(next.x, next.w, Math.min(0, was.x), Math.max(width, was.x + was.w)), y: moved(next.y, next.h, Math.min(0, was.y), Math.max(height, was.y + was.h)) };
}

const sides = ["left", "top", "right", "bottom"] as const;
const cropCall = (id: number, crop: Crop): Call[] => (crop.some(Boolean) ? [["picture.crop", { ids: [id], ...Object.fromEntries(sides.map((side, n) => [side, crop[n]])) }]] : []);
const boundsCall = (id: number, was: Box, next: Size & { x: number; y: number }): Call[] =>
  (["x", "y", "w", "h"] as const).some((part) => Math.abs(was[part] - next[part]) > 0.01) ? [["shape.setBounds", { ids: [id], x: next.x, y: next.y, w: next.w, h: next.h }]] : [];
/** Two opposite sides cropped, at least a twentieth of the picture left between them: the engine would take both past each other. */
const between = (one: number, other: number) => {
  const less = one + other > 0.95 ? 0.95 / (one + other) : 1;
  return [one * less, other * less];
};

/** Letter by letter: a large deck's are read so in a tenth of a second, and through `Uint8Array.from` in seconds. */
function bytesOf(base64: string): Uint8Array {
  const letters = atob(base64);
  const bytes = new Uint8Array(letters.length);
  for (let n = 0; n < letters.length; n++) bytes[n] = letters.charCodeAt(n);
  return bytes;
}
/** How many in-betweens are remembered. */
const most = 200;

export type SlidePictures = Control & { /** Whether anything of several steps was done: until then the engine's own undo keys do as well. */ holds: () => boolean };

export function slidePictures(engine: Control): SlidePictures {
  let halves: Half[] = [];

  /** Does what was asked of the pictures and what is to follow it, remembering how the pictures are in between. */
  const whole = async (ids: number[], command: string, params: object, rest: Call[]) => {
    if (!ids.length) return engine.execute(command, params);
    // Named, those it was asked for: another may be chosen by the time it is done.
    const answer = await engine.execute(command, { ...params, ids });
    const look: Call[] = [["document.inspect"], ...ids.map((id): Call => ["shape.inspect", { id }])];
    const told = await together(engine, [...look, ...rest.flatMap((call) => [call, ...look])]);
    const states = [...rest, null].map((_, n) => {
      const [deck, ...pictures] = told.slice(n * (look.length + 1), n * (look.length + 1) + look.length) as [Deck, ...unknown[]];
      return { slide: deck.selection.slide, undo: deck.undo, state: JSON.stringify(pictures) };
    });
    // Where the last leaves them is a place to stop at, also where something undone since once went on from there.
    halves = [...halves.filter(({ state }) => state !== states[rest.length].state), ...states.slice(0, -1).map((half, n) => ({ ...half, ids, redo: states[n + 1].undo }))].slice(-most);
    return answer;
  };

  /** Whether the undo list stands between two steps of one thing. The slide shown may be another: the engine goes back to the one the person was on. */
  const halfway = async ({ undo, redo, selection }: Deck) => {
    let shown = selection.slide;
    for (const { slide, ids, state } of halves.filter((one) => one.undo === undo && one.redo === redo)) {
      if (shown !== slide) await engine.execute("slide.go", { index: (shown = slide) });
      const pictures = await Promise.all(ids.map((id) => engine.execute("shape.inspect", { id }).catch(() => null)));
      if (JSON.stringify(pictures) === state) return true;
    }
    return false;
  };

  const change = async (params: { data?: string; name?: string; ids?: number[] }) => {
    const [{ pictures }, size] = await Promise.all([picturesOf(engine, params.ids), params.data ? pictureSize(bytesOf(params.data)) : null]);
    return whole(pictures.map(({ id }) => id), "picture.change", params, pictures.flatMap(({ id, box, words }) => [
      ...(size ? cropCall(id, filling(size, box)) : []), ...(params.data && isFileName(words) ? [["shape.altText", { ids: [id], text: params.name ?? "" }] as Call] : [])]));
  };

  const crop = async (params: { ids?: number[] } & Partial<Record<(typeof sides)[number], number>>) => {
    const { pictures } = await picturesOf(engine, params.ids);
    if (!pictures.length) return engine.execute("picture.crop", params);
    const now = pictures[0].crop;
    const [left, top, right, bottom] = sides.map((side, n) => params[side] ?? now[n]);
    const [[l, r], [t, b]] = [between(left, right), between(top, bottom)];
    return whole(pictures.map(({ id }) => id), "picture.crop", { left: l, top: t, right: r, bottom: b },
      pictures.flatMap(({ id, box, crop: was }) => boundsCall(id, box, recropped(box, was, [l, t, r, b]))));
  };

  const reset = async (params: { ids?: number[] }) => {
    const { deck, pictures } = await picturesOf(engine, params.ids);
    // What shape each is only its own bytes tell, which the engine hands over with the whole file.
    const saved = pictures.length && deck ? ((await engine.execute("file.saveBytes", { format: "pptx" }).catch(() => null)) as { data?: string } | null)?.data : null;
    const file = saved ? bytesOf(saved) : null;
    const rest = await Promise.all(pictures.map(async ({ id, box, held }): Promise<Call[]> => {
      const kept = file && deck && (await pictureInDeck(file, deck.selection.slide, id).catch(() => null));
      const size = kept && (await pictureSize(kept.bytes));
      if (!size || !deck) return [];
      const frame = held ? kept.holder ?? box : { w: box.w, h: (box.w * size.h) / size.w };
      return [...boundsCall(id, box, onSlide(resized(box, frame), box, deck.slideSize)), ...cropCall(id, filling(size, frame))];
    }));
    return whole(pictures.map(({ id }) => id), "picture.reset", params, rest.flat());
  };

  const step = async (command: string, params: object) => {
    const once = () => together(engine, [[command, params], ["document.inspect"]]) as Promise<[unknown, Deck]>;
    const [answer, first] = await once();
    let deck = first;
    for (let left = halves.length; left > 0 && (await halfway(deck)); left--) [, deck] = await once();
    return answer;
  };

  return {
    execute: (command, params = {}) => {
      switch (command) {
        case "picture.change": return change(params);
        case "picture.crop": return crop(params);
        case "picture.reset": return reset(params);
        case "edit.undo": case "edit.redo": return step(command, params);
        default: return engine.execute(command, params);
      }
    },
    holds: () => halves.length > 0,
  };
}
