// Whether there is a step to undo and one to redo, for the Edit menu's first two lines and the search over them: asked as
// a menu or the search opens and not after every key, since a document's answer is as long as the document. Till it is
// told, the lines are as they were with either.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Control } from "../engineCalls";
import type { Here } from "./types";

type Told = { canUndo?: boolean; canRedo?: boolean; undo?: string | string[] | null; redo?: string | string[] | null };
type Steps = Pick<Here, "undo" | "redo">;

/** A document says whether there is one; a workbook names them all, a presentation the last. */
const some = (can: boolean | undefined, named: Told["undo"]) => can ?? (Array.isArray(named) ? named.length > 0 : named !== undefined && named !== null);

/** Where the person is with the two as last asked, and what asks. */
export function useSteps(control: Control | null, here: Here, searching: boolean): [Here, () => void] {
  const [steps, setSteps] = useState<Steps>({});
  const ask = useCallback(() => {
    setSteps({});
    void (control?.execute("document.inspect") as Promise<Told> | undefined)
      ?.then((told) => setSteps({ undo: some(told.canUndo, told.undo), redo: some(told.canRedo, told.redo) }), () => undefined);
  }, [control]);
  useEffect(() => void (searching && ask()), [searching, ask]);
  return [useMemo(() => ({ ...here, ...steps }), [here, steps]), ask];
}
