// Where a person looks in a document stays while the word processor is asked something. It brings the caret back into its
// view with every command but a few, whatever the command does: with one that only asks — a list's marks, the headings, the
// fonts a save needs — too. The page asks such things by itself after each key and press, and as it saves, so a person who
// had written somewhere and gone on to read was thrown back to where they had written.
//
// It scrolls by a distance alone, and says where it is only some drawings later. So where the caret is out of view, a
// question goes between two scrolls: the caret brought into view, the question, and as far back again, drawn in one go, of
// which the browser shows the end. The engine has nothing to bring into view then, and the page is where it was to the
// pixel, whatever the person scrolls meanwhile. How far, the caret's place tells, which is asked for first: it needn't be
// exact, as long as the caret comes into view and the document isn't scrolled past its ends.
//
// Who reads where something stands in the view, to scroll to it or press it there, does that between two such questions
// (`inPlace`): with one of them in the middle of it, the comment gone back to for the next letter (written-beside.js) was
// scrolled past and the document pressed instead, and what was typed on was written over the words it is on.
import { drawAtOnce, takenByEngine } from "./late-keys.js";

/** What only asks something, hands it a font or takes one away, or says how its marks are drawn. */
const asks = new Set(["arrange.selectionPane", "developer.control", "edit.undoHistory", "equation.get", "fields.selected", "font.add", "font.list",
  "font.missing", "font.remove", "layout.section", "link.targets", "list.get", "outline.state", "references.sources", "review.changes", "review.comments",
  "review.suggestions", "review.trackingOptions", "review.wordCount", "styles.inspect", "styles.list"]);
const onlyAsks = (name, given) => asks.has(name) || (name === "table.properties" && !Object.keys(given ?? {}).length);
/** What the engine brings nothing into view with; and of these, what leaves everything where it is. */
const leavesView = /^(?:ui|view|document|draw|file)\.|^format\.state$/u;
const movesNothing = /^(?:document|file)\.|^(?:view|format)\.state$|^ui\.inspect$/u;

/**
 * How the engine lays its view out, in the page's points: how near the view's top and bottom, and its sides, it lets the
 * caret stand; what is between two pages, before the first and after the last; and its ruler over them.
 */
const edge = 60, side = 42, between = 18, ruler = 18;
/** The longest a question waits for the caret's place, as while the person goes on scrolling at the document's end. */
const most = 3_000;
/** How long the caret's place is good for where nothing came since that moves it, as others' writing may. */
const good = 500;
/** What was scrolled this long before the caret's place was asked for may be in what is answered, or not yet. */
const drawnBy = 100;
/** The document's ends are told to a hair: as near them is as good. */
const hair = 2;

const within = (value, least, greatest) => Math.max(least, Math.min(greatest, value));
/**
 * How far to scroll for the caret, `size` long at `at`, to stand well between `from` and `to`: the middle, or as near it as
 * the document's ends let it, `back` and `on` being as far as it goes either way, but for `loose`, what may be off. Null
 * where that isn't told well enough to bring it there. In whole points: of anything less the engine has some left as it
 * scrolls back, and the letters stand on the page a hair off.
 */
function farFrom(at, size, from, to, back, on, loose) {
  const stands = (by) => at + by >= from + loose && at + by + size <= to - loose;
  if (stands(0) || on <= back) return 0;
  const by = (short) => Math.trunc(within((from + to - size) / 2 - at, Math.min(0, back + short), Math.max(0, on - short)));
  if (stands(by(loose + hair))) return by(loose + hair);
  return loose ? null : by(0);
}

