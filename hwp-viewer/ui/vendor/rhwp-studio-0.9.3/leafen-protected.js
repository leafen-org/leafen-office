// A script of rhwp-studio's page (the build puts it there as leafen-protected.js, after the bridge): a cell that is
// protected keeps its words.
//
// The studio chooses such a cell whole where it is pressed, and does nothing more for it. Gone into by Tab or by an arrow,
// it was typed in as any other; and pressed, it still took what came with an input method or by a paste, and Replace All
// went through it. Now nothing goes in or out of it, whichever way it comes. The caret goes through it as before, its words
// are chosen and copied, and Delete still empties the cells beside it that are chosen with it (studio-cells.js).
//
// A key that does nothing says nothing of why: the page is told each time ({ leafenStudio: "protected" }), and says it once
// while that stands there.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  const say = () => {
    try { window.parent.postMessage({ leafenStudio: "protected" }, "*"); } catch { /* the page is gone */ }
  };

  /** Whether a place is in a protected cell, or in a table or a box that stands in one. */
  const isHeld = (wasm, { sectionIndex: section, parentParaIndex: parent, cellPath, controlIndex, cellIndex, cellParaIndex }) => {
    if (parent === undefined) return false;
    const path = cellPath?.length ? cellPath : [{ controlIndex, cellIndex, cellParaIndex }];
    return path.some((step, n) => {
      // A text box is asked after as a cell is, and has no such thing to tell.
      try {
        const cell = n ? wasm.getCellPropertiesByPath(section, parent, JSON.stringify(path.slice(0, n + 1)), step.cellIndex)
          : wasm.getCellProperties(section, parent, step.controlIndex, step.cellIndex);
        return cell.cellProtect === true;
      } catch {
        return false;
      }
    });
  };
  // Words chosen are dragged by a script of their own (studio-drags.js), out of none and into none.
  window.leafenIsHeld = isHeld;
  // A form is filled in by its own rules, and in a header or a note the caret of the text stands where it was left.
  const isElsewhere = (input) => input.isFormMode?.() || input.cursor.isInHeaderFooter() || input.cursor.isInFootnote();
  /** Whether words put in or taken out now would be a protected cell's: at the caret, or at either end of what is chosen. */
  const isShut = (input) => {
    if (isElsewhere(input)) return false;
    const chosen = input.cursor.getSelectionOrdered();
    return (chosen ? [chosen.start, chosen.end] : [input.cursor.getPosition()]).some((place) => isHeld(input.wasm, place));
  };
  /** Whether all the cells chosen are protected, so that nothing of them can go. */
  const areAllShut = ({ cursor, wasm }) => {
    const table = cursor.getCellTableContext(), chosen = cursor.getResolvedCellSelection();
    if (!table || !chosen?.cellIndices.length) return false;
    const path = table.cellPath?.length ? table.cellPath : [{ controlIndex: table.ci, cellParaIndex: 0 }];
    return chosen.cellIndices.every((cellIndex) => isHeld(wasm, {
      sectionIndex: table.sec, parentParaIndex: table.ppi, cellPath: [...path.slice(0, -1), { ...path.at(-1), cellIndex }],
    }));
  };

  /** What the studio does that changes the words where the caret is. */
  const changesWords = new Set([
    "insertText", "insertTab", "insertLineBreak", "deleteText", "deleteSelection", "splitParagraph", "splitParagraphInCell",
    "mergeParagraph", "mergeParagraphInCell", "mergeNextParagraph", "mergeNextParagraphInCell",
    "pasteInternal", "pasteControl", "pasteHtml", "pasteHwpJson", "pasteImage", "pasteTableCellsTransposed", "replaceText", "changeCase",
    "insertPicture", "insertEquation", "insertField", "insertNewNumber", "insertFootnote", "insertEndnote", "createTable", "tableFormula",
    "cellNumberFormat", "editHyperlink", "pageBreak", "columnBreak",
  ]);
  /** Whether an answer of a block's calculation goes into a protected cell: what is to write them is asked where, and writes nothing. */
  const answersShut = (wasm, write) => {
    const answers = [];
    write({ evaluateTableFormula: (...at) => (answers.push(at), '{"ok":true}') });
    if (!answers.length) return false;
    const [section, parent, control] = answers[0], places = new Set(answers.map(([, , , row, col]) => `${row},${col}`));
    return Array.from({ length: wasm.getTableDimensions(section, parent, control).cellCount }).some((_, cell) => {
      const { row, col } = wasm.getCellInfo(section, parent, control, cell);
      return places.has(`${row},${col}`) && isHeld(wasm, { sectionIndex: section, parentParaIndex: parent, controlIndex: control, cellIndex: cell });
    });
  };
  /** The letter that stands for one of a protected cell's while all are replaced: no document has it. */
  const stand = "\u{10FFFC}";
  /** Replaces all but what is in protected cells: a letter of each found there is another meanwhile, so that it isn't found. */
  const sparing = (wasm, replaceAll) => (query, words, isCased) => {
    const held = wasm.searchAllText(query, isCased, true).flatMap(({ sec, charOffset, cellContext: cell, cellPath, equationControl }) => {
      const own = cell && { controlIndex: cell.ctrlIdx, cellIndex: cell.cellIdx, cellParaIndex: cell.cellPara };
      const place = own && { sectionIndex: sec, parentParaIndex: cell.parentPara, cellPath: cellPath?.length > 1 ? cellPath : [own] };
      return place && equationControl === undefined && isHeld(wasm, place) ? [{ ...place, at: charOffset }] : [];
    });
    if (!held.length || wasm.searchAllText(stand, true, true).length) return replaceAll(query, words, isCased);
    // One letter in the place of another, with its looks: put in after it, and then it goes.
    const letters = held.map(({ sectionIndex, parentParaIndex, cellPath, at }) => {
      const where = [sectionIndex, parentParaIndex, JSON.stringify(cellPath)];
      return { letter: wasm.doc.getTextInCellByPath(...where, at, 1), put: (letter) => {
        wasm.insertTextInCellByPath(...where, at + 1, letter);
        wasm.deleteTextInCellByPath(...where, at, 1);
      } };
    });
    wasm.runInBatch(() => letters.forEach(({ put }) => put(stand)));
    const done = replaceAll(query, words, isCased);
    wasm.runInBatch(() => letters.forEach(({ letter, put }) => put(letter)));
    say();
    return done;
  };

  const dressed = new WeakSet();
  /** The studio asks each time whether words may go where they are to: of a protected cell it is told no. */
  const dress = () => {
    const input = services()?.getInputHandler();
    if (!input || dressed.has(input)) return;
    dressed.add(input);
    const refused = () => (say(), true);
    for (const name of ["canInsertTextInFormMode", "canDeleteTextInFormMode"]) {
      const may = input[name].bind(input);
      input[name] = (place, ...rest) => may(place, ...rest) && !(!isElsewhere(input) && isHeld(input.wasm, place) && refused());
    }
    const mayDelete = input.canDeleteSelectionInFormMode.bind(input);
    input.canDeleteSelectionInFormMode = () => mayDelete() && !(isShut(input) && refused());
    // A picture let go of over the page goes where that is, wherever the caret stands.
    let isAimed = false;
    const execute = input.executeOperation;
    input.executeOperation = (asked) => {
      const name = asked.kind === "command" ? asked.command.type : asked.kind === "snapshot" ? asked.operationType : "";
      const isRefused = name === "tableBlockCalc" ? answersShut(input.wasm, asked.operation) : !isAimed && changesWords.has(name) && isShut(input);
      return isRefused && refused() ? undefined : execute.call(input, asked);
    };
    const drop = input.insertDroppedImageAtClientPoint.bind(input);
    input.insertDroppedImageAtClientPoint = (...given) => {
      const place = input.hitTestFromClientPoint(...given.slice(-2));
      // Said here, and so not by the studio as a picture that failed.
      if (place && isHeld(input.wasm, place) && refused()) return { ok: true };
      isAimed = true;
      try { return drop(...given); } finally { isAimed = false; }
    };
    const { wasm } = input;
    wasm.replaceAll = sparing(wasm, wasm.replaceAll.bind(wasm));
  };
  for (const kind of ["mousedown", "keydown", "focusin", "drop"]) window.addEventListener(kind, dress, true);

  const stop = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    say();
  };
  /** The input, where an event comes to where it types and what is picked there is no picture or table. */
  const typedIn = ({ target }) => {
    const input = services()?.getInputHandler();
    return !input || target !== input.textarea || input.cursor.isInPictureObjectSelection() || input.cursor.isInTableObjectSelection() ? null : input;
  };
  window.addEventListener("keydown", (event) => {
    const { key, ctrlKey, metaKey, altKey } = event, takesOut = key === "Backspace" || key === "Delete";
    if (!takesOut && key !== "Enter" && ([...key].length > 1 || ctrlKey || metaKey || altKey)) return;
    const input = typedIn(event);
    if (!input) return;
    // Pressed, the cell is chosen, and the studio keeps the keys from it and has some of its own for it.
    if (!input.cursor.isInCellSelectionMode()) isShut(input) && stop(event);
    else if (areAllShut(input) && (takesOut || input.cursor.isProtectedCellSelectionMode())) say();
  }, true);
  window.addEventListener("cut", (event) => {
    const input = typedIn(event);
    if (input && (input.cursor.isInCellSelectionMode() ? areAllShut(input) : input.cursor.hasSelection() && isShut(input))) stop(event);
  }, true);
  window.addEventListener("paste", (event) => {
    const input = typedIn(event);
    if (input && isShut(input)) stop(event);
  }, true);
})();
