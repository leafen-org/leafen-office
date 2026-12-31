// A script of rhwp-studio's page (the build puts it there as leafen-cells.js, after the bridge): what is done to several
// cells of a table chosen at once, and to a table by its handles, where the studio did nothing or something else.
//
// - Copy and Cut knew of letters chosen, not of cells: the keys left the clipboard as it was, so that what was copied
//   before was pasted, and the menus had them greyed. The cells go on the clipboard as a table, with their words apart
//   by tabs beside it: a paste here, in a sheet or in a document takes a table already.
// - Even heights and widths (H and W, and their lines in the menus) had no doing, though the engine has: the letters
//   were typed over the cells.
// - Cell Properties changed the first cell alone. What is changed in the window goes to every cell chosen, and what is
//   not stays as each cell has it: the window shows a length to a tenth of a millimetre, and wrote that back.
// - A press on one of a table's handles moved the table. It is made larger or smaller by it, and stands where it stood.
// - A protected cell takes no words where it is the one pressed, and was emptied by Delete and Cut where it was chosen with
//   the ones beside it. It stays as it is, and the others are emptied; where all are protected, nothing is done.
// - The words of a text box, which the engine has as a cell with no table, weren't copied or cut, and those pasted there from
//   elsewhere came without their looks: the studio asked for them as of a table's.
// - The blue over the cells chosen stayed where they had been, once they were made taller, or that was undone.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  const inputNow = () => services()?.getInputHandler() ?? null;
  // The engine's lengths: 7200 to the inch, which a page drawn at 100% has 96 pixels of.
  const perMm = 7200 / 25.4, perPoint = 100, perPixel = 75;
  // A cell's least side, as the studio keeps it where a line between cells is dragged.
  const leastSide = 200;

  const isNested = (table) => (table.cellPath?.length ?? 0) > 1;
  /** A table's ways in the engine, one of the page's text and one in a cell of another each having its own. */
  const waysOf = (wasm, { sec, ppi, ci, cellPath }) => {
    const path = JSON.stringify(cellPath);
    return isNested({ cellPath }) ? {
      boxes: () => wasm.getTableCellBboxesByPath(sec, ppi, path),
      cell: (cell) => wasm.getCellPropertiesByPath(sec, ppi, path, cell),
      table: () => wasm.getTablePropertiesByPath(sec, ppi, cellPath),
      resize: (list) => wasm.resizeTableCellsByPath(sec, ppi, path, list),
      html: () => wasm.exportControlHtml(sec, ppi, cellPath[cellPath.length - 1].controlIndex, JSON.stringify(cellPath.slice(0, -1))),
    } : {
      boxes: () => wasm.getTableCellBboxes(sec, ppi, ci),
      cell: (cell) => wasm.getCellProperties(sec, ppi, ci, cell),
      table: () => wasm.getTableProperties(sec, ppi, ci),
      resize: (list) => wasm.resizeTableCells(sec, ppi, ci, list),
      html: () => wasm.exportControlHtml(sec, ppi, ci),
    };
  };
  /** A table's cells, each once: as wide as it says it is, and as tall as it stands, over all the pages it goes on to. A heading's is on each page anew, whole. */
  const measured = (ways) => {
    const cells = new Map();
    for (const { cellIdx, row, col, rowSpan, colSpan, h } of ways.boxes()) {
      const known = cells.get(cellIdx);
      if (known) known.tall += known.isHeader ? 0 : h * perPixel;
      else cells.set(cellIdx, { cellIdx, row, col, rowSpan, colSpan, tall: h * perPixel, ...ways.cell(cellIdx) });
    }
    return [...cells.values()];
  };
  /** The cells chosen as a block and the table they are in: null where none are. */
  const blockIn = (input) => {
    const { cursor } = input;
    const table = cursor.isInCellSelectionMode() ? cursor.getCellTableContext() : null;
    const chosen = table && cursor.getResolvedCellSelection();
    return chosen?.cellIndices.length ? { ...table, ...chosen } : null;
  };
  // Undone, the cells are chosen again as they were.
  const chosenBefore = (input) => ({ mode: "cellBlock", state: input.cursor.captureCellSelection() });

  // --- copied and cut ---

  const uprights = ["top", "middle", "bottom"];
  /** The cells chosen as a table of their own, each as wide and tall as it is, and as words. One taken out of the block (Ctrl and a press) is there, empty. */
  const copiedOf = (wasm, block) => {
    const ways = waysOf(wasm, block), { range } = block;
    const table = new DOMParser().parseFromString(ways.html(), "text/html").querySelector("table");
    const written = [...table.rows].flatMap((row) => [...row.cells]);
    const cells = block.cells.map((cell, index) => ({ ...cell, index })).sort((one, other) => one.row - other.row || one.col - other.col);
    if (written.length !== cells.length) throw new Error("the table was written otherwise than it is");
    const inside = cells.map((cell, at) => ({ ...cell, made: written[at] }))
      .filter(({ row, col }) => row >= range.startRow && row <= range.endRow && col >= range.startCol && col <= range.endCol);
    // The lines a cell chosen begins at: a merged one takes as many of them as it did, not those of the cells left out.
    const linesOf = (side) => [...new Set(inside.map((cell) => cell[side]))].sort((one, other) => one - other);
    const rows = linesOf("row"), columns = linesOf("col"), chosen = new Set(block.cellIndices);
    const spans = (lines, from, count) => lines.filter((line) => line >= from && line < from + count).length;
    const said = [], tall = new Map(measured(ways).map((cell) => [cell.cellIdx, cell.tall]));
    const body = rows.map((row) => {
      const line = document.createElement("tr");
      const words = columns.map(() => "");
      for (const cell of inside.filter((one) => one.row === row)) {
        const { made, index, rowSpan, colSpan } = cell;
        if (!chosen.has(index)) made.replaceChildren();
        made.setAttribute("rowspan", String(spans(rows, row, rowSpan)));
        made.setAttribute("colspan", String(spans(columns, cell.col, colSpan)));
        const { width, verticalAlign } = ways.cell(index), look = (made.getAttribute("style") ?? "").replace(/vertical-align:[^;]*;?/u, "");
        // As words: the studio reads them so, not as a browser would write them. The engine writes every cell's words at its top, wherever they stand.
        made.setAttribute("style", `width:${width / perPoint}pt;height:${(tall.get(index) / perPoint).toFixed(1)}pt;vertical-align:${uprights[verticalAlign] ?? "top"};${look}`);
        words[columns.indexOf(cell.col)] = [...made.children].map(({ textContent }) => textContent.replace(/\s+/gu, " ").trim()).join(" ").trim();
        line.append(made);
      }
      said.push(words.join("\t"));
      return line;
    });
    table.replaceChildren(...body);
    return { text: said.join("\n"), html: `<html><body>\n<!--StartFragment-->\n${table.outerHTML}\n<!--EndFragment-->\n</body></html>` };
  };
  const mayChange = (input) => !input.isFormMode?.() && !input.cursor.isProtectedCellSelectionMode();
  const isFree = (block) => { const { cell } = waysOf(services().wasm, block); return (one) => cell(one).cellProtect !== true; };
  const mayCut = (input, block = blockIn(input)) => Boolean(!input.isFormMode?.() && block?.cellIndices.some(isFree(block)));
  // Chosen from a protected cell on, the studio lets nothing be done to them, as to that cell alone.
  const isHeld = (input) => input.cursor.isProtectedCellSelectionMode() && mayCut(input);
  /** What is in the cells goes, and they stay, chosen. */
  const emptied = (input) => {
    input.clearSelectedCellBlock();
    input.updateCellSelection();
  };
  for (const kind of ["copy", "cut"]) window.addEventListener(kind, (event) => {
    const input = inputNow();
    const block = input && event.clipboardData && event.target === input.textarea ? blockIn(input) : null;
    if (!block) return;
    const { text, html } = copiedOf(services().wasm, block);
    event.preventDefault();
    event.stopImmediatePropagation();
    if (kind === "cut" && !mayCut(input, block)) return;
    event.clipboardData.setData("text/plain", text);
    event.clipboardData.setData("text/html", html);
    if (kind === "copy") return;
    emptied(input);
  }, true);
  window.addEventListener("keydown", (event) => {
    const input = inputNow();
    const empties = event.ctrlKey ? event.code === "KeyE" && !event.shiftKey : ["Delete", "Backspace"].includes(event.key);
    if (!empties || event.altKey || event.metaKey || event.target !== input?.textarea || !isHeld(input)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    emptied(input);
  }, true);

  // --- heights and widths made even ---

  const evenOut = (axis) => (given) => {
    const input = given.getInputHandler(), { cursor } = input;
    const block = blockIn(input), { sec, ppi, ci, cells, range } = block;
    const before = cursor.captureCellSelection(), at = input.getCursorPosition();
    let now = null;
    input.executeOperation({
      kind: "snapshot",
      operationType: "evenTableCells",
      selectionBefore: chosenBefore(input),
      operation: (wasm) => {
        now = JSON.parse(wasm.doc.equalizeTableCellSizes(sec, ppi, ci, range.startRow, range.startCol, range.endRow, range.endCol, axis));
        const cellIndex = now.cellMap[at.cellIndex];
        return { ...at, cellIndex, cellPath: at.cellPath?.map((step) => ({ ...step, cellIndex })) };
      },
    });
    if (!now) return;
    // The engine parts the table's rows or columns anew where the cells beside the block keep their places: the same cells are chosen by where they are now.
    const place = (cell) => given.wasm.getCellInfo(sec, ppi, ci, now.cellMap[cell]);
    const inside = cells.flatMap(({ row, col }, cell) => (row >= range.startRow && row <= range.endRow && col >= range.startCol && col <= range.endCol ? [{ row, col, now: place(cell) }] : []));
    const kept = new Set(before.excluded);
    cursor.restoreCellSelection({
      ...before,
      anchor: { row: Math.min(...inside.map((one) => one.now.row)), col: Math.min(...inside.map((one) => one.now.col)) },
      focus: { row: Math.max(...inside.map((one) => one.now.row + one.now.rowSpan - 1)), col: Math.max(...inside.map((one) => one.now.col + one.now.colSpan - 1)) },
      excluded: inside.filter(({ row, col }) => kept.has(`${row},${col}`)).map((one) => `${one.now.row},${one.now.col}`),
    });
    cursor.invalidateSelectionCellCache();
    input.updateCellSelection();
  };
  // Heights are evened over two rows or more, widths over two columns; the engine does it for a table of the page's text alone.
  const mayEven = (from, to) => (here) => {
    const block = here.inCellSelectionMode && !here.isFormMode && mayChange(inputNow()) ? blockIn(inputNow()) : null;
    return Boolean(block && !isNested(block) && block.range[to] > block.range[from]);
  };

  // --- the keys ---

  // The studio lets go of the cells at a key it has nothing for, before it looks what the key is: these are told it here, by the letter they are on, whatever is typed with it.
  const withMod = { c: "edit:copy", x: "edit:cut" }, alone = { h: "table:cell-height-equal", w: "table:cell-width-equal" };
  // The Hangul letter of such a key (the studio's own two, M and S, among them) is kept out of the text, but its input method has it still, and puts it in as the next key is pressed: it is no letter then either.
  let ours = false, composed = "", left = "";
  window.addEventListener("compositionstart", () => { left = ""; }, true);
  window.addEventListener("compositionupdate", (event) => { if (ours) composed = event.data; }, true);
  window.addEventListener("input", (event) => {
    if (!left || event.data !== left || event.target !== inputNow()?.textarea) return;
    event.stopImmediatePropagation();
    left = event.target.value = "";
  }, true);
  window.addEventListener("keydown", (event) => {
    left ||= composed;
    composed = "";
    ours = false;
    const input = inputNow();
    if (!input || event.target !== input.textarea || event.isComposing || event.altKey || !input.cursor.isInCellSelectionMode()) return;
    const mod = event.ctrlKey || event.metaKey, latin = /^[a-z]$/iu.test(event.key);
    const letter = latin ? event.key.toLowerCase() : event.code.replace(/^Key/u, "").toLowerCase();
    ours = !mod && /^[hwms]$/u.test(letter);
    const command = mod ? !event.shiftKey && withMod[letter] : alone[letter];
    if (!command) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // A Hangul letter comes to the text all the same, by its composition: the studio's guard for its own letters keeps it out.
    if (!mod) input._cellBlockLetterImeGuard?.arm(latin ? event : { key: "Process" });
    input.dispatcher.dispatch(command);
  }, true);

  // --- the cells' properties ---

  const paddings = ["paddingLeft", "paddingRight", "paddingTop", "paddingBottom"];
  const lengths = new Set(["width", "height", ...paddings, "vertOffset", "horzOffset", "cellSpacing", "outerLeft", "outerRight", "outerTop", "outerBottom", "captionSpacing", "captionWidth"]);
  /** What the window's own field is before anything is chosen in it, where the engine tells nothing. */
  const unsaid = { applyInnerMargin: false, isHeader: false, cellProtect: false, fieldName: "", editableInForm: false };
  const asShown = (length) => Math.round((Math.round((length / perMm) * 10) / 10) * perMm);
  const isUntouched = (name, value, held) => (lengths.has(name) && typeof held === "number" ? value === held || value === asShown(held)
    : JSON.stringify(value) === JSON.stringify(held ?? unsaid[name]));
  const without = (props, held, only = () => true) => Object.fromEntries(Object.entries(props).filter(([name, value]) => !(only(name) && isUntouched(name, value, held[name]))));
  const inSameTable = (block, sec, ppi, where) => {
    if (block?.sec !== sec || block.ppi !== ppi || Array.isArray(where) !== isNested(block)) return false;
    if (!Array.isArray(where)) return block.ci === where;
    const last = where.length - 1;
    return block.cellPath.length === where.length && block.cellPath.every((step, at) => step.controlIndex === where[at].controlIndex
      && (at === last || (step.cellIndex === where[at].cellIndex && step.cellParaIndex === where[at].cellParaIndex)));
  };
  /** Does what a window's OK does, its writing to one cell of a table going to the cells chosen: where that leaves the caret, or null where it wrote a table as it was. */
  const spreading = (wasm, block, write) => {
    let written = 0, changed = 0;
    const setCell = (plain) => (sec, ppi, where, cell, props) => {
      const ways = waysOf(wasm, Array.isArray(where) ? { sec, ppi, cellPath: where } : { sec, ppi, ci: where });
      const own = ways.cell(cell), asked = without(props, own), table = ways.table();
      written += 1;
      if (!Object.keys(asked).length) return { ok: true };
      changed += 1;
      const chosen = inSameTable(block, sec, ppi, where) ? block.cellIndices : [cell];
      // Margins of their own, for the cells to have: one that had them keeps those not changed. One that had the table's gets those the window
      // shows, exactly as the cell it shows has them; where that one had its own before, the table's still but for the one changed.
      const margins = props.applyInnerMargin && (asked.applyInnerMargin || paddings.some((side) => side in asked));
      const others = Object.fromEntries(paddings.map((side) => [side, (asked.applyInnerMargin ? own : table)[side]]));
      // A cell merged of several is as large as asked for each line of the table it goes over, or the rows beside it would no longer meet it.
      const spans = (side) => chosen.map((one) => block?.cells[one]?.[side] ?? 1), across = spans("colSpan"), down = spans("rowSpan");
      const sized = (name, of, at) => (name in asked ? { [name]: Math.round((asked[name] * of[at]) / Math.min(...of)) } : {});
      chosen.forEach((one, at) => plain(sec, ppi, where, one, {
        ...(margins && !ways.cell(one).applyInnerMargin ? others : {}), ...asked, ...(margins ? { applyInnerMargin: true } : {}), ...sized("width", across, at), ...sized("height", down, at),
      }));
      return { ok: true };
    };
    const setTable = (plain) => (sec, ppi, where, props) => {
      const held = waysOf(wasm, Array.isArray(where) ? { sec, ppi, cellPath: where } : { sec, ppi, ci: where }).table();
      written += 1;
      if (!Object.keys(without(props, held)).length) return { ok: true };
      changed += 1;
      return plain(sec, ppi, where, without(props, held, (name) => lengths.has(name)));
    };
    const over = { setCellProperties: setCell, setCellPropertiesByPath: setCell, setTableProperties: setTable, setTablePropertiesByPath: setTable };
    const back = Object.entries(over).map(([name, made]) => {
      const own = Object.getOwnPropertyDescriptor(wasm, name);
      wasm[name] = made(wasm[name].bind(wasm));
      return () => {
        delete wasm[name];
        if (own) Object.defineProperty(wasm, name, own);
      };
    });
    try {
      const at = write(wasm);
      return written && !changed ? null : at;
    } finally {
      back.forEach((put) => put());
    }
  };
  /** Asks the engine for a text box's words by the way to them, where it says that it is no table. */
  const boxesToo = (wasm) => {
    for (const name of ["copySelectionInCell", "exportSelectionInCellHtml", "pasteHtmlInCell"]) {
      const ask = wasm[name].bind(wasm);
      wasm[name] = (section, parent, controlIndex, cellIndex, cellParaIndex, ...rest) => {
        try {
          return ask(section, parent, controlIndex, cellIndex, cellParaIndex, ...rest);
        } catch {
          return wasm[`${name}ByPath`](section, parent, JSON.stringify([{ controlIndex, cellIndex, cellParaIndex }]), ...(name === "pasteHtmlInCell" ? [] : [cellParaIndex]), ...rest);
        }
      };
    }
  };
  const dress = (input) => {
    boxesToo(input.wasm);
    const empty = input.clearSelectedCellBlock, chosen = input.getSelectedCellBlock, remove = input.deleteSelectedCellBlock;
    input.deleteSelectedCellBlock = async () => (isHeld(input) ? emptied(input) : remove.call(input));
    input.clearSelectedCellBlock = () => {
      const block = blockIn(input);
      if (!block) return empty.call(input);
      const free = block.cellIndices.filter(isFree(block));
      input.getSelectedCellBlock = () => ({ ...chosen.call(input), cellIndices: free });
      try { return empty.call(input); } finally { input.getSelectedCellBlock = chosen; }
    };
    const execute = input.executeOperation;
    input.executeOperation = (asked) => {
      if (asked.kind !== "snapshot" || asked.operationType !== "objectProps") return execute.call(input, asked);
      const block = blockIn(input);
      const before = block ? { selectionBefore: chosenBefore(input) } : {};
      return execute.call(input, { ...asked, ...before, operation: (wasm) => spreading(wasm, block, asked.operation) });
    };
  };

  // --- a table's handles ---

  let drag = null;
  const pointIn = (input, { clientX, clientY }) => {
    const { left, top } = input.container.querySelector("#scroll-content").getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  /** Where the lines between a table's columns (or rows) stand from its first, by its cells' sides. */
  const linesOf = (cells, from, span, side) => {
    const lines = new Map([[0, 0]]);
    for (let found = true; found;) {
      found = false;
      for (const cell of cells) {
        const end = cell[from] + cell[span];
        if (!lines.has(cell[from]) || lines.has(end)) continue;
        lines.set(end, lines.get(cell[from]) + cell[side]);
        found = true;
      }
    }
    return lines;
  };
  const along = (cells, from, span, side) => {
    const lines = linesOf(cells, from, span, side), whole = Math.max(...lines.values());
    const sides = cells.map((cell) => ((lines.get(cell[from] + cell[span]) ?? 0) - (lines.get(cell[from]) ?? 0)) / cell[span]).filter((one) => one > 0);
    // How small it may be made: its narrowest line at the least a cell may be.
    return { lines, whole, least: Math.min(whole, (whole * leastSide) / Math.min(...sides)) };
  };
  /** How much each of the cells changes for the table to be so much larger one way, the lines between them keeping their shares. */
  const shares = ({ lines, whole }, by, cell, from, span) => {
    const at = (line) => lines.get(line) ?? 0, moved = (line) => Math.round((at(line) * (whole + by)) / whole);
    return { was: at(cell[from] + cell[span]) - at(cell[from]), now: moved(cell[from] + cell[span]) - moved(cell[from]) };
  };
  /** Changes a table's size by a handle pulled so far, the side across from it standing where it was as far as the table has a place of its own. */
  const resize = (input, { table, side, columns, rows, cells }, wider, taller) => input.executeOperation({
    kind: "snapshot",
    operationType: "resizeTableCells",
    operation: (wasm) => {
      const ways = waysOf(wasm, table), held = ways.table();
      ways.resize(cells.map((cell) => {
        const across = shares(columns, wider, cell, "col", "colSpan"), down = shares(rows, taller, cell, "row", "rowSpan");
        // A row may stand taller than its cells say, for what is in them: made smaller, it is as tall as that still.
        const tall = down.now - cell.height;
        return { cellIdx: cell.cellIdx, widthDelta: across.now - across.was, heightDelta: taller > 0 ? Math.max(0, tall) : taller < 0 ? Math.min(0, tall) : 0 };
      }));
      if (!isNested(table) && !held.treatAsChar) {
        const { sec, ppi, ci } = table, grown = along(measured(ways), "row", "rowSpan", "tall").whole - rows.whole, put = {};
        if ((held.horzAlign === "Left" && side.includes("w")) || (held.horzAlign === "Right" && side.includes("e"))) put.horzOffset = held.horzOffset - wider;
        // Its place down the page is from what it stands after: it goes up no further than there.
        if ((held.vertAlign === "Top" && side.includes("n")) || (held.vertAlign === "Bottom" && side.includes("s"))) put.vertOffset = Math.max(Math.min(0, held.vertOffset), Math.round(held.vertOffset - grown));
        if (Object.keys(put).length) wasm.setTableProperties(sec, ppi, ci, put);
      }
      return input.getCursorPosition();
    },
  });
  window.addEventListener("mousedown", (event) => {
    const input = inputNow();
    if (!input || drag || event.button !== 0 || !input.cursor.isInTableObjectSelection() || !input.container.contains(event.target)) return;
    const from = pointIn(input, event), side = input.tableObjectRenderer?.getHandleAtPoint(from.x, from.y);
    if (!side) return;
    // Whatever comes of it, a press on a handle isn't one on the table, which moves it.
    event.preventDefault();
    event.stopImmediatePropagation();
    input.textarea.focus();
    if (input.isFormMode?.()) return;
    const table = { ...input.cursor.getSelectedTableRef() }, ways = waysOf(services().wasm, table), cells = measured(ways);
    const columns = along(cells, "col", "colSpan", "width"), rows = along(cells, "row", "rowSpan", "tall");
    const pageIndex = input.virtualScroll.getPageAtPoint(from.x, from.y), boxes = ways.boxes(), here = boxes.filter((box) => box.pageIndex === pageIndex);
    const parts = here.length ? here : boxes.filter((box) => box.pageIndex === boxes[0].pageIndex);
    const x = Math.min(...parts.map((box) => box.x)), y = Math.min(...parts.map((box) => box.y));
    const box = { pageIndex: parts[0].pageIndex, x, y, width: Math.max(...parts.map((one) => one.x + one.w)) - x, height: Math.max(...parts.map((one) => one.y + one.h)) - y };
    drag = { input, table, side, cells, columns, rows, from, box, zoom: input.viewportManager.getZoom(), wider: 0, taller: 0 };
  }, true);
  const pulled = (event) => {
    const { input, side, from, zoom, columns, rows } = drag, at = pointIn(input, event);
    const pull = (now, then, on, back) => (side.includes(on) ? 1 : side.includes(back) ? -1 : 0) * Math.round(((now - then) / zoom) * perPixel);
    drag.wider = Math.max(columns.least - columns.whole, pull(at.x, from.x, "e", "w"));
    drag.taller = Math.max(rows.least - rows.whole, pull(at.y, from.y, "s", "n"));
  };
  const letGo = () => {
    const { input } = drag;
    drag = null;
    input.container.style.cursor = "";
    if (input.cursor.isInTableObjectSelection()) input.renderTableObjectSelection();
  };
  window.addEventListener("mousemove", (event) => {
    if (!drag) return;
    event.stopImmediatePropagation();
    // Let go of where this page isn't told of it.
    if (!(event.buttons & 1)) return void letGo();
    pulled(event);
    const { input, side, box, zoom } = drag, wider = drag.wider / perPixel, taller = Math.max(1 - box.height, drag.taller / perPixel);
    input.tableObjectRenderer.renderDragPreview({
      pageIndex: box.pageIndex, width: box.width + wider, height: box.height + taller,
      x: side.includes("w") ? box.x - wider : box.x, y: side.includes("n") ? box.y - taller : box.y,
    }, zoom);
  }, true);
  window.addEventListener("mouseup", (event) => {
    if (!drag || event.button !== 0) return;
    event.stopImmediatePropagation();
    pulled(event);
    const { input, ...done } = drag;
    letGo();
    // As far as a line between cells is dragged for it to be one: a pixel.
    if (Math.max(Math.abs(done.wider), Math.abs(done.taller)) >= perPixel) resize(input, done, done.wider, done.taller);
  }, true);
  window.addEventListener("keydown", (event) => {
    if (!drag) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") letGo();
  }, true);
  window.addEventListener("blur", () => drag && letGo());

  // --- once there is a document ---

  const ready = () => {
    const given = services(), registry = window.rhwpStudio?.automation?.options?.registry;
    if (!given?.getInputHandler() || !registry) return false;
    const may = (id, also) => {
      const command = registry.get(id), before = command.canExecute;
      command.canExecute = (here) => before(here) || also(here);
    };
    may("edit:copy", (here) => here.hasDocument && here.inCellSelectionMode);
    may("edit:cut", (here) => here.hasDocument && here.inCellSelectionMode && !here.isFormMode && mayCut(given.getInputHandler()));
    Object.assign(registry.get("table:cell-height-equal"), { canExecute: mayEven("startRow", "endRow"), execute: evenOut("height") });
    Object.assign(registry.get("table:cell-width-equal"), { canExecute: mayEven("startCol", "endCol"), execute: evenOut("width") });
    dress(given.getInputHandler());
    given.eventBus.on("document-changed", () => requestAnimationFrame(() => {
      const input = given.getInputHandler();
      if (!input?.cursor.isInCellSelectionMode()) return;
      input.cursor.invalidateSelectionCellCache();
      input.updateCellSelection();
    }));
    return true;
  };
  const coming = setInterval(() => ready() && clearInterval(coming), 200);
})();