/** How far the caret is from the middle of the view, across and down, 0 where it is in view: null where the engine doesn't say, or shows something else. */
function caretAway({ canvasRect, pages, pageIndexes, caret, dialogs, ui }, { pages: sizes, caret: at }, view, scrolled) {
  if (!canvasRect || !pages?.length || !at || dialogs?.length || ui?.backstage || view.multiPage) return null;
  const [left, top, width, height] = canvasRect, scale = pages[0][3] / sizes[pageIndexes[0]].h, wide = pages[0][2];
  const x = pages[0][0] + scrolled.x, y = pages[0][1] + scrolled.y;
  const down = (many) => sizes.slice(0, many).reduce((sum, { h }) => sum + h * scale + between, 0);
  // Where the first page begins and the last ends, and the caret, as they stand now.
  const first = y - down(pageIndexes[0]), last = first + down(sizes.length) - between;
  const caretX = caret ? caret.x + scrolled.x : x + at.x * scale, caretY = caret ? caret.y + scrolled.y : first + down(at.page) + at.y * scale;
  const above = between + (view.ruler && view.mode === "print" ? ruler : 0);
  return {
    x: farFrom(caretX, 0, left + side, left + width - side, left + width - between - (x + wide), left + above - x, scrolled.loose.x),
    y: farFrom(caretY, caret?.h ?? at.h * scale, top + edge, top + height - edge, top + height - between - last, top + above - first, scrolled.loose.y),
  };
}

/** What is asked is with the engine a few promises after. */
const handed = async () => {
  for (let promises = 0; promises < 16; promises++) await null;
};
const drawing = () => new Promise((done) => requestAnimationFrame(done));

/**
 * Has the word processor leave its view where it is as it is asked something: `control` is its own, once it says it is
 * ready. Puts on it what has it do so with all that `work` gives it at once (`still`): what is done elsewhere than where
 * the caret is, and puts it back; and what has `work` the view to itself (`inPlace`), by the engine's own calls it is given.
 *
 * It goes over what gives the document its keys back after a press beside its words (keys-after-press.js), and so comes
 * after it: where the caret is, that one tells only once the document has the keys. The other way round, a question asked
 * right after a press on the bar the document is scrolled by scrolled it while its keys were on their way: the view went
 * to the caret, and what was typed at once was lost.
 */
