// The keys of the editors here that the browser has too are the editors' alone (shared-web editorsKeys.js), a reload's among
// them (aboutToLeave.ts): those the Keyboard shortcuts window tells of (editorKeys.ts), with the keys in the document.
import { editorsAlone as alone } from "@leafen/shared-web/editorsKeys";
import { editsBy } from "../aboutToLeave";
import type { Kind } from "../engine";
import { isEditors } from "./editorKeys";
import { whoseKey } from "./whoseKeys";

/** While a file of this kind is edited, its editor's keys are the editor's alone. Answers what ends that. */
export function editorsAlone(kind: Kind): () => void {
  const reloads = editsBy((event) => isEditors(kind, event));
  const keys = alone((event) => event.target instanceof Element && event.target.closest(".office-stage") !== null && whoseKey(event) !== "away" && isEditors(kind, event));
  return () => (reloads(), keys());
}
