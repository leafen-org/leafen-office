// A script of rhwp-studio's page (the build puts it there as leafen-links.js, after the bridge): where a link of the
// document leads once pressed, and the links its engine refuses to make.
//
// The studio opens a link itself, a web page in a new window and a letter at the address of its own page, and its frame may
// do neither: the person was told to allow pop-ups, which changed nothing, or was told nothing. So its address goes to the
// page ({ leafenStudio: "link", to }), which judges it as it does the links of every file it shows and opens it there; the
// press counts in the page too. A link to a place in the document stays the studio's.
//
// One to a file of the computer it was made on had the studio ask for that file, and open what was chosen here, in the
// place of the document: the next save put it over the document. The page is told of that one too, and says it can't be
// opened.
//
// The studio colors a link once followed, too, which is a change of the document: read through by its links, a shared file
// got a version nobody had written. It is left as it is.
//
// The engine makes, changes and takes off no link in a paragraph that holds a heading, a page number, a bookmark, a note
// or a table, and a document's first paragraph holds its headings. The words are set in a paragraph of their own, linked
// there as they would be here, and put back: all in the one change being made, undone as one, and dropped whole where it
// can't be done. What was refused, the studio said by its own name and without a reason; the reason is said.
(() => {
  if (window.parent === window) return;
  const korean = !/^en/iu.test(new URLSearchParams(location.search).get("lang") ?? "");
  const hand = (to) => {
    try { window.parent.postMessage({ leafenStudio: "link", to: String(to) }, "*"); } catch { /* the page is gone */ }
  };
  // It opens a window for nothing else: empty, then sent on to the address; its link window's own button does the same.
  window.open = () => ({ opener: null, location: { replace: hand } });

  /** What the engine says it refuses, and what the person is told. */
  const reasons = [
    [/유효한 링크 목적지/u, "링크로 쓸 수 있는 주소가 아닙니다. 웹이나 이메일 주소를 넣어 주세요.", "A link can’t go to that address. Enter a web or an email address."],
    [/책갈피입니다/u, "문서에 그 이름의 책갈피가 없습니다.", "The document has no bookmark of that name."],
    [/겹치는/u, "이미 링크나 누름틀이 있는 글자입니다. 다른 글자를 선택해 주세요.", "These words already have a link or a field. Choose other words."],
    [/개체|다단락/u, "선택한 글자 사이에 각주나 표, 그림이 있어 링크를 걸 수 없습니다. 글자만 선택해 주세요.", "There’s a note, a table or a picture among these words, so they can’t hold a link. Choose the words alone."],
    [/(?:)/u, "하지 못했습니다. 문서는 그대로입니다.", "That couldn’t be done. The document is as it was."],
  ];
  const held = /개체·다단락/u;
  let said = "";

  /**
   * Does something to the words from start to end of a paragraph, set apart in one of their own: act(target) there.
   * The cut takes a bookmark after them to where it is made: it is put back in its place.
   */
  const apart = (wasm, target, start, end, act) => {
    const { section, para, cellPath } = target, inCell = cellPath.length > 0, last = cellPath.at(-1);
    // The paragraph so many after it, as the engine's links and bookmarks name it and as its words are cut.
    const next = (step) => (inCell ? { ...target, cellPath: [...cellPath.slice(0, -1), [last[0], last[1], last[2] + step]] } : { ...target, para: para + step });
    const cells = (step) => JSON.stringify(next(step).cellPath.map(([controlIndex, cellIndex, cellParaIndex]) => ({ controlIndex, cellIndex, cellParaIndex })));
    const long = (step) => (inCell ? wasm.getCellParagraphLengthByPath(section, para, cells(step)) : wasm.getParagraphLength(section, para + step));
    const split = (step, at) => (inCell ? wasm.splitParagraphInCellByPath(section, para, cells(step), at) : wasm.splitParagraph(section, para + step, at));
    const join = (step) => (inCell ? wasm.mergeParagraphInCellByPath(section, para, cells(step + 1)) : wasm.mergeParagraph(section, para + step + 1));
    // A note counts as a letter where the paragraph is cut and not in its length: the place is felt for, and not by joining
    // it again, which a link cut through comes out of shorter.
    const cut = (step, at) => {
      for (let given = at, tries = 0; tries < 99; tries += 1) {
        const kept = wasm.saveSnapshot();
        try {
          split(step, given);
          const left = at - long(step);
          if (!left) return given;
          wasm.restoreSnapshot(kept);
          given += left;
        } finally {
          wasm.discardSnapshot(kept);
        }
      }
      throw new Error("no place to cut at");
    };
    const marks = wasm.getBookmarks().filter(({ place }) => JSON.stringify(place) === JSON.stringify(target));
    // What stands between letters (a heading, a page number, a bookmark) goes with the first part wherever it stood, and
    // leaves a hole there that the file is written wrong by: the paragraph is cut there as well, from its end on.
    // In a cell the engine says where the bookmarks are and no other of them: in a document with one there, it isn't done.
    if (inCell && wasm.getControls().some(({ list, ctrlId }) => list && !/^(?:|bokm|fn|en|gso|tbl|eqed|atno|%.*)$/u.test(ctrlId))) throw new Error("nowhere to cut");
    const between = [...(inCell ? marks.map(({ start: at }) => at) : JSON.parse(wasm.doc.getControlTextPositions(section, para)))].filter((at) => at > start && at < long(0));
    const places = [...new Set([start, ...between])].sort((one, other) => other - one);
    let first = 0;
    for (const at of places) first = cut(0, at);
    for (let rest = places.length - 1; rest > 0; rest -= 1) join(1);
    cut(1, end - start);
    try {
      act(next(1));
    } catch (error) {
      if (!held.test(String(error?.message ?? error))) throw error;
      // A note right before the words came with them: it stays where it was.
      join(0);
      split(0, first + 1);
      if (long(0) !== start) throw error;
      act(next(1));
    }
    // A bookmark after the words is put back there.
    for (const { kind, start: from, name } of marks.filter(({ start: at }) => at >= end && at > start)) {
      const moved = wasm.getBookmarks().filter((one) => one.name === name);
      if (kind !== "point" || moved.length !== 1) throw new Error("a bookmark that can't be put back");
      for (const done of [
        wasm.doc.deleteBookmarkAt(JSON.stringify(moved[0].place), moved[0].ctrlIdx),
        wasm.doc.addBookmarkAt(JSON.stringify(next(2)), from - end, name),
      ]) if (!JSON.parse(done).ok) throw new Error(done);
    }
    join(0);
    join(0);
  };

  /** An address as the office's other link boxes take it: one of the web written without its https:// has it. */
  const files = "hwpx?|hwt|docx?|xlsx?|pptx?|pdf|txt|csv|zip|png|jpe?g|gif|html?|exe";
  const site = new RegExp(`^(?:[\\p{L}\\p{N}-]+\\.)+(?!(?:${files})$)[\\p{L}-]{2,}(?::\\d+)?(?:[/?#]\\S*)?$`, "iu");
  const meant = (uri) => (site.test(uri) ? `https://${uri}` : uri);

  const dressed = new WeakSet();
  const dressEngine = (wasm) => {
    const linksOf = (target) => wasm.getHyperlinkContext(target).links;
    const engine = {};
    for (const name of ["insertHyperlink", "updateHyperlink", "replaceHyperlinkText", "removeHyperlink"]) engine[name] = wasm[name].bind(wasm);
    // Every other field of the document as it is: one a cut went through comes out of it shorter.
    const others = (own) => JSON.stringify(wasm.getFieldList().filter(({ fieldId }) => fieldId !== own)
      .map(({ fieldType, command, startCharIdx, endCharIdx }) => [fieldType, command, endCharIdx - startCharIdx]));
    // As the engine does it, or with the words set apart where that is refused.
    const doing = (plainly, target, own, start, end, act) => {
      const before = others(own);
      try {
        return plainly();
      } catch (error) {
        if (!held.test(String(error?.message ?? error))) throw error;
        if (linksOf(target).some((one) => one.fieldId !== own && one.start < end && start < one.end)) throw new Error("겹치는 링크");
        // Laid out once, at its end.
        wasm.runInBatch(() => apart(wasm, target, start, end, act));
        const made = linksOf(target).find((one) => one.start === start)?.fieldId;
        if (others(made) !== before) throw new Error("another field was cut");
        return made;
      }
    };
    wasm.insertHyperlink = (target, start, end, uri) => {
      const to = meant(uri), make = (where, from, until) => engine.insertHyperlink(where, from, until, to);
      return doing(() => make(target, start, end), target, null, start, end, (alone) => make(alone, 0, end - start));
    };
    for (const name of ["updateHyperlink", "replaceHyperlinkText", "removeHyperlink"]) {
      wasm[name] = (target, id, ...given) => {
        const how = name === "updateHyperlink" ? [meant(given[0])] : given;
        const link = linksOf(target).find((one) => one.fieldId === id);
        const there = (alone) => engine[name](alone, linksOf(alone)[0].fieldId, ...how);
        return doing(() => engine[name](target, id, ...how), target, id, link?.start ?? 0, link?.end ?? 0, there);
      };
    }
  };
  const dress = () => {
    const { wasm, getInputHandler } = window.leafenServices?.() ?? {}, input = getInputHandler?.();
    if (wasm?.insertHyperlink && !dressed.has(wasm)) (dressed.add(wasm), dressEngine(wasm));
    if (!input?.executeOperation || dressed.has(input)) return;
    dressed.add(input);
    window.rhwpStudio?.links?.setHandler(({ uri }) => {
      hand(uri);
      return true;
    });
    const execute = input.executeOperation, bound = input.withCommandErrorBoundary;
    input.executeOperation = (asked) => (asked?.operationType === "visitHyperlink" ? undefined : execute.call(input, asked));
    input.withCommandErrorBoundary = (kind, act) => {
      try {
        return bound.call(input, kind, act);
      } catch (error) {
        if (error?.name === "StudioCommandError") {
          const why = String(error.cause?.message ?? error.cause ?? "");
          said = reasons.find(([refused]) => refused.test(why))[korean ? 1 : 2];
          error.message = said;
        }
        throw error;
      }
    };
  };
  // The press that follows a link, and the one that makes it, are heard here first.
  for (const kind of ["mousedown", "keydown", "focusin"]) window.addEventListener(kind, dress, true);
  // The studio's own line of it comes right after, and says nothing new under a window that says why.
  window.addEventListener("rhwp-command-error", ({ detail }) => queueMicrotask(() => {
    const line = [...document.querySelectorAll('[role="status"][aria-live="polite"]')].at(-1);
    if (detail?.recovery !== "succeeded" || !said || !line) return;
    if ([...document.querySelectorAll('[role="alert"]')].some((one) => one.checkVisibility() && one.textContent === said)) line.remove();
    else line.firstElementChild.textContent = said;
  }));
})();