export function keepView(control) {
  const own = { execute: control.execute, request: control.request };
  const give = (way, what) => own[way].apply(control, what);
  /** The engine's own calls, for whoever has the view to itself: none of them waits here. */
  const engine = { execute: (...what) => give("execute", what), request: (...what) => give("request", what), uiInspect: () => uiInspect.call(control) };
  // Whether the caret may be out of view: once the person has scrolled, or pressed at the view's edge, till it is seen in it.
  let away = false;
  // The view on the page, as it was seen last.
  let rect = null;
  // Told whoever asks: it is another as a pane opens beside the document, or its cards, and a press on the bar at its end was none at its edge.
  const { uiInspect } = control;
  control.uiInspect = async () => {
    // Between a question's two scrolls nothing stands where it is told to.
    if (scrolling) await before;
    const seen = await uiInspect.call(control);
    rect = seen.canvasRect ?? null;
    return seen;
  };
  // Whether the pointer is over the document, and a button of it held.
  let over = false, held = false;
  // How often anything came that moves the caret or the view otherwise; how often it had as the engine had to draw; and, with when and how far away it was, as the caret's place was asked last.
  let acts = 0, drawnTo = 0, known = { acts: 0, moment: -most, by: null };
  // What was scrolled lately, and when.
  let scrolls = [];
  // Whether what is given now is to leave the view; what waits for the caret's place, and the questions before it; and whether what is given now goes with it, or with a command just given.
  let stays = false, waiting = null, before = Promise.resolve(), joins = false, commanded = false;
  // Whether a question is between its two scrolls; and whether someone has the view to itself.
  let scrolling = false, taken = false;
  const forNow = (over) => void setTimeout(over);

  const its = ({ target }) => target instanceof Element && takenByEngine(target);
  const hear = (kinds, heard) => kinds.forEach((kind) => window.addEventListener(kind, (event) => its(event) && heard(event), { capture: true, passive: true }));
  hear(["wheel"], ({ deltaX, deltaY, deltaMode, ctrlKey, metaKey, shiftKey }) => {
    // In one drawing with a letter, a press or a command, which bring the caret into view, what is scrolled is lost: they
    // are drawn first, which with a comment's card open may take the drawing after too.
    if (drawnTo !== acts) for (let drawings = 0; drawings < 2; drawings += 1) drawAtOnce();
    // Zoomed by it, or scrolled across or by lines: how far, the engine alone says.
    if (deltaMode || ctrlKey || metaKey || shiftKey) acts += 1;
    drawnTo = acts;
    away = true;
    const now = performance.now();
    scrolls = [...scrolls.filter(({ at }) => now - at < most), { at: now, x: -deltaX, y: -deltaY }];
  });
  // The caret goes where it is pressed: near the view's edge it is as good as out of it. Dragged there, the document scrolls, as it does by its bar.
  const pressed = ({ target, clientX, clientY }) => {
    acts += 1;
    const box = target.getBoundingClientRect(), x = clientX - box.x, y = clientY - box.y;
    away ||= !rect || x < rect[0] + 2 * side || x > rect[0] + rect[2] - 2 * side || y < rect[1] + 2 * edge || y > rect[1] + rect[3] - 2 * edge;
  };
  hear(["pointerdown", "pointerup"], pressed);
  // Fingers scroll it wherever they are.
  hear(["touchmove"], () => {
    acts += 1;
    away = true;
  });
  hear(["pointermove"], (event) => event.buttons && pressed(event));
  hear(["pointerdown", "pointerup", "pointermove"], ({ buttons }) => {
    over = true;
    held = buttons > 0;
  });
  hear(["mouseleave", "touchend", "touchcancel"], () => (over = false));
  // Let go of wherever that is.
  for (const kind of ["pointerup", "pointercancel"]) addEventListener(kind, () => (held = false), true);
  hear(["keydown", "input", "compositionupdate"], () => (acts += 1));
  addEventListener("resize", () => {
    away = true;
    acts += 1;
  });

  /** How far the view was scrolled since a moment, and how much of that may be counted already, or not yet. */
  const scrolledSince = (moment) => {
    const sum = (some) => some.reduce((all, { x, y }) => ({ x: all.x + x, y: all.y + y }), { x: 0, y: 0 });
    const lately = scrolls.filter(({ at }) => at > moment - drawnBy).map(({ x, y }) => ({ x: Math.abs(x), y: Math.abs(y) }));
    return { ...sum(scrolls.filter(({ at }) => at > moment)), loose: sum(lately) };
  };
  /** How far the caret is out of view, once the engine has all that came before; asked again where anything came meanwhile. Null where it can't be told. */
  const look = async (wanted) => {
    while (wanted()) {
      const at = acts;
      // As good as asked for now.
      if (known.by && known.acts === at && performance.now() - known.moment < good && !scrolls.some((one) => one.at > known.moment - drawnBy)) return known.by;
      // Taken in the drawing after it.
      if (known.acts !== at) await drawing().then(drawing);
      const moment = performance.now();
      const [seen, laid, view] = await Promise.all([control.uiInspect(), give("execute", ["document.layout"]), give("execute", ["view.state"])]);
      if (at !== acts) continue;
      const scrolled = scrolledSince(moment), by = caretAway(seen, laid, view, scrolled);
      known = { acts: at, moment, by };
      if (by && (by.x === null || by.y === null)) {
        known.by = null;
        continue;
      }
      if (by && !by.x && !by.y) away = false;
      return by;
    }
    return null;
  };
  const send = (calls) => {
    for (const { way, what, done, failed } of calls) new Promise((told) => told(give(way, what))).then(done, failed);
  };
  /** Gives the engine what waits as it is, its view going as it goes. */
  const giveWaiting = () => {
    const { calls, late } = waiting;
    clearTimeout(late);
    waiting = null;
    // Scrolled right after it, it is drawn first.
    acts += 1;
    send(calls);
  };
  const drawn = async () => {
    await handed();
    drawAtOnce();
  };
  /** Taken in one drawing, scrolled in the next. */
  const scroll = async (x, y, dx, dy) => {
    void give("request", ["ui.wheel", { x, y, dx, dy }]).catch(() => undefined);
    await drawn();
    await drawn();
  };
  /** Gives the engine what waits with the caret brought into view, and has the view where it was again. */
  const giveInView = async (calls, by) => {
    const [left, top, width, height] = rect, x = left + width / 2, y = top + height / 2;
    // A scroll is nothing to the engine but under the pointer: one elsewhere on the page is told to be over the document meanwhile.
    const elsewhere = !over;
    if (elsewhere) {
      void give("request", ["ui.move", { x, y }]).catch(() => undefined);
      await drawn();
    }
    await scroll(x, y, by.x, by.y);
    send(calls);
    await drawn();
    await scroll(x, y, -by.x, -by.y);
    if (elsewhere) {
      document.querySelector("#wordcraft_canvas")?.dispatchEvent(new MouseEvent("mouseleave"));
      await drawn();
    }
    // A font, and what is done elsewhere, has the words stand otherwise.
    if (!calls.every(({ what: [name, given] }) => name !== "font.add" && (onlyAsks(name, given) || movesNothing.test(name)))) acts += 1;
  };
  const waits = async () => {
    const mine = { calls: [] };
    const late = () => {
      if (mine !== waiting) return;
      if (!taken || document.hidden) giveWaiting();
      else mine.late = setTimeout(late, most);
    };
    mine.late = setTimeout(late, most);
    waiting = mine;
    let by = null;
    // Looked at once more where someone had the view meanwhile.
    for (let turn = null; turn !== before && mine === waiting;) {
      turn = before;
      await turn;
      by = await look(() => mine === waiting).catch(() => null);
    }
    if (mine !== waiting) return;
    // A pointer dragged out of the document is still the engine's.
    if (!by || document.hidden || !(by.x || by.y) || (held && !over)) return giveWaiting();
    clearTimeout(mine.late);
    waiting = null;
    scrolling = true;
    before = giveInView(mine.calls, by).catch(() => undefined).then(() => void (scrolling = false));
  };
  /** Has a call wait, with those given at the same moment, which are asked of the same document. */
  const wait = (way, what) => new Promise((done, failed) => {
    if (!waiting) void waits();
    waiting.calls.push({ way, what, done, failed });
    if (!joins) forNow(() => (joins = false));
    joins = true;
  });

  for (const way of ["execute", "request"]) {
    control[way] = (...what) => {
      const [name, given] = what, leaves = leavesView.test(name), still = stays || onlyAsks(name, given);
      if (waiting && joins && (still || leaves)) return wait(way, what);
      if (still && away && !commanded && !document.hidden) return wait(way, what);
      if (!still && !leaves) {
        // Done where the caret is, which the engine brings into view, and with it what was asked before and right after.
        if (waiting) giveWaiting();
        if (!commanded) forNow(() => (commanded = false));
        commanded = true;
        away = scrolls.some(({ at }) => performance.now() - at < drawnBy);
      } else if (leaves && !movesNothing.test(name)) away = true;
      if (!movesNothing.test(name)) acts += 1;
      return give(way, what);
    };
  }
  control.still = (work) => {
    const was = stays;
    stays = true;
    try {
      return work();
    } finally {
      stays = was;
    }
  };
  control.inPlace = (work) => {
    const done = before.then(() => {
      taken = true;
      return work(engine);
    });
    before = done.catch(() => undefined).then(() => {
      taken = false;
      // The view, and the caret in it, may be elsewhere since.
      away = true;
      acts += 1;
    });
    return done;
  };
}
