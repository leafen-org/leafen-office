// A script of rhwp-studio's page (the build puts it there as leafen-drags.js, after the bridge): words chosen, dragged
// elsewhere in the document with the mouse.
//
// The studio took the press on them for one more press, and what was dragged over was chosen in their stead: the words went
// nowhere. So a press on what is chosen is kept from it while the button is down. Dragged, it moves the words, in the text,
// a table's cells and text boxes, as a cut and a paste there would: where they would go stands a caret, and let go of they
// are there, still chosen, in one step to undo. Not moved, the studio has the press as it is let go of, and the caret goes
// where it was. In a header, a footer or a note the engine can put no words with their looks, and they stay as they were. So do
// words with a picture, a box or a table among them where the engine, asked to take them out, would leave that behind.
//
// What was copied before is still what is pasted after: the computer's clipboard isn't touched, and the engine's own, which
// the words go through, has back what it held.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  /** How far the mouse goes, in the page's points, before a press is a drag. */
  const still = 5;
  const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

  /** Where a place is, from the text down through the tables and boxes it is in. */
  const pathOf = ({ parentParaIndex, cellPath, controlIndex, cellIndex, cellParaIndex }) =>
    (parentParaIndex === undefined ? [] : cellPath?.length ? cellPath : [{ controlIndex, cellIndex, cellParaIndex }]);
  const order = (input, one, other) => input.cursor.constructor.comparePositions(one, other);
  const choose = ({ cursor }, { start, end }) => {
    cursor.clearSelection();
    cursor.moveTo(start);
    cursor.setAnchor();
    cursor.moveTo(end);
    cursor.resetPreferredX();
  };
  /** The words chosen that can be moved. */
  const chosenIn = (input) => {
    const { cursor } = input;
    if (input.isFormMode() || cursor.isInHeaderFooter() || cursor.isInFootnote() || cursor.isInCellSelectionMode() || cursor.isInPictureObjectSelection() || cursor.isInTableObjectSelection()) return null;
    const words = cursor.getSelectionOrdered();
    return words && words.start.sectionIndex === words.end.sectionIndex && order(input, words.start, words.end) < 0 && ![words.start, words.end].some((place) => isShut(input, place)) ? words : null;
  };
  /** Whether it is in a protected cell, as what keeps those (studio-protected.js) judges it. */
  const isShut = ({ wasm }, place) => window.leafenIsHeld(wasm, place);
  const isAmong = (input, { start, end }, place) => place.sectionIndex === start.sectionIndex && order(input, start, place) <= 0 && order(input, place, end) <= 0;
  /** Whether a press is on what is chosen, as that is shown, and not on something else there. */
  const isOn = (input, words, { clientX, clientY }) => {
    const shown = [...input.selectionRenderer.layer.children].some((one) => {
      const { left, top, right, bottom } = one.getBoundingClientRect();
      return clientX >= left && clientX < right && clientY >= top && clientY < bottom;
    });
    // Over a picture, a table's line or what is just being drawn the studio shows another hand than over words; over a text box's words its box's.
    const { cursor } = input.container.style, hit = shown && words.start.isTextBox && ["pointer", "move"].includes(cursor) ? input.hitTestFromClientPoint(clientX, clientY) : null;
    return shown && (["", "default", "text"].includes(cursor) || Boolean(hit?.isTextBox && isAmong(input, words, hit)));
  };

  /** Where words let go of at a point would go, and the caret there: nowhere among themselves, off the paper or in a cell that is shut. */
  const placeAt = (input, words, { clientX, clientY }) => {
    const { container, wasm } = input, { left, top } = container.getBoundingClientRect();
    if (clientX < left || clientY < top || clientX >= left + container.clientWidth || clientY >= top + container.clientHeight) return null;
    const { pageIdx, pageX, pageY } = input.pagePointFromClientPoint(clientX, clientY) ?? {}, page = wasm.getPageInfo(pageIdx ?? 0);
    if (pageIdx === undefined || pageX < 0 || pageY < 0 || pageX > page.width || pageY > page.height) return null;
    const { cursorRect, ...place } = input.hitTestFromClientPoint(clientX, clientY) ?? {};
    if (!cursorRect || place.paragraphIndex >= 0xffffff00 || isShut(input, place)) return null;
    return isAmong(input, words, place) ? null : { place, caret: cursorRect };
  };

  /** Does what the studio does each as a step of its own, all in the one that goes on. */
  const inOneStep = (input, does) => {
    const own = Object.getOwnPropertyDescriptor(input, "executeOperation");
    input.executeOperation = ({ operation }) => {
      const to = operation(input.wasm);
      if (to) input.cursor.moveTo(to);
    };
    try {
      return does();
    } finally {
      delete input.executeOperation;
      if (own) Object.defineProperty(input, "executeOperation", own);
    }
  };
  /** Has the engine hold what is chosen; and puts what it holds at a place, and says which words those are there. */
  const hold = (input) => {
    if (!input.onCopy({ preventDefault() {}, clipboardData: new DataTransfer() })) throw new Error("the words chosen aren't copied");
  };
  const putAt = (input, start) => {
    const { cursor } = input;
    cursor.clearSelection();
    cursor.moveTo(start);
    input.onPaste({ preventDefault() {} });
    const end = cursor.getPosition();
    if (!order(input, start, end)) throw new Error("the words aren't put in");
    return { start, end };
  };

  /**
   * What the engine held is held again once `does` is done, which has it hold something else. It tells no one what it holds,
   * so that is put in a paragraph of its own at the text's end, and copied from there after, each in a document given up
   * at once. A picture or a table isn't, nor what can't be: the studio pastes it from the computer's clipboard then.
   */
  const heldAgain = (input, does) => {
    const { cursor, wasm } = input, token = input.rhwpClipboardToken, kept = [];
    const keep = () => (kept.push(wasm.saveSnapshot()), kept.at(-1));
    const isAgain = (one) => wasm.restoreSnapshot(one);
    let words = null, apart = null;
    try {
      if (wasm.hasInternalClipboard() && !wasm.clipboardHasControl()) {
        const now = keep(), section = cursor.getPosition().sectionIndex, last = wasm.getParagraphCount(section) - 1;
        try {
          wasm.splitParagraph(section, last, wasm.getLogicalLength(section, last));
          words = putAt(input, { sectionIndex: section, paragraphIndex: last + 1, charOffset: 0 });
          apart = keep();
        } catch {
          apart = null;
        } finally {
          isAgain(now);
        }
      }
      does();
      wasm.doc.clearClipboard();
      input.rhwpClipboardToken = null;
      if (apart === null) return;
      const now = keep();
      try {
        isAgain(apart);
        choose(input, words);
        hold(input);
        input.rhwpClipboardToken = token;
      } catch {
        // Pasted from the computer's clipboard.
      } finally {
        isAgain(now);
      }
    } finally {
      for (const one of kept) wasm.discardSnapshot(one);
    }
  };

  /** A place that comes after words, once those are taken out. */
  const without = ({ start, end }, place) => {
    const [from, to, path] = [start, end, place].map(pathOf), level = from.length - 1, { charOffset } = place;
    const moves = (para, first, last) => ({ para: para - last + first, charOffset: path.length === from.length && para === last ? charOffset - end.charOffset + start.charOffset : charOffset });
    if (place.sectionIndex !== start.sectionIndex) return place;
    if (level < 0) {
      const own = path.length ? "parentParaIndex" : "paragraphIndex", { para, charOffset } = moves(place[own], start.paragraphIndex, end.paragraphIndex);
      return { ...place, [own]: para, charOffset };
    }
    const same = place.parentParaIndex === start.parentParaIndex && path.length > level
      && from.every(({ controlIndex, cellIndex, cellParaIndex }, n) => path[n].controlIndex === controlIndex && path[n].cellIndex === cellIndex && (n === level || path[n].cellParaIndex === cellParaIndex));
    if (!same) return place;
    const { para, charOffset: at } = moves(path[level].cellParaIndex, from[level].cellParaIndex, to[level].cellParaIndex);
    const cellPath = path.map((step, n) => (n === level ? { ...step, cellParaIndex: para } : step));
    return { ...place, charOffset: at, ...(place.cellPath?.length ? { cellPath } : {}), ...(path.length === from.length ? { cellParaIndex: para } : {}) };
  };

  /** Moves words to a place, in one step to undo, and chooses them there. */
  const move = (input, words, place) => {
    // What is taken out or put in moves what comes after it, and what is in a table there: so whichever comes after goes first.
    const deeper = pathOf(place).length - pathOf(words.start).length, last = deeper < 0 || (!deeper && order(input, place, words.start) < 0);
    let moved = null;
    const standing = () => JSON.parse(input.wasm.doc.getControls()).length;
    const takeOut = () => {
      choose(input, words);
      input.deleteSelection({ deferRecord: true });
    };
    const operation = () => {
      const before = standing();
      inOneStep(input, () => heldAgain(input, () => {
        choose(input, words);
        hold(input);
        if (last) takeOut();
        moved = putAt(input, place);
        if (!last) {
          takeOut();
          moved = { start: without(words, moved.start), end: without(words, moved.end) };
        }
      }));
      // The engine leaves some of what stands among words, as a picture beside them, where they are taken out.
      if (standing() !== before) throw new Error("what stands among the words would not go with them");
      input.cursor.clearSelection();
      return moved.end;
    };
    try {
      input.executeOperation({ kind: "snapshot", operationType: "moveText", selectionBefore: { ...words, blockPhase: input.cursor.blockSelectionPhase() }, operation });
    } catch (error) {
      // The document is as it was.
      moved = words;
      console.warn("[leafen] the words stay where they are:", error);
    }
    choose(input, moved);
    input.updateCaret();
    input.focusTextarea();
  };

  /** The press that is on what is chosen: the words, what came of it, where the mouse is, and once it is a drag the caret shown and the place that is at. */
  let press = null;
  const ended = () => {
    const { input, caret, cursor } = press;
    press = null;
    caret?.remove();
    if (cursor !== undefined) input.container.style.cursor = cursor;
  };
  /** The studio has the press as it came. */
  const letGo = () => {
    const { came } = press;
    ended();
    // Not moved, it is at one place, whatever the hand that shook did: over a letter it would have chosen that.
    const [{ clientX, clientY, screenX, screenY }] = came;
    for (const event of came) {
      const init = {};
      for (const name in event) init[name] = event[name];
      event.target.dispatchEvent(new MouseEvent(event.type, { ...init, clientX, clientY, screenX, screenY }));
    }
  };
  const follow = () => {
    const { input, words, at } = press, to = placeAt(input, words, at), sheet = input.container.querySelector("#scroll-content");
    press.to = to?.place ?? null;
    if (!to) return void (press.caret &&= void press.caret.remove());
    const { pageIndex, x, y, height } = to.caret, zoom = input.viewportManager.getZoom(), { virtualScroll } = input;
    press.caret ??= sheet.appendChild(Object.assign(document.createElement("div"), { ariaHidden: "true" }));
    // Seen on a page of any colour.
    Object.assign(press.caret.style, { position: "absolute", inset: "0 auto auto 0", zIndex: "7", width: "2px", height: `${height * zoom}px`, background: "#000", outline: "1px solid #fff", pointerEvents: "none",
      transform: `translate(${Math.round(virtualScroll.getPageLeftResolved(pageIndex, sheet.clientWidth) + x * zoom) - 1}px, ${virtualScroll.getPageOffset(pageIndex) + y * zoom}px)` });
  };
  /** Near the view's top or foot, or past them, the document scrolls, as it does while words are being chosen. */
  const scrolls = (one) => {
    if (press !== one) return;
    const { input, at: { clientX, clientY } } = one, { container } = input, from = container.scrollTop;
    input.dragLastClientX = clientX;
    input.dragLastClientY = clientY;
    container.scrollTop += input.getTextSelectionDragScrollDeltaY();
    if (container.scrollTop !== from) follow();
    requestAnimationFrame(() => scrolls(one));
  };
  const drags = () => {
    const { container } = press.input;
    press.drags = true;
    press.cursor = container.style.cursor;
    container.style.cursor = "default";
    // What closes as something else is pressed hears of a press all the same.
    document.body.dispatchEvent(new MouseEvent("mousedown", press.came[0]));
    follow();
    scrolls(press);
  };

  const on = (kind, heard) => window.addEventListener(kind, (event) => event.isTrusted && heard(event), true);
  const stops = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  on("mousedown", (event) => {
    if (press) press.drags ? ended() : letGo();
    const input = services()?.getInputHandler(), { button, detail, shiftKey, ctrlKey, metaKey, target } = event;
    if (!input || button || detail > 1 || shiftKey || ctrlKey || metaKey || !input.container.contains(target)) return;
    const words = chosenIn(input);
    if (!words || !isOn(input, words, event)) return;
    stops(event);
    press = { input, words, came: [event], at: event };
  });
  on("mousemove", (event) => {
    if (!press) return;
    stops(event);
    press.at = event;
    const [{ clientX, clientY }] = press.came;
    if (press.drags) follow();
    else if (Math.hypot(event.clientX - clientX, event.clientY - clientY) > still) drags();
  });
  on("mouseup", (event) => {
    if (!press || event.button) return;
    stops(event);
    if (!press.drags) {
      press.came.push(event);
      return letGo();
    }
    press.at = event;
    follow();
    const { input, words, to } = press;
    ended();
    // What is chosen is what was, whatever came meanwhile.
    if (to && JSON.stringify(chosenIn(input)) === JSON.stringify(words)) move(input, words, to);
  });
  on("keydown", (event) => {
    // A key pressed with the button still down, or heard before it is let go of, is of where the press was: kept back till
    // then, it would write over what was chosen before.
    if (press && !press.drags && !modifiers.has(event.key)) return letGo();
    if (event.key !== "Escape" || !press?.drags) return;
    stops(event);
    ended();
  });
  window.addEventListener("blur", () => press && (press.drags ? ended() : letGo()));
})();
