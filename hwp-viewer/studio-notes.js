// A script of rhwp-studio's page (the build puts it there as leafen-notes.js, after what presses choose): the words chosen
// in a footnote are what is changed there.
//
// The studio draws a choice of a note's words and asks after it nowhere else. Delete took the letter by the caret and left
// what was chosen, letters typed went in beside it, a copy had nothing; a paste went into the text, where the caret had
// been before the note, and Select All chose the whole text, which a cut then took out. In a header it does each of these
// with what is chosen, and so it is done here, a choice taken out being one change to undo.
//
// Nor did it let go of where a press began: the letters typed after it, and the caret's own way by the arrows, became a
// choice nobody made. It is let go of as the button is, and the arrows choose with Shift alone.
//
// And the engine tells of a press in a note the place after the one it draws the caret at there, so that what was chosen
// was a letter off what the mouse went over. It is asked where the caret stands at both, and the nearer is the one pressed.
// A press in another note of the page moved the caret about in the one it was in, whose words were then the ones changed:
// it leaves that one first, as a press in the text does.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  /** The input the caret is in a note of, for what came to where it types; nothing anywhere else. */
  const inNote = ({ target }) => {
    const input = services()?.getInputHandler();
    return input?.cursor.isInFootnote() && target === input.textarea ? input : null;
  };

  const noteOf = ({ cursor }) => ({
    sectionIdx: cursor.fnSectionIdx, paraIdx: cursor.fnParaIdx, controlIdx: cursor.fnControlIdx, footnoteIndex: cursor.fnFootnoteIndex, pageNum: cursor.fnPageNum,
  });
  const caretOf = ({ cursor }) => ({ fnParaIdx: cursor.fnInnerParaIdx, charOffset: cursor.fnCharOffset });
  /** A note's paragraphs, each by its letters. */
  const lettersOf = ({ cursor, wasm }) => wasm.getFootnoteInfo(cursor.fnSectionIdx, cursor.fnParaIdx, cursor.fnControlIdx).texts.map((text) => [...text]);
  /** Where a note's words begin. Its number is a place in the first paragraph, a space as the engine tells it, with a space after it: without that place the number is gone. */
  const firstOf = ([first]) => ({ fnParaIdx: 0, charOffset: first[0] !== " " ? 0 : first[1] === " " ? 2 : 1 });

  const order = ({ cursor }, one, other) => cursor.constructor.compareFootnotePositions(one, other);
  /** What is chosen of a note, from its first place to its last; null where only the caret is. */
  const chosenIn = (input) => {
    const chosen = input.cursor.isInFootnote() ? input.cursor.getFootnoteSelectionOrdered() : null;
    return chosen && order(input, chosen.start, chosen.end) ? chosen : null;
  };
  /** The words of what is chosen, the note's number left out. */
  const wordsIn = (input, { start, end }) => {
    const first = firstOf(lettersOf(input)), later = (place) => (order(input, place, first) < 0 ? first : place);
    return { start: later(start), end: later(end) };
  };
  const choose = ({ cursor }, from, to) => {
    cursor.clearSelection();
    cursor.setFnCursorPosition(from.fnParaIdx, from.charOffset);
    cursor.setFnAnchor();
    cursor.setFnCursorPosition(to.fnParaIdx, to.charOffset);
  };

  /** Puts words in place of what is chosen, or where the caret is, a paragraph for each line. */
  const replace = (input, words) => {
    const chosen = chosenIn(input), at = input.cursor.getPosition(), caret = caretOf(input), note = noteOf(input);
    const { start, end } = chosen ? wordsIn(input, chosen) : { start: caret, end: caret };
    const place = [note.sectionIdx, note.paraIdx, note.controlIdx], letters = lettersOf(input);
    const context = ({ fnParaIdx, charOffset }) => ({ mode: "footnote", ...note, innerParaIdx: fnParaIdx, charOffset });
    input.cursor.clearSelection();
    let now = start;
    if (words || order(input, start, end)) input.executeOperation({
      kind: "snapshot",
      operationType: "replaceInFootnote",
      editContext: context(caret),
      editContextAfter: () => context(now),
      selectionBefore: chosen && { mode: "footnote", ...chosen },
      operation: (wasm) => {
        wasm.runInBatch(() => {
          for (let para = start.fnParaIdx; para <= end.fnParaIdx; para += 1) {
            const from = para === start.fnParaIdx ? start.charOffset : 0, to = para === end.fnParaIdx ? end.charOffset : letters[para].length;
            if (to > from) wasm.deleteTextInFootnote(...place, para, from, to - from);
          }
          for (let para = start.fnParaIdx; para < end.fnParaIdx; para += 1) wasm.mergeParagraphInFootnote(...place, start.fnParaIdx + 1);
          words.split(/\r\n?|\n/u).forEach((line, n) => {
            if (n) now = { fnParaIdx: wasm.splitParagraphInFootnote(...place, now.fnParaIdx, now.charOffset).fnParaIndex, charOffset: 0 };
            if (line) now = { ...now, charOffset: wasm.insertTextInFootnote(...place, now.fnParaIdx, now.charOffset, line).charOffset };
          });
        });
        return at;
      },
    });
    else input.cursor.setFnCursorPosition(now.fnParaIdx, now.charOffset);
    input.updateCaret();
  };

  const stop = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener("keydown", (event) => {
    const input = event.isComposing || event.keyCode === 229 ? null : inNote(event);
    if (!input) return;
    const { cursor } = input, chosen = chosenIn(input), { key } = event;
    // The studio's Delete, by its own key too (Ctrl+E).
    if (chosen && (["Backspace", "Delete"].includes(key) || (event.ctrlKey && event.code === "KeyE"))) {
      stop(event);
      replace(input, "");
    } else if (key === "Enter" && chosen) replace(input, "");
    else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) {
      const back = ["ArrowLeft", "Home"].includes(key), byOne = key.startsWith("Arrow");
      if (event.shiftKey) cursor.setFnAnchor();
      else cursor.clearSelection();
      // Shift with Home and End is one of the studio's own there, as the arrows are.
      if (event.shiftKey || !byOne || !chosen) return;
      stop(event);
      const { fnParaIdx, charOffset } = back ? chosen.start : chosen.end;
      cursor.setFnCursorPosition(fnParaIdx, charOffset);
      input.updateCaret();
    }
  }, true);
  // Letters typed go in once what is chosen is out; those put together ask for that themselves (deleteSelection, below).
  window.addEventListener("input", (event) => {
    const input = inNote(event);
    if (input && !input.isComposing && input.textarea.value && chosenIn(input)) replace(input, "");
  }, true);
  for (const kind of ["copy", "cut"]) window.addEventListener(kind, (event) => {
    const input = inNote(event), chosen = input && chosenIn(input);
    if (!chosen || !event.clipboardData) return;
    const { start, end } = wordsIn(input, chosen);
    const lines = lettersOf(input).slice(start.fnParaIdx, end.fnParaIdx + 1)
      .map((letters, n) => letters.slice(n ? 0 : start.charOffset, start.fnParaIdx + n === end.fnParaIdx ? end.charOffset : undefined).join(""));
    const words = lines.join("\n");
    if (words) {
      event.clipboardData.setData("text/plain", words);
      event.clipboardData.setData("text/html", lines.map((line) => Object.assign(document.createElement("p"), { textContent: line }).outerHTML).join(""));
    }
    stop(event);
    if (words && kind === "cut") replace(input, "");
  }, true);
  // Its words alone, as a header takes them; a picture goes in as the studio puts it there.
  window.addEventListener("paste", (event) => {
    const input = inNote(event), words = input && event.clipboardData?.getData("text/plain");
    if (!words) return;
    stop(event);
    replace(input, words);
  }, true);
  window.addEventListener("mousedown", ({ button, target, clientX, clientY }) => {
    const input = services()?.getInputHandler();
    if (button || !input?.cursor.isInFootnote() || !input.container.contains(target)) return;
    const point = input.pagePointFromClientPoint(clientX, clientY), told = point && input.wasm.hitTestInFootnote(point.pageIdx, point.pageX, point.pageY);
    if (!told?.hit || (told.footnoteIndex === input.cursor.fnFootnoteIndex && point.pageIdx === input.cursor.fnPageNum)) return;
    input.exitFootnoteModeForBodyNavigation();
  }, true);
  // The studio's own hands have let go by the time it comes here.
  window.addEventListener("mouseup", () => {
    const input = services()?.getInputHandler();
    if (input?.cursor.isInFootnote() && !chosenIn(input)) input.cursor.clearSelection();
  });

  const aim = (wasm) => {
    const ask = wasm.hitTestInFootnote.bind(wasm);
    wasm.hitTestInFootnote = (page, x, y) => {
      const told = ask(page, x, y), { footnoteIndex, fnParaIndex, charOffset } = told;
      if (!told.hit || !charOffset) return told;
      const [before, there] = [charOffset - 1, charOffset].map((at) => {
        const caret = wasm.getCursorRectInFootnote(page, footnoteIndex, fnParaIndex, at);
        // The one on the line pressed, then the nearer on it; past the last letter it tells of a place there isn't, drawn where the last one is.
        return caret ? Math.max(caret.y - y, 0, y - caret.y - caret.height) * 1e4 + Math.abs(caret.x - x) : Infinity;
      });
      return before <= there ? { ...told, charOffset: charOffset - 1 } : told;
    };
  };

  const dress = (input) => {
    const { deleteSelection: remove, handleSelectAll: all, restoreSelectionAfterUndo: undone, restoreSelectionAfterRedo: redone } = input;
    input.deleteSelection = (how) => (input.cursor.isInFootnote() ? void (chosenIn(input) && replace(input, "")) : remove.call(input, how));
    input.handleSelectAll = () => {
      if (!input.cursor.isInFootnote()) return all.call(input);
      const letters = lettersOf(input);
      choose(input, firstOf(letters), { fnParaIdx: letters.length - 1, charOffset: letters.at(-1).length });
      input.updateCaret();
    };
    input.restoreSelectionAfterUndo = (done) => {
      undone.call(input, done);
      const before = done?.selectionBefore?.();
      if (before?.mode === "footnote") choose(input, before.start, before.end);
    };
    input.restoreSelectionAfterRedo = (done) => {
      if (input.cursor.isInFootnote()) input.cursor.clearSelection();
      redone.call(input, done);
    };
  };
  const ready = () => {
    const input = services()?.getInputHandler(), registry = window.rhwpStudio?.automation?.options?.registry;
    if (!input || !registry) return false;
    // They said there was nothing chosen in a note, nor in a header.
    for (const id of ["edit:copy", "edit:cut", "edit:delete"]) {
      const command = registry.get(id), may = command.canExecute;
      command.canExecute = (here) => may(here) || Boolean(here.hasDocument && !here.isFormMode && (chosenIn(input) || input.getNonEmptyHeaderFooterSelection()));
    }
    dress(input);
    aim(input.wasm);
    return true;
  };
  const coming = setInterval(() => ready() && clearInterval(coming), 200);
})();
