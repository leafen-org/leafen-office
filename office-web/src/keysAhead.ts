// The keys while an editor that has its file isn't there to take them: as a file read in its place is edited again
// (editorModes.tsx), till it stands there, a moment after the press, and as a text box is put on a slide by them
// (menus/boxKeys.ts), till its caret is in it. What was typed meanwhile went nowhere, or its first letter did. It is kept, as
// while an editor opens its file (keptKeys.ts), and goes in where the person is in it once the editor and its menus are there.
import { editorTakes } from "@leafen/shared-web/editorTakes";
import { inPageField } from "@leafen/shared-web/pageField";
import type { EngineControl, Kind } from "./engine";
import { keepKeys } from "./keptKeys";
import { windowOver } from "./keysBack";
import { answered } from "./menus/editorKeys";

/** What was pressed and typed since, for the editor: `given`, once it stands (`stands`), has it take that and the keys; `left`, the file is read again after all. */
export type KeysAhead = {
  given: (stands?: () => Promise<void>) => Promise<void>;
  left: () => void;
  /** Has them written where they are kept, unseen: an input method makes its first letter only where the keys were before it. */
  focus: () => void;
  /** Whether anything is. */
  waits: () => boolean;
};

export function keysAhead(control: EngineControl, canvas: HTMLCanvasElement | null, kind: Kind): KeysAhead {
  const stage = canvas?.closest<HTMLElement>(".office-stage"), on = document.activeElement;
  // The line pressed lets go of the keys at once: they are where they are kept before the next one comes.
  if (canvas && on instanceof HTMLElement && !inPageField(canvas) && !windowOver()) on.blur();
  const keys = stage ? keepKeys(stage, () => undefined, { user: "", fileId: "", commands: answered[kind] }) : null;
  return {
    given: async (stands) => {
      // It is where it was left, and a press on it since is its own.
      if (canvas) await keys?.hand((kept, rests) => editorTakes(control, canvas, kind, kept, async () => true, windowOver, stands, rests));
      // What it had no place for, as on a slide with nothing chosen, isn't waited with: typed there, it does nothing.
      keys?.release(true);
    },
    left: () => keys?.release(true),
    focus: () => keys?.focus(),
    waits: () => keys?.waits() ?? false,
  };
}
