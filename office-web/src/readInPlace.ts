// A file locked against changes as it is edited here is read in its editor's place (fileFate.tsx): drawn as those who read it
// see it, where the person was in it, and what stands beside it — a comment they are writing — left as it is. The editor isn't
// closed: it stays behind, hidden, and takes no key.
import { useCallback, type RefObject } from "react";
import { placeIn } from "./editorModes";
import type { EngineControl, Kind } from "./engine";
import { editorAside } from "./keysBack";
import { readInLight } from "./read";
import type { Content } from "./wopi";

/**
 * Draws a file in place of its editor; answers how its reading is brought to where the person was in the file, once it
 * shows. `saved`: all that was changed is in the file. Fails where it can't be drawn from what the page has of it.
 */
export type ReadInPlace = (saved: boolean) => Promise<() => void>;

export function useReadInPlace({ control, kind, base, name, language, bytes, held, reading, sheets, canvas }: {
  control: EngineControl | null; kind: Kind | null; base: string | null; name: string; language: string;
  /** The file as it was last saved, and as the drive has it: another where a password keeps it shut. */
  bytes: () => Uint8Array | null; held: () => Content | null;
  reading: RefObject<HTMLElement | null>; sheets: RefObject<HTMLElement | null>; canvas: RefObject<HTMLCanvasElement | null>;
}): ReadInPlace {
  return useCallback(async (saved) => {
    const file = saved ? bytes() : held()?.bytes, at = reading.current, under = sheets.current;
    if (!kind || !base || !file || !at || !under) throw new Error("there is nothing to read in the editor's place");
    // Read already, in Viewing or Commenting, it stays where it is read.
    const place = at.hidden && control ? await placeIn(kind, control) : null;
    if (at.hidden) {
      at.replaceChildren();
      under.replaceChildren();
      await readInLight(base, kind, file, name, language, at, under, { changes: true });
    }
    editorAside(canvas.current, true);
    return () => place?.show();
  }, [control, kind, base, name, language, bytes, held, reading, sheets, canvas]);
}
