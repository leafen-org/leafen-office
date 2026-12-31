// What the Hangul studio has of its file at the moment its page is left, handed to the page around it. The studio answers
// by messages alone, and an answer asked for as the page goes comes too late: what was typed in the moment before went
// with it. The browser asks the studio's frame too whether it may be left, and there the file is written out at once and
// told to the page, which puts it on this device (hangulLeaves.ts) before it is gone. The page hands this script to the
// frame beside the studio's own (hangulFrame.ts); nothing of the studio's or its engine's is changed.
(() => {
  if (window.parent === window) return;
  /**
   * How long the frame holds its answer once the file is told (ms). Where it has a process of its own, as in Chrome, the
   * page hears it meanwhile, through the port: what a window is told by another waits till that is done with all it does.
   */
  const holds = 25;
  /**
   * Where the two share a process, as in Safari's engine, the page hears nothing meanwhile, and a busy computer now and
   * then closed it before it had heard. There it is told a small file written out within this (ms) at each change too,
   * and has it already as it goes. One that takes longer several times on end, as it opens or later, is told as the page
   * goes alone.
   */
  const quickly = 12, several = 3;
  let services = null, as = null, port = null, apart = false, quick = false, slow = 0;
  // The changes counted here, how many of them the page has kept, and those the file last told of had, and as it went.
  let count = 0, kept = 0, given = 0, told = -1;
  // The last of them that was no letter typed, and how many there were as an HWP was last seen to have all of the document:
  // it has after letters alone what it had before them, and to see it takes ten times as long as writing it out.
  let other = 0, seen = -1;
  // Asked whether it may be left, and nothing pressed since: what is still put in then is told of too.
  let leaving = false, soon = false;
  /** The file as a save writes it (hangul.ts savedBytes): shut by its password where it has one. */
  const written = ({ wasm }) => {
    const whole = () => {
      if (other <= seen) return true;
      const { recovered, pageCountBefore, pageCountAfter } = JSON.parse(wasm.exportHwpVerify());
      const is = recovered && pageCountBefore === pageCountAfter;
      seen = is ? count : -1;
      return is;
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
      const said = { leafenLeaves: "left", bytes, count, goes };
      if (apart) port.postMessage(said, [bytes.buffer]);
      else window.parent.postMessage(said, "*", [bytes.buffer]);
      slow = performance.now() - began > quickly ? slow + 1 : 0;
      quick &&= slow < several;
      return true;
    } catch {
      // It can't be written now: what the page has of it stays.
      return false;
    }
  };
  /** Sees whether the file is written out in time as it opens: found out with the first letters, they waited for it. */
  const tries = () => {
    for (let late = 0; quick; quick = (late += 1) < several) {
      const began = performance.now();
      try {
        written(services);
      } catch {
        return;
      }
      if (performance.now() - began <= quickly) return;
    }
  };
  const busy = (long) => {
    for (const until = performance.now() + long; performance.now() < until;);
  };
  window.addEventListener("beforeunload", () => {
    leaving = true;
    if (tell(true)) busy(holds);
  });
  // Put away, a page may be stopped with nothing more asked of it.
  document.addEventListener("visibilitychange", () => document.hidden && tell(true));
  for (const kind of ["pointerdown", "keydown"]) window.addEventListener(kind, (event) => event.isTrusted && (leaving = false), true);
  /** Whether what is changed now is letters typed, or taken back, alone: the studio does it within the event itself. */
  const typed = ({ type, inputType, key, metaKey, ctrlKey } = {}) => type === "input"
    ? /^(insert(CompositionText|FromComposition|Text)|deleteCompositionText)$/.test(inputType)
    : type === "keydown" && !metaKey && !ctrlKey && ["Backspace", "Delete", "Enter", "Tab"].includes(key);
  const starts = () => {
    const now = window.leafenServices?.() ?? null;
    if (services || !now?.eventBus || !now.wasm) return;
    services = now;
    window.leafenTyped?.starts(now);
    services.eventBus.on("document-mutated", () => {
      count += 1;
      const letters = typed(window.event);
      if (!letters) other = count;
      window.leafenTyped?.changed(count, letters);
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
    if (asked.start) (kept = given = count), ([port] = event.ports);
    // Whether the page goes on while the frame is at something: by when it heard these two.
    if (asked.busy) {
      port.postMessage({ leafenLeaves: "busy" });
      busy(asked.busy);
      port.postMessage({ leafenLeaves: "done" });
    }
    if (asked.told) (apart = asked.told === "apart"), (quick = asked.told === "each");
    if (asked.opened && as) tries();
    if (typeof asked.seen === "number") seen = asked.seen;
    if (typeof asked.kept === "number") window.leafenTyped?.kept((kept = Math.max(kept, asked.kept)));
    if (asked.mark) window.parent.postMessage({ leafenLeaves: "mark", mark: asked.mark, count, whole: other <= seen, now: performance.now() }, "*");
  }, true);
})();
