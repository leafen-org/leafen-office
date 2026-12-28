// What the Hangul studio has of its file at the moment its page is left, handed to the page around it. The studio answers
// by messages alone, and an answer asked for as the page goes comes too late: what was typed in the moment before went
// with it. The browser asks the studio's frame too whether it may be left, and there the file is written out at once and
// told to the page, which puts it on this device (hangulLeaves.ts) before it is gone. The page hands this script to the
// frame beside the studio's own (hangulFrame.ts); nothing of the studio's or its engine's is changed.
(() => {
  if (window.parent === window) return;
  /**
   * How long the frame holds its answer once the file is told (ms). Chrome has it in a process of its own, and closed the
   * page before what was told had come there: 2 of 10 came with no wait, all of 10 with 10 ms, of ten megabytes too.
   */
  const holds = 25;
  /**
   * A file written out within this (ms) is told at each change too, for the page to have it already as it goes: where
   * the two share a process, as in Safari's engine, a busy computer now and then closed the page before it had heard.
   * One that takes longer several times on end is told as the page goes alone.
   */
  const quickly = 12, several = 3;
  let services = null, as = null, quick = false, slow = 0;
  // The changes counted here, how many of them the page has kept, and those the file last told of had, and as it went.
  let count = 0, kept = 0, given = 0, told = -1;
  // Asked whether it may be left, and nothing pressed since: what is still put in then is told of too.
  let leaving = false, soon = false;
  /** The file as a save writes it (hangul.ts savedBytes): shut by its password where it has one. */
  const written = ({ wasm }) => {
    const whole = () => {
      const { recovered, pageCountBefore, pageCountAfter } = JSON.parse(wasm.exportHwpVerify());
      return recovered && pageCountBefore === pageCountAfter;
    };
    const name = as.hwpx || !whole() ? "exportHwpx" : "exportHwp";
    return as.password === undefined ? wasm[name]() : wasm[`${name}WithPasswordAndReport`](as.password).bytes;
  };
  /** Tells the page the file as it is, where it hasn't all of it: whether it did. `goes`, the page may be gone next. */
  const tell = (goes) => {
    if (!as || count === kept || count === (goes ? told : given)) return false;
    const began = performance.now();
    try {
      const file = written(services), bytes = file.byteLength === file.buffer.byteLength ? file : file.slice();
      given = count;
      if (goes) told = count;
      window.parent.postMessage({ leafenLeaves: "left", bytes, count, goes }, "*", [bytes.buffer]);
      slow = performance.now() - began > quickly ? slow + 1 : 0;
      quick &&= slow < several;
      return true;
    } catch {
      // It can't be written now: what the page has of it stays.
      return false;
    }
  };
  window.addEventListener("beforeunload", () => {
    leaving = true;
    if (!tell(true)) return;
    for (const until = performance.now() + holds; performance.now() < until;);
  });
  // Put away, a page may be stopped with nothing more asked of it.
  document.addEventListener("visibilitychange", () => document.hidden && tell(true));
  for (const kind of ["pointerdown", "keydown"]) window.addEventListener(kind, (event) => event.isTrusted && (leaving = false), true);
  const starts = () => {
    const now = window.leafenServices?.() ?? null;
    if (services || !now?.eventBus || !now.wasm) return;
    services = now;
    services.eventBus.on("document-mutated", () => {
      count += 1;
      if (soon || !(leaving || quick)) return;
      soon = true;
      // Once all that goes in at once has.
      queueMicrotask(() => {
        soon = false;
        tell(leaving);
      });
    });
  };
  window.addEventListener("message", (event) => {
    const asked = event.source === window.parent ? event.data?.leafenLeaves : null;
    if (!asked) return;
    event.stopImmediatePropagation();
    starts();
    if ("as" in asked) as = services && asked.as;
    if (asked.start) (kept = given = count), (quick = Boolean(asked.small));
    if (typeof asked.kept === "number") kept = Math.max(kept, asked.kept);
    if (asked.mark) window.parent.postMessage({ leafenLeaves: "mark", mark: asked.mark, count }, "*");
  }, true);
})();
