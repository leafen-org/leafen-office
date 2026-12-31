// A script of rhwp-studio's page (the build puts it there as leafen-lines.js, after the bridge): each command of the
// studio's that may run does something.
//
// The studio says of most of its commands that they may run wherever a document is open, and one that has nothing to work
// on where the caret is — a page number out of a header, letters made bold in a footnote, a paragraph lined up in a text
// box — then returned without a word. The office greys a line, and leaves it out of its menus' search, by what the studio
// says (studio-menus.js), so what it says is made true here, for its keys and its own menus too.
//
// Three did nothing where they can be done:
// - The Character Shape window (Alt+L) opened only over letters chosen. With the caret alone it says how what is typed
//   next is to look, as the studio's own Bold does there.
// - What was chosen so with the caret alone wasn't told of: the toolbar showed the look before it, and Bold pressed again
//   was bold again.
// - Find Again before anything was looked for opens Find.
//
// And a paragraph is indented by the menus' lines as the document's editor does it, half an inch at a time (the studio's
// own two commands change the level of an outline, and nothing in any other paragraph).
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  /** Half an inch, as the studio stores a paragraph's margins: twice its HWPUNITs, 7200 to the inch. */
  const step = 7200;

  const letters = ["format:bold", "format:italic", "format:underline", "format:strikethrough", "format:superscript", "format:subscript", "format:emboss", "format:engrave", "format:outline",
    "format:font-size-increase", "format:font-size-decrease", "format:char-shape", "ext:leafen-char", "ext:leafen-highlight"];
  const paragraphs = ["format:align-left", "format:align-center", "format:align-right", "format:align-justify", "format:align-distribute", "format:align-split", "format:para-shape",
    "format:line-spacing", "format:line-spacing-increase", "format:line-spacing-decrease", "format:toggle-bullet", "format:toggle-numbering", "format:apply-bullet", "format:para-num-shape",
    "ext:leafen-para"];
  const inHeader = ["page:insert-field-pagenum", "page:insert-field-totalpage", "page:insert-field-filename", "page:headerfooter-close", "page:headerfooter-delete",
    "page:headerfooter-prev", "page:headerfooter-next", "page:hide-headerfooter"];

  /** The level the paragraph's outline style is of, by its name ("개요 2"); 0 where it is in another. */
  const levelOf = ({ wasm }, input) => {
    const style = wasm.getStyleList().find(({ id }) => id === input.getCurrentStyleId());
    return Number(/^개요\s*(\d)$/u.exec(style?.name ?? "")?.[1] ?? 0);
  };
  /** The left margins of the paragraphs chosen, the first `most` of them, or of the one the caret is in, and how far in each may go: half an inch short of its line's end. */
  const marginsOf = ({ wasm }, input, most = Infinity) => {
    const columns = new Map();
    const pageWidth = (section) => {
      const { width, height, landscape, marginLeft, marginRight, marginGutter } = wasm.getPageDef(section);
      return (landscape ? height : width) - marginLeft - marginRight - marginGutter;
    };
    const columnWidth = (section) => {
      if (!columns.has(section)) {
        const { columnCount: count, spacing } = wasm.getColumnDef(section);
        columns.set(section, count > 1 ? (pageWidth(section) - spacing * (count - 1)) / count : pageWidth(section));
      }
      return columns.get(section);
    };
    const inside = ({ width, paddingLeft, paddingRight }) => width - paddingLeft - paddingRight;
    const one = (now, width, at) => ({ at, margin: now.marginLeftRaw ?? 0, most: width * 2 - (now.marginRightRaw ?? 0) - step });
    if (input.isInSeparateCaretSpace()) return [one(input.getParaProperties("spacing"), pageWidth(input.getCursorPosition().sectionIndex))];
    return input.getParaFormatTargetsAtCursor().slice(0, most).map((at) => {
      if (at.kind === "body") return one(wasm.getParaPropertiesAt(at.sec, at.para, "spacing"), columnWidth(at.sec), at);
      if (at.kind === "cellPath") {
        const path = JSON.stringify(at.path);
        return one(wasm.getCellParaPropertiesAtByPath(at.sec, at.parentPara, path, "spacing"), inside(wasm.getCellPropertiesByPath(at.sec, at.parentPara, path)), at);
      }
      const { sec, parentPara, controlIdx, cellIdx, cellParaIdx } = at;
      return one(wasm.getCellParaPropertiesAt(sec, parentPara, controlIdx, cellIdx, cellParaIdx, "spacing"), inside(wasm.getCellProperties(sec, parentPara, controlIdx, cellIdx)), at);
    });
  };
  /** Where a paragraph goes: the next half inch in or out, one with no room left staying where it is. */
  const next = ({ margin, most }, by) => {
    const to = Math.max(0, (by > 0 ? Math.floor(margin / step) : Math.ceil(margin / step)) * step + by * step);
    return by > 0 && to > most ? margin : to;
  };
  const indent = (given, by) => {
    const input = given.getInputHandler();
    const margins = marginsOf(given, input), to = margins.map((one) => next(one, by));
    // The same for all of them is one change of the studio's own; paragraphs in by different widths each go on from their own.
    if (to.every((margin) => margin === to[0])) return void input.applyParaPropsAtCursor({ marginLeft: to[0] });
    const at = input.getCursorPosition();
    input.executeOperation({
      kind: "snapshot",
      operationType: "indent",
      operation: (wasm) => {
        wasm.runInBatch(() => margins.forEach(({ at: one, margin }, n) => {
          if (to[n] === margin) return;
          const props = JSON.stringify({ marginLeft: to[n] });
          if (one.kind === "body") wasm.applyParaFormat(one.sec, one.para, props);
          else if (one.kind === "cellPath") wasm.applyParaFormatInCellByPath(one.sec, one.parentPara, JSON.stringify(one.path), props);
          else wasm.applyParaFormatInCell(one.sec, one.parentPara, one.controlIdx, one.cellIdx, one.cellParaIdx, props);
        }));
        return at;
      },
    });
  };

  /** How many of the paragraphs chosen are looked at for one that can go in or out: with more, one of the rest may. */
  const looksAt = 200;
  const goes = (by) => (given, input) => {
    const margins = marginsOf(given, input, looksAt);
    return margins.length === looksAt || margins.some((one) => next(one, by) !== one.margin);
  };
  /** What a command needs of where the caret is, beside what the studio asks. */
  const tests = {
    look: (_, input) => (input.cursor.isInHeaderFooter() ? Boolean(input.getNonEmptyHeaderFooterSelection()) : !input.cursor.isInFootnote()),
    paragraph: (_, input) => input.isInSeparateCaretSpace() || input.getParaFormatTargetsAtCursor().length > 0,
    header: (_, input) => input.cursor.isInHeaderFooter(),
    levelUp: (given, input) => !input.isInSeparateCaretSpace() && levelOf(given, input) > 1,
    levelDown: (given, input) => !input.isInSeparateCaretSpace() && levelOf(given, input) > 0 && levelOf(given, input) < 7,
    goesIn: goes(1),
    goesOut: goes(-1),
  };
  const needs = new Map([
    ...letters.map((id) => [id, "look"]), ...paragraphs.map((id) => [id, "paragraph"]), ...inHeader.map((id) => [id, "header"]),
    ["format:level-increase", "levelUp"], ["format:level-decrease", "levelDown"], ["ext:leafen-indent", "goesIn"], ["ext:leafen-outdent", "goesOut"],
  ]);
  // Every command is asked at once, each time the caret has moved: each test is made once for all that need it.
  const known = new Map();
  /** Whether a command, the studio's or the office's, has what it needs where the caret is. */
  window.leafenMay = (id) => {
    const need = needs.get(id), given = need && services();
    if (!given) return true;
    if (!known.has(need)) {
      if (!known.size) queueMicrotask(() => known.clear());
      const input = given.getInputHandler();
      let may = false;
      try { may = Boolean(input && tests[need](given, input)); } catch { /* no place in the document */ }
      known.set(need, may);
    }
    return known.get(need);
  };

  /** What is chosen with the caret alone, told of as the look the caret has. */
  const seen = new WeakSet();
  const tellChosen = ({ wasm }, input) => {
    if (!input || seen.has(input)) return;
    seen.add(input);
    const fonts = new Map(), find = wasm.findOrCreateFontId.bind(wasm);
    wasm.findOrCreateFontId = (name) => {
      const id = find(name);
      fonts.set(id, name);
      return id;
    };
    const { getCharPropertiesAtCursor: look, stagePendingCharShape: stage, applyCharPropsToRange: apply } = input;
    input.getCharPropertiesAtCursor = () => {
      const now = look.call(input), chosen = input.getPendingCharShape();
      if (!chosen) return now;
      return { ...now, ...chosen, ...(fonts.has(chosen.fontId) ? { fontFamily: fonts.get(chosen.fontId) } : {}) };
    };
    input.stagePendingCharShape = (props) => {
      stage.call(input, props);
      input.emitCursorFormatState();
    };
    // From a place to the same place: the caret alone.
    input.applyCharPropsToRange = (start, end, props) => (start === end ? input.applyCharFormat(props) : apply.call(input, start, end, props));
  };

  const start = () => {
    const given = services(), registry = window.rhwpStudio?.automation?.options?.registry;
    if (!given || !registry) return false;
    const { automation } = window.rhwpStudio;
    for (const [id, by] of [["ext:leafen-indent", 1], ["ext:leafen-outdent", -1]]) {
      automation.registerCommand({ id, label: id, canExecute: () => window.leafenMay(id), execute: (now) => indent(now, by) });
    }
    for (const id of needs.keys()) {
      const command = id.startsWith("ext:") ? null : registry.get(id);
      if (!command) continue;
      const asks = command.canExecute;
      command.canExecute = (context) => (!asks || asks(context)) && window.leafenMay(id);
    }
    const shape = registry.get("format:char-shape"), again = registry.get("edit:find-again");
    if (shape) {
      const open = shape.execute;
      shape.execute = (now, params) => {
        const input = now.getInputHandler();
        tellChosen(now, input);
        if (!input || input.getSelection()) return open(now, params);
        const caret = input.getCursorPosition();
        input.getSelection = () => ({ start: caret, end: caret });
        try { return open(now, params); } finally { delete input.getSelection; }
      };
    }
    if (again) {
      const find = again.execute;
      again.execute = (now, params) => {
        const { wasm } = now;
        let looked = false;
        const search = wasm.searchText;
        wasm.searchText = (...how) => ((looked = true), search.apply(wasm, how));
        try { find(now, params); } finally { delete wasm.searchText; }
        if (!looked) automation.execute("edit:find", {}, { allowDialog: true });
      };
    }
    tellChosen(given, given.getInputHandler());
    return true;
  };
  const coming = setInterval(() => start() && clearInterval(coming), 100);
})();
