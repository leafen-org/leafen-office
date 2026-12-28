// What a cut takes out of a document or a presentation: what was copied, and nothing else. It is taken out only once it
// is on the clipboard, and an engine takes out what is chosen by then: something else, where the person has gone on and
// chosen it meanwhile. So what is chosen is read as it is copied, and where a key or a press has come since, the engine
// is asked again before anything goes: where it isn't the same, or can't be told, nothing is taken out, and what was cut
// is copied alone.
//
// The same reading tells what a copy without words is of: an object, or nothing any more, let go before the engine came
// to copy it. Then the clipboard keeps what it had.
import type { EngineControl, Kind } from "../engine";
import type { CopiedCells } from "./carriedCells";
import { objectChosen } from "./wordObjectChosen";

/** What is chosen, as the engine says it: a document's by its ends and its words, a presentation's slides, shapes, cells and words; whether what is copied of it is an object, where it has no words (`slides`: the ones chosen in the list beside the slide are copied); and whether a document has a caret alone. */
type Said = { all: string; caret?: boolean; object: (slides: boolean) => Promise<boolean> };
const chosenIn: Record<Exclude<Kind, "xlsx">, (control: EngineControl) => Promise<Said>> = {
  docx: async (control) => {
    const at = (await control.execute("document.selection", {})) as Parameters<typeof objectChosen>[1] & { text?: string };
    return { all: JSON.stringify([at.anchor, at.focus, at.text]), caret: JSON.stringify(at.anchor) === JSON.stringify(at.focus), object: async () => (await objectChosen(control, at)) !== null };
  },
  pptx: async (control) => {
    const { selection } = (await control.execute("document.inspect", {})) as { selection: { shapes: unknown[]; text: unknown } };
    // With nothing chosen on the slide its engine copies the slide it holds, though nobody chose it.
    return { all: JSON.stringify(selection), object: async (slides) => slides || (!selection.text && selection.shapes.length > 0) };
  },
};

/** What a person chooses something else by: a press, a key, or a click with neither, as a screen reader's on a line of the menus. */
const chooses = ["keydown", "pointerdown", "click"];
/** That, what goes on after it, what is written over what is chosen, and the wheel, which turns a presentation's slide. */
const kinds = [...chooses, "pointermove", "pointerup", "wheel", "compositionstart", "input", "paste", "drop"];
/** Keys that choose nothing else: those held with others, the cut's own or a copy's again, and a paste's, which waits for the cut (ontoClipboard.ts). */
const holds = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);
const choosesNothing = ({ key, code, metaKey, ctrlKey }: KeyboardEvent) =>
  holds.has(key) || ((metaKey || ctrlKey) && (/^[cxv]$/iu.test(key) || ["KeyC", "KeyX", "KeyV"].includes(code)));

/** How many cuts have been taken out: one pressed twice over is copied twice, and by the second what was chosen has gone. */
let out = 0;

export type CutPlace = {
  /** Asks what is chosen, right before the copy is asked for: the engine answers both of the same. `slides`: a presentation's, chosen in the list. Answers whether a document has a caret alone, with nothing chosen. */
  copying: (slides: boolean) => Promise<boolean>;
  /** Whether what was copied, found without words, is an object. */
  object: () => Promise<boolean>;
  /** Whether what is chosen is still what was copied, however late the engine answers. The cut is to be sent at once then: what comes after goes to the engine after it. */
  still: () => Promise<boolean>;
  stop: () => void;
};

/** Follows what is chosen from the press that cuts till what was copied is taken out, or isn't. */
export function cutPlace(control: EngineControl, kind: Exclude<Kind, "xlsx">): CutPlace {
  const read = () => chosenIn[kind](control).catch(() => null);
  let copied: Promise<Said | null> = Promise.resolve(null);
  let object = Promise.resolve(false);
  // How many keys and presses came since the cut's own, and cuts taken out, and how many of them the engine was asked
  // after; and whether one came before it told what it copied, which may be what that chose.
  let came = 0;
  let asOf = 0;
  let told = false;
  let unsure = false;
  const goesOn = (event: Event) => {
    if (event instanceof KeyboardEvent && choosesNothing(event)) return;
    if (event instanceof PointerEvent && event.type === "pointermove" && !event.buttons) return;
    came += 1;
    if (!told && chooses.includes(event.type)) unsure = true;
  };
  for (const one of kinds) window.addEventListener(one, goesOn, true);
  return {
    copying: (slides) => {
      asOf = out;
      copied = read().finally(() => (told = true));
      object = copied.then((said) => said?.object(slides) ?? false).catch(() => false);
      return copied.then((said) => said?.caret ?? false);
    },
    object: () => object,
    still: async () => {
      const was = await copied;
      if (!was || unsure) return false;
      while (asOf !== came + out) {
        asOf = came + out;
        // An engine answers before it takes the keys and the presses that came by then: asked again, it has taken them.
        if ((await read())?.all !== was.all || (await read())?.all !== was.all) return false;
      }
      out += 1;
      return true;
    },
    stop: () => {
      for (const one of kinds) window.removeEventListener(one, goesOn, true);
    },
  };
}

/**
 * Copies what is chosen in a document, which is asked for in one go with what that is (`place`): the engine does what it
 * is asked in that order, before any press that comes after, so that one elsewhere right after a copy doesn't take what
 * was chosen from under it where the engine answers late. With a caret alone it refuses, and nothing is copied. (A
 * presentation's copies the slide it holds then, and is asked what is chosen first.) `taken`: here.ts Watched.
 */
export async function copyDocument(control: Pick<EngineControl, "execute">, place: CutPlace, taken: Promise<void> | undefined): Promise<CopiedCells> {
  // What was pressed right before is what is copied.
  if (taken) await taken;
  const caret = place.copying(false);
  return control.execute("edit.copy", {}).then((made) => (made ?? {}) as CopiedCells, async (error: unknown) => {
    if (await caret) return {};
    throw error;
  });
}
