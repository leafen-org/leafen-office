// A script of rhwp-studio's page (the build puts it there as leafen-presses.js, after the bridge): what the mouse's
// presses choose.
//
// The studio put the caret where a press fell, however many came one after another. Two choose the word pressed and three
// its paragraph, in the text, a table's cell, a text box, a header or footer and a note, and moved with the button still
// down they go on by words, or by paragraphs. What is chosen so is the studio's own choice of text: typed over, copied and
// made bold as one drawn over it.
(() => {
  if (window.parent === window) return;
  const services = () => window.leafenServices?.() ?? null;
  const wording = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ko", { granularity: "word" }) : null;

  // The text the caret is in: where it is, how it is put elsewhere, and its paragraph's letters. A picture or a note's mark
  // in the text is one place for the caret and no letter, so `before` says how many letters stand before a place.
  const textOf = ({ cursor, wasm }) => {
    const { comparePositions, compareHeaderFooterPositions, compareFootnotePositions } = cursor.constructor;
    if (cursor.isInHeaderFooter()) {
      const sheet = [cursor.hfSectionIdx, cursor.headerFooterMode === "header", cursor.hfApplyTo];
      return {
        at: () => ({ paraIdx: cursor.hfParaIdx, charOffset: cursor.hfCharOffset }),
        go: ({ paraIdx, charOffset }) => cursor.setHfCursorPosition(paraIdx, charOffset),
        hold: () => cursor.setHfAnchor(),
        order: compareHeaderFooterPositions,
        letters: ({ paraIdx }) => JSON.parse(wasm.getHeaderFooterParaInfo(...sheet, paraIdx)).text ?? "",
        before: ({ charOffset }) => charOffset,
      };
    }
    if (cursor.isInFootnote()) {
      return {
        at: () => ({ fnParaIdx: cursor.fnInnerParaIdx, charOffset: cursor.fnCharOffset }),
        go: ({ fnParaIdx, charOffset }) => cursor.setFnCursorPosition(fnParaIdx, charOffset),
        hold: () => cursor.setFnAnchor(),
        order: compareFootnotePositions,
        letters: ({ fnParaIdx }) => wasm.getFootnoteInfo(cursor.fnSectionIdx, cursor.fnParaIdx, cursor.fnControlIdx).texts[fnParaIdx] ?? "",
        before: ({ charOffset }) => charOffset,
      };
    }
    const own = { at: () => cursor.getPosition(), go: (place) => cursor.moveTo(place), hold: () => cursor.setAnchor(), order: comparePositions };
    const { sectionIndex: section, parentParaIndex: parent } = cursor.getPosition();
    if (parent === undefined) {
      return {
        ...own,
        letters: ({ paragraphIndex: para }) => wasm.getTextRange(section, para, 0, wasm.getParagraphLength(section, para)),
        before: ({ paragraphIndex: para, charOffset }) => (charOffset ? wasm.logicalToTextOffset(section, para, charOffset) : 0),
        end: ({ paragraphIndex: para }) => wasm.getLogicalLength(section, para),
      };
    }
    const path = ({ cellPath, controlIndex, cellIndex, cellParaIndex }) => JSON.stringify(cellPath?.length ? cellPath : [{ controlIndex, cellIndex, cellParaIndex }]);
    return {
      ...own,
      letters: (place) => wasm.getTextInCellByPath(section, parent, path(place), 0, wasm.getCellParagraphLengthByPath(section, parent, path(place))),
      before: (place) => (place.charOffset ? [...wasm.getTextInCellByPath(section, parent, path(place), 0, place.charOffset, true)].length : 0),
      // The engine has no word for how many places a cell's paragraph has: past its last letter the caret goes on by what stands there.
      end: (place, last) => {
        for (let at = last; ; at += 1) {
          cursor.moveTo({ ...place, charOffset: at });
          cursor.moveHorizontal(1);
          const next = cursor.getPosition();
          if (next.charOffset !== at + 1 || path(next) !== path(place)) return at;
        }
      },
    };
  };

  /** A paragraph by its places, from one in it. */
  const paragraphOf = (text, place) => {
    const letters = [...text.letters(place)];
    const by = (charOffset) => ({ ...place, charOffset });
    const before = (at) => text.before(by(at));
    // The first place with so many letters before it; the last one, right by the next letter, past what stands there.
    const first = (count) => {
      let at = count;
      for (let missing = count - before(at); missing > 0; missing = count - before(at)) at += missing;
      return at;
    };
    const last = (count) => {
      let at = first(count);
      while (count < letters.length && before(at + 1) === count) at += 1;
      return at;
    };
    const end = () => text.end?.(place, first(letters.length)) ?? letters.length;
    return { letters, by, before, first, last, end };
  };

  /** How far from a letter a press fell, by the caret's places before it and after: on it, nothing. */
  const distance = (input, paragraph, at, point) => {
    const { go } = textOf(input), [from, to] = [at, at + 1].map((place) => {
      go(paragraph.by(place));
      return input.cursor.getRect();
    });
    if (!from || !to || from.pageIndex !== point.pageIdx) return Infinity;
    const level = Math.abs(from.y - to.y) < 1, upright = !level && Math.abs(from.x - to.x) < 1;
    // The last letter of a line has the caret after it on the next one.
    const right = level ? to.x : from.x + (upright ? 0 : from.height), foot = upright ? to.y : from.y + from.height;
    const off = (one, low, high) => Math.max(Math.min(low, high) - one, 0, one - Math.max(low, high));
    return Math.hypot(off(point.pageX, from.x, right), off(point.pageY, from.y, foot));
  };

  // A word is what stands between spaces and signs, a number and what follows it of one: 2026년. Chinese and Japanese put no
  // space between theirs, which the browser tells apart; a Korean ending goes with the word before it all the same.
  const wordly = /[\p{L}\p{N}\p{M}_]/u, spaceless = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, korean = /\p{Script=Hangul}/u;
  const joined = (one, next) => [one, next].every((each) => wordly.test(each ?? ""))
    && (korean.test(one) || korean.test(next) || !(spaceless.test(one) || spaceless.test(next)));
  /** The letters of the word a letter is in, from the first to past the last. */
  const wordAt = (letters, letter) => {
    const offsets = [0];
    for (const one of letters) offsets.push(offsets.at(-1) + one.length);
    const parts = wording?.segment(letters.join(""));
    const around = (one) => {
      const part = parts?.containing(offsets[one]);
      return part ? [offsets.indexOf(part.index), offsets.indexOf(part.index + part.segment.length)] : [one, one + 1];
    };
    let [start, end] = around(letter);
    while (joined(letters[start - 1], letters[start])) [start] = around(start - 1);
    while (joined(letters[end - 1], letters[end])) [, end] = around(end);
    return [start, end];
  };

  /** What a press chooses where it falls, as the first place and the last: one place in a paragraph with nothing in it. */
  const pressed = (input, point, whole) => {
    const text = textOf(input), place = text.at(), paragraph = paragraphOf(text, place), { letters, by, before, first, last } = paragraph;
    if (whole) return { start: by(0), end: by(paragraph.end()) };
    // The caret is put on the nearer side of the letter pressed: which one it is, the page says.
    const at = place.charOffset, count = before(at);
    const sides = [at > 0 && before(at - 1) < count ? [count - 1, at - 1] : null, count < letters.length && before(at + 1) > count ? [count, at] : null].filter(Boolean);
    if (sides.length > 1) sides.sort((one, other) => distance(input, paragraph, one[1], point) - distance(input, paragraph, other[1], point));
    if (!sides.length) return { start: place, end: place };
    const [letter] = sides[0];
    let [start, end] = wordAt(letters, letter);
    // What stands among the letters parts a word.
    const apart = (one) => first(letters.length) !== letters.length && first(one) !== last(one);
    for (let one = letter; one > start; one -= 1) if (apart(one)) start = one;
    for (let one = letter + 1; one < end; one += 1) if (apart(one)) end = one;
    return { start: by(last(start)), end: by(first(end)) };
  };

  const choose = (input, from, to) => {
    const { go, hold } = textOf(input);
    input.cursor.clearSelection();
    go(from);
    hold();
    go(to);
    input.cursor.resetPreferredX();
  };

  // The words picked over the file's pages while the studio was still coming are picked here (the bridge): a press by their
  // first letter has just put the caret there, and the drag goes on from it. The studio takes a drag only as it next draws:
  // as it opens that came once the button was up, and nothing was picked, so it takes each at once (`dragged`).
  // `are` tells whether they are what is chosen then. The pages and the studio draw a line's letters a hair's breadth
  // apart, and an end may be a letter or two off: it goes to where the words say.
  const pickedOff = 2, squeezed = (text) => String(text ?? "").replace(/[\s\u00AD\u200B\uFFFC]+/gu, "");
  window.leafenPicks = () => {
    const input = services()?.getInputHandler();
    if (!input) return null;
    const { at, go } = textOf(input), first = at();
    const beside = (place, letters) => {
      go(place);
      for (let one = 0; one < Math.abs(letters); one += 1) input.cursor.moveHorizontal(Math.sign(letters));
      return at();
    };
    return {
      dragged: () => input.isDragging && input.updateTextSelectionDragFromPointer(),
      are: (words) => {
        const wanted = squeezed(words), chosen = () => squeezed(window.leafenChosen?.()), last = at();
        if (!wanted || chosen() === wanted) return Boolean(wanted);
        // From one cell to another the studio has the cells chosen, which the pages don't.
        if (input.cursor.isInCellSelectionMode()) return false;
        for (const off of [0, -1, 1, -pickedOff, pickedOff]) {
          const from = beside(first, off);
          for (let to = last, tries = 0; tries <= 2 * pickedOff; tries += 1) {
            choose(input, from, to);
            const now = chosen();
            if (now === wanted) return (input.updateCaretDuringDrag(), true);
            // Short of them, or past them.
            const way = wanted.startsWith(now) ? 1 : now.startsWith(wanted) ? -1 : 0;
            if (!way) break;
            to = beside(to, way);
          }
        }
        return false;
      },
    };
  };

  // What is chosen goes on from while the button is down, and whether by paragraphs.
  let held = null;
  const watched = new WeakSet();
  const watch = (input) => {
    if (watched.has(input)) return;
    watched.add(input);
    const move = input.updateTextSelectionDragFromPointer;
    input.updateTextSelectionDragFromPointer = () => {
      move.call(input);
      const point = held && input.isDragging && !input.cursor.isInCellSelectionMode() && input.pagePointFromClientPoint(input.dragLastClientX, input.dragLastClientY);
      if (!point) return;
      const { start, end, whole } = held, { order } = textOf(input), here = pressed(input, point, whole);
      if (order(here.start, start) < 0) choose(input, end, here.start);
      else choose(input, start, order(here.end, end) > 0 ? here.end : end);
      input.updateCaretDuringDrag();
    };
  };

  window.addEventListener("mousedown", () => void (held = null), true);
  // The studio has put the caret, and begun to choose from it, by the time a press comes here.
  window.addEventListener("mousedown", (event) => {
    const input = services()?.getInputHandler();
    if (event.detail < 2 || event.button || event.shiftKey || !input?.isDragging) return;
    const { cursor, wasm } = input;
    if (cursor.isInCellSelectionMode() || cursor.isInPictureObjectSelection()) return;
    const point = input.pagePointFromClientPoint(event.clientX, event.clientY);
    // Two presses over a page's header from its text go into the header, and choose nothing.
    if (!point || (!cursor.isInHeaderFooter() && wasm.hitTestHeaderFooter(point.pageIdx, point.pageX, point.pageY).hit)) return;
    const whole = event.detail > 2;
    held = { whole, ...pressed(input, point, whole) };
    watch(input);
    choose(input, held.start, held.end);
    input.updateCaret();
  });
})();
