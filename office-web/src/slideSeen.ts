import type { Control } from "./engineCalls";
import { slideShown } from "./readingShow";

/** Which slide of the presentation open is looked at, from 0: the one its editor has, or, in one read, the one in view. */
export async function slideSeen(control: Control | null): Promise<number> {
  const said = control && ((await control.execute("document.inspect")) as { selection?: { slide?: number } } | null);
  return said ? said.selection?.slide ?? 0 : slideShown();
}
