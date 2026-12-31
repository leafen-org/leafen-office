// What is typed in the Hangul studio, told to the page around it key by key: the page puts it on this device at once
// (typedAfter.ts), where the file with it in, written out whole, comes a moment later, or seconds of a large one. The page
// hands this script to the frame before its own of the file as it is left (hangul-leaves.js), which counts the changes
// and says which of them are kept.
//
// The paragraphs about the caret are read as a key comes, and again as the studio has done it: what is different is what
// it did. A change that reaches further — a paste of many lines, a table, an undo of something elsewhere — isn't told so:
// what was typed before it stands elsewhere then, and the file whole is kept a moment after.
(() => {
  if (window.parent === window) return;
  /** What the studio types through. */
  const FIELD = '[aria-label="문서 편집 입력"]';
  /** How many paragraphs before and after the caret's are read with it: a key joins two of them, or parts one. */
  const beside = 1;
  /** Text longer than this isn't read at each key. */
  const most = 30_000;
  /** What was typed in since the file was last kept, by the places it was typed in, in order; `then`, what was read as the last key came. */
  let runs = [], then = null, services = null, told = false;
  // How many changes the file is kept with, and with how many it has to be for what is typed since to be told: with one that isn't.
  let keptTo = 0, once = 0;
  const input = () => services?.getInputHandler?.() ?? null;

  /** The steps from the text down through the tables and boxes a place is in, to its paragraph; none in the text itself. */
  const stepsOf = ({ parentParaIndex, cellPath, controlIndex, cellIndex, cellParaIndex }) =>
    (parentParaIndex === undefined ? null : cellPath?.length ? cellPath : [{ controlIndex, cellIndex, cellParaIndex }]);
  /** The text a place is in, its paragraphs by their number there: the file's own, a cell's or a box's; a header's, a footer's and a note's isn't told. */
  const textAt = (place) => {
    const { wasm } = services, { sectionIndex: section, parentParaIndex: parent } = place, steps = stepsOf(place);
    if (!steps) {
      const long = (one) => wasm.getParagraphLength(section, one);
      return {
        many: () => wasm.getParagraphCount(section), long, letters: (one) => wasm.getTextRange(section, one, 0, long(one)),
        // Something standing among the letters is one place for the caret and no letter.
        before: (one, at) => (at ? wasm.logicalToTextOffset(section, one, at) : 0),
        place: (one, charOffset) => ({ ...place, paragraphIndex: one, charOffset }),
      };
    }
    const to = (one) => [...steps.slice(0, -1), { ...steps.at(-1), cellParaIndex: one }], named = (one) => JSON.stringify(to(one));
    const long = (one) => wasm.getCellParagraphLengthByPath(section, parent, named(one));
    return {
      many: () => wasm.getCellParagraphCountByPath(section, parent, named(0)), long, letters: (one) => wasm.getTextInCellByPath(section, parent, named(one), 0, long(one)),
      before: (one, at) => (at ? [...wasm.getTextInCellByPath(section, parent, named(one), 0, at, true)].length : 0),
      place: (one, charOffset) => ({ ...place, cellParaIndex: one, ...(place.cellPath?.length && { cellPath: to(one) }), charOffset }),
    };
  };
  const numberOf = (place) => stepsOf(place)?.at(-1).cellParaIndex ?? place.paragraphIndex;
  /** Where the caret is, and what is chosen up to it; null where what is typed isn't told: in a header, a footer or a note, over a picture or cells. */
  const caret = () => {
    const cursor = input()?.cursor;
    if (!cursor || cursor.isInHeaderFooter() || cursor.isInFootnote() || cursor.isInCellSelectionMode() || cursor.isInPictureObjectSelection() || cursor.isInTableObjectSelection()) return null;
    const { cursorRect: _, ...place } = cursor.getPosition(), { start = place, end = place } = (cursor.hasSelection() && cursor.getSelectionOrdered()) || {};
    return named(start) === named(end) ? { place, first: numberOf(start), last: numberOf(end) } : null;
  };
  /** The text a place is in, by a name. */
  const named = (place) => JSON.stringify([place.sectionIndex, place.parentParaIndex, stepsOf(place)?.map((step, at, all) => [step.controlIndex, step.cellIndex, at < all.length - 1 && step.cellParaIndex])]);
  const reads = ({ place, from, size, moved = 0 }) => {
    const { letters } = textAt(place), all = [], first = from + moved;
    for (let one = first; one < first + size; one += 1) all.push(letters(one));
    return all.join("\n");
  };

  /** Reads what is about the caret, where what was typed last wasn't there. */
  const comes = () => {
    then = null;
    try {
      const at = caret(), last = runs.at(-1);
      if (!at) return;
      const text = textAt(at.place), many = text.many();
      // At an end of what is read, a key may join what isn't.
      const inLast = last && last.named === named(at.place) && last.many === many && (at.first > last.from || (!last.from && !at.first)) &&
        (at.last < last.from + last.size - 1 || (last.from + last.size === many && at.last < many));
      if (inLast) return void (then = last);
      const from = Math.max(0, at.first - beside), size = Math.min(many, at.last + beside + 1) - from;
      let letters = 0;
      for (let one = from; one < from + size && letters <= most; one += 1) letters += text.long(one);
      if (letters > most) return;
      then = { place: at.place, named: named(at.place), from, size, many, steps: [] };
      then.was = then.now = reads(then);
    } catch {
      then = null;
    }
  };

  const stepOf = (before, after) => {
    const least = Math.min(before.length, after.length);
    let first = 0, last = 0;
    while (first < least && before[first] === after[first]) first += 1;
    while (last < least - first && before.at(-1 - last) === after.at(-1 - last)) last += 1;
    if (first > 0 && /[\uD800-\uDBFF]/u.test(before[first - 1])) first -= 1;
    if (last > 0 && /[\uDC00-\uDFFF]/u.test(before.at(-last) ?? "")) last -= 1;
    return [first, before.length - first - last, after.slice(first, after.length - last)];
  };
  /** The steps, what was typed on after what was just put in one with it. */
  const joined = (steps) => {
    const all = [];
    for (const { step: [from, gone, put] } of steps) {
      const last = all.at(-1);
      if (last?.[2] && !gone && from === last[0] + last[2].length && !put.includes("\n")) last[2] += put;
      else all.push([from, gone, put]);
    }
    return all;
  };
  const tells = () => {
    const now = runs.filter(({ steps }) => keptTo >= once && steps.length).map(({ place, from, was, steps }) => ({ at: { place, from }, was, steps: joined(steps) }));
    if (!now.length && !told) return;
    told = now.length > 0;
    // With the change it goes up to: a file told of before that hasn't all of it.
    window.parent.postMessage({ leafenTyped: { runs: now, to: Math.max(0, ...runs.map(({ steps }) => steps.at(-1)?.count ?? 0)) } }, "*");
  };
  const lost = (count) => {
    runs = [];
    then = null;
    once = count;
    tells();
  };

  /** What the change so many by now did: `typed` where a letter's key made it, which had what is about the caret read before it. */
  const changed = (count, typed) => {
    if (!services) return;
    try {
      const run = then ?? (typed ? null : runs.at(-1));
      if (!run) return lost(count);
      const many = textAt(run.place).many(), more = many - run.many;
      // By no letter's key, it was made there where the paragraphs are as many as they were, and those typed in before read as they were left.
      if (run.size + more < 1 || (!typed && (more || runs.some((one) => one !== run && reads(one) !== one.now)))) return lost(count);
      const now = reads({ ...run, size: run.size + more });
      if (now === run.now) return;
      run.steps.push({ count, step: stepOf(run.now, now) });
      Object.assign(run, { now, many, size: run.size + more });
      if (!runs.includes(run)) runs.push(run);
      // What was typed in before, under it, moved with it: told of as it was then, and read where it is.
      for (const one of runs) if (more && one !== run && one.named === run.named && one.from + (one.moved ?? 0) > run.from) one.moved = (one.moved ?? 0) + more;
      tells();
    } catch {
      lost(count);
    }
  };
  /** The file is kept with the changes up to so many in it: what was read then is what they were made to. */
  const kept = (count) => {
    const waited = keptTo < once;
    keptTo = count;
    for (const run of runs) {
      const by = run.steps.filter((one) => one.count <= count);
      run.was = by.reduce((text, { step: [from, gone, put] }) => text.slice(0, from) + put + text.slice(from + gone), run.was);
      run.steps = run.steps.slice(by.length);
    }
    const before = runs.length;
    runs = runs.filter((run) => run.steps.length || run === then);
    if (told || waited || before !== runs.length) tells();
  };

  // --- What a page gone before this one left, put in again -------------------

  /** The paragraphs at a run's place, as they are now, so many of them. */
  const readsAt = ({ place, from }, size) => reads({ place, from, size });
  /** Does a step to them by the studio's own hands, undone as what is typed is. The caret is left where it was. */
  const puts = (at, size, [first, gone, put]) => {
    const hands = input(), { cursor } = hands, text = textAt(at.place), field = document.querySelector(FIELD);
    if (!field) return false;
    const now = readsAt(at, size), lines = now.slice(0, first + gone).split("\n"), one = at.from + lines.length - 1, letters = [...lines.at(-1)].length;
    const was = cursor.getPosition();
    let place = letters;
    for (let missing = letters - text.before(one, place); missing > 0; missing = letters - text.before(one, place)) place += missing;
    cursor.clearSelection();
    cursor.moveTo(text.place(one, place));
    const key = (name) => {
      for (const type of ["keydown", "keyup"]) field.dispatchEvent(new KeyboardEvent(type, { key: name, code: name, bubbles: true, cancelable: true }));
    };
    for (const _ of now.slice(first, first + gone)) key("Backspace");
    put.split("\n").forEach((words, line) => {
      if (line) key("Enter");
      if (!words) return;
      field.value = words;
      field.dispatchEvent(new InputEvent("input", { data: words, inputType: "insertText", bubbles: true }));
    });
    cursor.moveTo(was);
    hands.updateCaret();
    return true;
  };

  window.addEventListener("message", (event) => {
    const asked = event.source === window.parent ? event.data?.leafenTyped : null;
    if (!asked) return;
    event.stopImmediatePropagation();
    let answer = null;
    try {
      if (asked.reads) answer = readsAt(asked.reads, asked.size);
      if (asked.puts) answer = puts(asked.puts, asked.size, asked.step);
    } catch {
      // It has no such place.
    }
    window.parent.postMessage({ leafenTyped: { id: asked.id, answer } }, "*");
  }, true);
  const inField = ({ isTrusted, target }) => isTrusted && target instanceof Element && target.matches(FIELD);
  for (const kind of ["keydown", "beforeinput", "compositionstart"]) window.addEventListener(kind, (event) => services && inField(event) && comes(), true);
  window.leafenTyped = { starts: (given) => void (services = given), changed, kept };
})();
