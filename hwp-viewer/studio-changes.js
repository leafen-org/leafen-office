// A script of rhwp-studio's page (the build puts it there as leafen-changes.js, after the bridge): each change of the
// document is one the studio counts.
//
// Whoever has the studio in its page — the office's editor, the file window of a page — saves what the studio counts as
// changed (its changeSeq). It counts what is typed, and what its commands do; what a hand does to a picture, a shape or
// a line on the page (its size, its place, its turn), a shape just drawn and what several of its windows apply it only
// drew again, on the event that has the page drawn ("document-changed"). Such a change wasn't saved, nor asked about as
// the page closed, unless something was typed after it. So one drawn again and not counted is counted here, by the event
// the studio's own changes come with ("document-mutated").
//
// The page is drawn again too where nothing changed: a table shows its hidden lines as the caret comes in it, a form's
// field its bounds. So whether something did is told by the file the document makes: as it was when it was last written
// out — or as it was opened —, nothing did. The table's lines, the everyday one, are known by what draws them.
//
// Whoever has the studio in its page asks as the page is left with something not saved, by that count. The studio asked
// too, of what its own Save hadn't written, saved by its page or not: never seen, as its frame may open no window, and
// where the page asked as well the browser wrote an error of the two. It is still told of the leaving, as whatever else
// is in the frame is: what was typed last goes to the page then (../office-web/src/hangul-leaves.js).
(() => {
  if (window.parent === window) return;
  // Heard first: the studio's own listener is put on by its module, after this. What it asks by does nothing.
  window.addEventListener("beforeunload", (event) => {
    const nothing = () => undefined;
    Object.defineProperties(event, { preventDefault: { value: nothing }, returnValue: { get: () => "", set: nothing } });
  }, true);
  const ID = "ext:leafen-services";
  let services = null;
  /** What the studio's commands are given: its events, its engine and the way to what the hands do; null until it has a document. */
  window.leafenServices = () => {
    const automation = window.rhwpStudio?.automation;
    if (!services && automation?.getContext().hasDocument) {
      try { automation.registerCommand({ id: ID, label: ID, execute: (given) => void (services = given) }); } catch { /* registered already */ }
      automation.execute(ID);
    }
    return services;
  };
  // The changes counted, and the file as it was written at one of them: by which of the engine's ways, and what it came to.
  let counted = 0, written = null;
  let wasm = null, eventBus = null;
  let drawsLines = false, countedNow = false, looking = 0, pressed = false, untold = false;
  const sumOf = (bytes) => {
    let one = 0x811c9dc5, other = 0x1234567;
    for (let at = 0; at < bytes.length; at += 1) {
      one = Math.imul(one ^ bytes[at], 0x01000193);
      other = Math.imul(other ^ bytes[at], 0x5bd1e995) ^ (other >>> 13);
    }
    return `${bytes.length}:${one >>> 0}:${other >>> 0}`;
  };
  const writes = { hwp: "exportHwp", hwpx: "exportHwpx" };
  const plain = {};
  const sumAs = (format) => {
    try { return sumOf(plain[format]()); } catch { return null; }
  };
  const noteAs = (format, sum) => void (written = sum && { at: counted, format, sum });
  // Written out with something done and not looked at yet, that is counted first: the file has it, whatever it is for.
  const count = () => {
    untold = false;
    eventBus.emit("document-mutated", "leafen-drawn-again");
  };
  const look = () => {
    looking = 0;
    if (!untold || pressed) return;
    // With changes not written out yet there is something to save as it is.
    if (written?.at !== counted || sumAs(written.format) !== written.sum) count();
    untold = false;
  };
  const lookSoon = () => (looking ||= setTimeout(look, 0));
  // The page is told as it is counted ({ leafenStudio: "changed" }), once for all that comes at once: it asks for the count.
  let telling = false;
  const tellSoon = () => {
    if (telling) return;
    telling = true;
    setTimeout(() => {
      telling = false;
      window.parent.postMessage({ leafenStudio: "changed" }, "*");
    });
  };
  const watch = () => {
    if (wasm) return true;
    const given = window.leafenServices();
    if (!given?.eventBus || !given.wasm) return false;
    ({ wasm, eventBus } = given);
    for (const [format, name] of Object.entries(writes)) {
      plain[format] = wasm[name].bind(wasm);
      wasm[name] = (...how) => {
        if (untold) count();
        const bytes = plain[format](...how);
        noteAs(format, sumOf(bytes));
        return bytes;
      };
      // Shut by a password it is another file each time: what it is made of is what tells.
      const shut = `${name}WithPasswordAndReport`, shuts = wasm[shut]?.bind(wasm);
      if (shuts) wasm[shut] = (...how) => {
        if (untold) count();
        const made = shuts(...how);
        noteAs(format, sumAs(format));
        return made;
      };
    }
    const lines = wasm.setShowTransparentBorders?.bind(wasm);
    if (lines) wasm.setShowTransparentBorders = (shown) => {
      drawsLines = true;
      return lines(shown);
    };
    eventBus.on("document-mutated", () => {
      counted += 1;
      tellSoon();
      untold = false;
      countedNow = true;
      queueMicrotask(() => (countedNow = false));
    });
    // One that says why is a change counted already, laid out again.
    eventBus.on("document-changed", (why) => {
      const lined = drawsLines;
      drawsLines = false;
      if (lined || countedNow || typeof why === "string") return;
      untold = true;
      if (!pressed) lookSoon();
    });
    return true;
  };
  /** The file as it was opened, before anything is done to it. */
  const asOpened = () => {
    if (!watch() || written || counted) return;
    const format = wasm.getSourceFormat?.() === "hwpx" ? "hwpx" : "hwp";
    noteAs(format, sumAs(format));
  };
  const idle = window.requestIdleCallback ?? ((then) => setTimeout(then, 500));
  const coming = setInterval(() => {
    if (!watch()) return;
    clearInterval(coming);
    idle(asOpened, { timeout: 3_000 });
  }, 200);
  // A memo written beside the page goes in the document by its own button: words not put in yet are told of
  // ({ leafenStudio: "draft", holds }), for the page to ask before it closes.
  const memo = ".memo-inline-editor textarea", begun = new WeakMap();
  let holds = false;
  const lookAtMemo = () => setTimeout(() => {
    const now = [...document.querySelectorAll(memo)].some((box) => box.value !== (begun.get(box) ?? ""));
    if (now === holds) return;
    holds = now;
    window.parent.postMessage({ leafenStudio: "draft", holds }, "*");
  }, 50);
  window.addEventListener("focusin", ({ target }) => target instanceof Element && target.matches(memo) && !begun.has(target) && begun.set(target, target.value), true);
  window.addEventListener("input", ({ target }) => target instanceof Element && target.matches(memo) && lookAtMemo(), true);
  for (const kind of ["click", "keyup"]) window.addEventListener(kind, () => holds && lookAtMemo(), true);
  // What is done by a hand is done at its end: a picture dragged is written out once, not at each step of the way.
  for (const kind of ["mousedown", "keydown"]) window.addEventListener(kind, () => {
    asOpened();
    pressed ||= kind === "mousedown";
  }, true);
  for (const kind of ["mouseup", "blur"]) window.addEventListener(kind, () => {
    if (!pressed) return;
    pressed = false;
    if (untold) lookSoon();
  }, true);
})();
