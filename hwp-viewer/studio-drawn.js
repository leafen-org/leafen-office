// A script of rhwp-studio's page (the build puts it there as leafen-drawn.js, after the bridge): where the keys go once a
// text box is drawn on the page.
//
// The studio leaves the box picked, its handles round it, and with a letter typed then it let go of it and wrote in the
// document's text, where the caret had stood before the drawing began: the words of the box went to another line, or to
// the head of a file just opened, out of sight. So the caret stands in the box as it is drawn, as the studio's own Enter
// on one picked puts it there. Any other shape holds no words, and stays picked.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  const watched = new WeakSet();
  // The press a box begins to be drawn by is heard here first.
  window.addEventListener("mousedown", () => {
    const input = services()?.getInputHandler();
    if (!input?.finishTextboxPlacement || watched.has(input)) return;
    watched.add(input);
    const finish = input.finishTextboxPlacement;
    input.finishTextboxPlacement = (event) => {
      const holdsWords = input.shapePlacementType === "textbox";
      finish.call(input, event);
      const { cursor } = input, made = holdsWords && cursor.isInPictureObjectSelection() ? cursor.getSelectedPictureRef() : null;
      if (!made) return;
      cursor.exitPictureObjectSelection();
      input.pictureObjectRenderer?.clear();
      services().eventBus.emit("picture-object-selection-changed", false);
      input.enterInlineEditing(made.sec, made.ppi, made.ci);
    };
  }, true);
})();
