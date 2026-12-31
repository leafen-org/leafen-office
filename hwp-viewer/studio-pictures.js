// A script of rhwp-studio's page (the build puts it there as leafen-pictures.js, after the bridge): what is done to a
// picture or a drawing.
//
// - Object Properties has a picture's size twice: its width and height, and how large that is of the picture's own, a
//   percent to two places. Its Set took the width typed and then the one the percent comes to, which was the width before,
//   a little off by the percent's rounding: the one typed was dropped, more often the larger the picture's own size, and
//   Set with nothing changed made the picture a little larger or smaller. The percent counts where it is what was changed
//   last; else the width and height in the window do.
// - Words go round a floating picture or drawing. Where one moved, became smaller, or was deleted, the engine laid the
//   paragraphs it is beside again, and one it no longer is kept its lines as they were beside it, its words spread or in
//   two halves, until the file was opened again. Those are laid again, by nothing typed in each.
// - One brought to the front, or sent back, where it is there already, or is the only one, is as it was, and the engine
//   says so by not saying what moved. The studio took that for a failure of the engine's, and let nothing in the document
//   be changed any more until it was opened again. It is told now that nothing moved.
// - The right button on one not picked had the menu of the words behind it, and on the words while one was picked, the
//   picture's. It picks the one it is pressed on, as the left one does, and lets go of one it is not pressed on.
// - A photo let go over the page lay on its side in the shape it has upright: the studio measures it as the browser shows
//   it, turned by its camera's mark, and the engine draws its pixels. It is let go there upright (uprightPicture.js).
// - P and Format › Image › Object Properties looked for a picture in the body only, whatever cell, text box or header it is
//   in, and opened nothing, or opened another's; the right button's line knows where it is. They are the same now.
// - Delete, Cut and Copy of a picture in a header or a footer took the body's picture of the same place in its place. The
//   engine has no way to do them there, so they are off while one is picked, asked of the browser's own menu too.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  // The engine's lengths: 7200 to the inch.
  const perMm = 7200 / 25.4;

  // --- its size, in its properties ---

  const fieldsOf = (dialog) => {
    const percents = [...dialog.querySelectorAll('input[type="number"][min="1"][max="1000"]')].slice(0, 2);
    const lengths = [...(dialog.querySelector(".dialog-body > *")?.querySelectorAll('input[type="number"]') ?? [])].slice(0, 2);
    return percents.length === 2 && lengths.length === 2 ? { percents, lengths } : null;
  };
  // Each window's percents as last seen, and which side was last changed by its percent. A window has new fields each time it opens.
  const seen = new WeakMap();
  const lookAt = (dialog, target) => {
    const fields = fieldsOf(dialog);
    if (!fields) return;
    const { percents, lengths } = fields, known = seen.get(percents[0]) ?? percents.map(({ value }) => ({ value, last: false }));
    for (const [side, { value }] of percents.entries()) {
      if (target === percents[side] || value !== known[side].value) known[side] = { value, last: true };
      else if (lengths.includes(target)) known[side].last = false;
    }
    seen.set(percents[0], known);
  };
  let set = null;
  for (const kind of ["input", "click"]) {
    // Before the window has it, and after.
    for (const early of [true, false]) window.addEventListener(kind, (event) => {
      const dialog = event.target instanceof Element ? event.target.closest(".pp-dialog") : null;
      set = null;
      if (!dialog) return;
      lookAt(dialog, kind === "input" && !early ? event.target : null);
      if (early && kind === "click" && event.target.closest(".dialog-btn-primary")) set = dialog;
    }, early);
  }
  /** What the window's Set changes of a picture, its size as the window has it. */
  const asTyped = (now, changed) => {
    const fields = set && fieldsOf(set);
    if (!fields) return changed;
    const right = { ...changed }, known = seen.get(fields.percents[0]);
    for (const [side, name] of ["width", "height"].entries()) {
      const { value } = fields.lengths[side], typed = Number.parseFloat(value) || 0;
      if (!(name in right) || known?.[side].last) continue;
      if (typed.toFixed(2) === (now[name] / perMm).toFixed(2)) delete right[name];
      else right[name] = Math.max(0, Math.round(typed * perMm));
    }
    return right;
  };
  const ways = { setPictureProperties: "getPictureProperties", setCellPicturePropertiesByPath: "getCellPicturePropertiesByPath", setHeaderFooterPictureProperties: "getHeaderFooterPictureProperties" };

  // --- the words beside it, where it leaves them ---

  const part = (step, name) => step[`${name}Index`] ?? step[`${name}Idx`];
  const cellOf = (path) => path.flatMap((step, at) => [part(step, "control"), part(step, "cell"), at < path.length - 1 ? part(step, "cellPara") : ""]).join();
  /** The paragraphs beside a floating one as it is now: the ones near it, and of those the ones surely beside it still. */
  const besideOf = (wasm, { section, paragraph, path, control, read }) => {
    const near = new Set(), still = new Set(), { treatAsChar, textWrap, outerMarginTop = 0, outerMarginBottom = 0 } = read();
    if (treatAsChar || !["Square", "Tight", "Through"].includes(textWrap)) return { near, still };
    const cell = path && cellOf(path), many = wasm.getParagraphCount(section), first = wasm.getPageOfPosition(section, paragraph).page ?? 0;
    const itself = (one) => one.type !== "table" && one.secIdx === section && one.controlIdx === control
      && (cell ? one.parentParaIdx === paragraph && one.cellPath && cellOf(one.cellPath) === cell && one.cellParaIdx === part(path.at(-1), "cellPara") : one.paraIdx === paragraph && !one.cellPath);
    for (let page = first; page < Math.min(first + 2, wasm.pageCount); page++) {
      const place = wasm.getPageControlLayout(page).controls.find(itself);
      if (!place) continue;
      const top = place.y - outerMarginTop / 75, bottom = place.y + place.h + outerMarginBottom / 75;
      for (const { secIdx, paraIdx, parentParaIdx, cellPath, cellParaIdx, y, h } of JSON.parse(wasm.doc.getPageTextLayout(page)).runs) {
        if (secIdx !== section || (cell ? parentParaIdx !== paragraph || !cellPath || cellOf(cellPath) !== cell : parentParaIdx !== undefined)) continue;
        // The words of a header or a footer, which are of no paragraph here, have a number past every one.
        if (!cell && paraIdx >= many) continue;
        if (y + h * 1.5 > top && y - h / 2 < bottom) near.add(cell ? cellParaIdx : paraIdx);
        // In a cell a paragraph laid again by itself does not go round a picture that came to it, so one it touches is left as it is.
        if (cell ? y + h > top && y < bottom : y >= top && y + h <= bottom) still.add(cell ? cellParaIdx : paraIdx);
      }
      break;
    }
    // One with no words, between them, has none to be found by.
    if (near.size) for (let one = Math.min(...near); one < Math.max(...near); one++) near.add(one);
    return { near, still };
  };
  // Where a drag's step left it: what is beside it at the next one, nothing else changing between them.
  let held = null;
  const dragged = () => { const input = services().getInputHandler?.(); return Boolean(input?.isPictureMoveDragging || input?.isPictureResizeDragging); };
  /** What `change` does to a floating one, and then the paragraphs it left laid again. */
  const leaving = (wasm, at, change) => {
    const beside = () => { try { return besideOf(wasm, at); } catch { return null; } };
    const which = JSON.stringify([wasm.documentGeneration, at.section, at.paragraph, at.path, at.control]);
    const near = held?.which === which && dragged() ? held.near : beside()?.near, done = change();
    held = null;
    const now = at.goes || (!near?.size && !dragged()) ? null : beside(), left = [...near ?? []].filter((one) => !now?.still.has(one));
    if (!left.length) {
      if (now && dragged()) held = { which, near: now.near };
      return done;
    }
    wasm.runInBatch(() => {
      for (const one of left) try {
        if (at.path) wasm.insertTextInCellByPath(at.section, at.paragraph, JSON.stringify([...at.path.slice(0, -1), { ...at.path.at(-1), cellParaIndex: one }]), 0, "");
        else wasm.insertText(at.section, one, 0, "");
      } catch { /* Not there any more: nothing to lay. */ }
    });
    return done;
  };
  const readyWords = (wasm) => {
    const each = (name, where) => { const own = wasm[name]; wasm[name] = (...given) => leaving(wasm, where(...given), () => own.apply(wasm, given)); };
    for (const kind of ["Picture", "Shape"]) for (const goes of [false, true]) {
      each(goes ? `delete${kind}Control` : `set${kind}Properties`, (section, paragraph, control) =>
        ({ section, paragraph, control, goes, read: () => wasm[`get${kind}Properties`](section, paragraph, control) }));
      each(goes ? `deleteCell${kind}ControlByPath` : `setCell${kind}PropertiesByPath`, (section, paragraph, path, control) =>
        ({ section, paragraph, path, control, goes, read: () => wasm[`getCell${kind}PropertiesByPath`](section, paragraph, path, control) }));
    }
    // Dropped on another page.
    each("relocateFloatingPicture", (section, paragraph, cell, control) => {
      const path = JSON.parse(cell || "[]"), at = { section, paragraph, control, goes: true };
      return path.length > 0 ? { ...at, path, read: () => wasm.getCellPicturePropertiesByPath(section, paragraph, path, control) }
        : { ...at, read: () => wasm.getPictureProperties(section, paragraph, control) };
    });
  };
  // --- the right button ---

  const isSame = (one, other) => ["type", "sec", "ppi", "ci"].every((key) => one[key] === other[key])
    && JSON.stringify([one.cellPath, one.headerFooter]) === JSON.stringify([other.cellPath, other.headerFooter]);
  window.addEventListener("contextmenu", ({ target, clientX, clientY }) => {
    const input = services()?.getInputHandler?.();
    if (!input?.active || input.isFormMode?.() || !input.container.contains(target)) return;
    const { cursor } = input, { pageIdx, pageX, pageY } = input.pagePointFromClientPoint(clientX, clientY) ?? {};
    if (pageIdx === undefined) return;
    let hit = {};
    try { hit = services().wasm.hitTest(pageIdx, pageX, pageY); } catch { /* No words there: only what is drawn. */ }
    const box = hit.isTextBox ? { sec: hit.sectionIndex, ppi: hit.parentParaIndex, ci: hit.controlIndex, type: "shape" } : null;
    const isEdge = box && input.isShapeBorderClickByRef(pageX, pageY, box.sec, box.ppi, box.ci);
    // As far round a shape as the left button takes it by; within a text box are words.
    const outer = () => { const near = input.findShapeByOuterClick(pageX, pageY, hit.sectionIndex, hit.paragraphIndex); return near && { sec: near.sec, ppi: near.ppi, ci: near.ci, type: "shape" }; };
    const at = input.findPictureAtClick(pageIdx, pageX, pageY) ?? (box ? isEdge && box : outer());
    const pressed = at && !(at.type === "shape" && box && !isEdge) ? at : null;
    const chosen = cursor.isInPictureObjectSelection() ? cursor.getSelectedPictureRefs() : [];
    if (pressed && chosen.some((one) => isSame(pressed, one))) return;
    if (chosen.length) input.exitPictureObjectSelectionIfNeeded();
    if (!pressed) return;
    const { sec, ppi, ci, type, cellIdx, cellParaIdx, headerFooter, outerTableControlIdx, cellPath, noteRef, missing } = pressed;
    cursor.clearSelection();
    cursor.enterPictureObjectSelectionDirect(sec, ppi, ci, type, cellIdx, cellParaIdx, headerFooter, outerTableControlIdx, cellPath, noteRef, missing, pageIdx);
    input.caret.hide();
    input.selectionRenderer.clear();
    input.renderPictureObjectSelection();
    services().eventBus.emit("picture-object-selection-changed", true);
    input.textarea.focus();
  }, true);

  /** Whether what is picked is in a header or a footer. */
  const isOutOfTheText = () => {
    const { cursor } = services()?.getInputHandler?.() ?? {};
    return Boolean(cursor?.isInPictureObjectSelection()) && cursor.getSelectedPictureRefs().some(({ headerFooter }) => headerFooter);
  };
  for (const kind of ["cut", "copy"]) window.addEventListener(kind, (event) => {
    if (event.target !== services()?.getInputHandler?.()?.textarea || !isOutOfTheText()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  const ready = () => {
    const { wasm } = services() ?? {}, registry = window.rhwpStudio?.automation?.options?.registry;
    if (!wasm || !registry) return false;
    readyWords(wasm);
    const properties = registry.get("format:object-properties"), ofPicture = registry.get("insert:picture-props"), ofAny = properties.execute;
    properties.execute = (now, given) => (now.getInputHandler()?.isInPictureObjectSelection() ? ofPicture.execute(now, given) : ofAny.call(properties, now, given));
    for (const id of ["edit:delete", "edit:cut", "edit:copy", "insert:picture-delete"]) {
      const command = registry.get(id), may = command.canExecute;
      command.canExecute = (here) => (!may || may(here)) && !isOutOfTheText();
    }
    const order = wasm.changeShapeZOrder;
    wasm.changeShapeZOrder = (...given) => { const said = order.apply(wasm, given); return said.ok ? { moves: [], ...said } : said; };
    for (const [write, read] of Object.entries(ways)) {
      const own = wasm[write];
      wasm[write] = (...at) => own.apply(wasm, set ? [...at.slice(0, -1), asTyped(wasm[read](...at.slice(0, -1)), at.at(-1))] : at);
    }
    return true;
  };
  const coming = setInterval(() => ready() && clearInterval(coming), 200);

  // --- a photo let go over the page ---

  const upright = new WeakSet();
  window.addEventListener("drop", (event) => {
    const files = [...event.dataTransfer?.files ?? []], { target, clientX, clientY } = event;
    if (upright.has(event) || !files.some(({ type }) => type === "image/jpeg")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void Promise.all(files.map(leafenUpright.picture)).then((pictures) => {
      const dataTransfer = new DataTransfer();
      for (const picture of pictures) dataTransfer.items.add(picture);
      const again = new DragEvent("drop", { bubbles: true, cancelable: true, clientX, clientY, dataTransfer });
      upright.add(again);
      target.dispatchEvent(again);
    });
  }, true);
})();
