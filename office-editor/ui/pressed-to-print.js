// The presentations' Print hands over a PDF as their Export does, and nothing
// in it says which it is. The press before it does: one in the File menu's
// Print, which its keys open too, with no window over it. The engine is asked
// as it is pressed, for that menu may be gone by the time the PDF comes.

/** Watches the presses in this frame; answers what tells whether the last was to print. `control` is the engine's, once it is there. */
export function pressedToPrint(control) {
  let last = Promise.resolve(false);
  const at = () => (last = Promise.resolve(control()?.uiInspect()).then((seen) => seen?.backstage === "print" && !seen.dialog, () => false));
  addEventListener("pointerdown", at, true);
  // The keys that press what the keys are on; any other presses nothing.
  addEventListener("keydown", ({ key }) => void ((key === "Enter" || key === " ") && at()), true);
  return () => last;
}
