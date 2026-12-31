// A presentation's notes, written in the pane under the slide, are in the file as it is saved. The engine puts them in
// the presentation only as the pane is left — by a press on the slide, by Escape, by another slide —, and says nothing
// of them till then: a file saved, downloaded, printed, shown or shared meanwhile was without them, and left right after
// it lost them, while everything said that it was saved.
//
// So what is written there is told as a change like any other as it is written, and before whatever gives the file away
// the notes are put in: the pane is left and come back to at once, the caret where it was and what was chosen chosen
// again. It is had draw that between two of the browser's pictures (late-keys.js), so nothing of it is seen, and no key
// comes in between; a letter still being put together — Korean, Japanese, Chinese — is taken away and given back as it
// was, its input method none the wiser.
import { drawAtOnce, letterAside, takenByEngine, toldByPage } from "./late-keys.js";
import { asHavingKeys, boxControl, caretAmong, caretWith, chooseAgain, chosenWords, overChosen, pressNotesWhole, toldInPane } from "./notes-pane.js";
import { stepsInNotes } from "./notes-steps.js";
import { keepNotesKeys } from "./pane-keys.js";
import { undoesBy } from "./undo-keys.js";
import { drawUnseen } from "./unseen.js";

/** The commands that give the presentation as it is: to be saved, kept as something else, printed or shown. */
const gives = /^(?:file\.(?:save|saveBytes|saveAs|export|print|render)|app\.(?:save|export|print)|show\.|view\.slideShow)/u;
/** Those that take back what was done last, or do it again. */
const steps = /^edit\.(?:undo|redo)$/u;
/** What only goes about in the notes, or in the page: it writes nothing. */
const writesNothing = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Escape", "Tab"]);
/** The keys that go about in the words, and those of them that go towards their start. */
const goes = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
const goesBack = new Set(["ArrowLeft", "ArrowUp", "Home", "PageUp"]);
/** A hand that went up less than this stayed on its line. */
const onLine = 8;
/**
 * Not written in for so long, the notes are put in: that is one step to undo (notes-steps.js). The office's own page
 * saves as long after the last key, which puts them in; a page's file is saved by its button alone, and all that was
 * written in its notes till then was one step. A save sooner than that, as the one kept on the device while they are
 * typed, parts nothing: all that was put in from one rest to the next is one step (one-step.js).
 */
const rests = 2_000;
/** Two presses within this long are a double press, which chooses a word: the way back to the caret is one. */
const twice = 400;
/** Where in the pane it is pressed for its caret to be put by the keys then, as shares of its width: so far from the press before that the two are no double one. */
const elsewhere = [0.3, 0.7];
/** How far under the pane's top its first line surely is, in the engine's points. */
const firstLine = 14;
/** The caret stands at the left of the box the engine types through, and this much above it: it is put under its foot. */
const aboveFoot = 4;

/** Where the box never stands. */
const aside = "-9999px";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Has the engine draw `times` over, at once, each time once what it was asked for has reached it: its answers come later, by themselves. */
async function draw(times) {
  for (let drawings = 0; drawings < times; drawings += 1) {
    for (let promises = 0; promises < 16; promises += 1) await null;
    drawAtOnce();
  }
}

/** Has the engine's notes kept, once it is ready: `canvas` is what it is drawn on, and tells its page of a change by its own event. */
export function keepNotes(canvas, control) {
  const { request, uiInspect } = control;
  const ask = (...asked) => void request.apply(control, asked).catch(() => undefined);
  // The page as the engine last told of it; whether something is written in the pane that the presentation hasn't; when
  // the engine was last pressed, and where the hand is.
  let seen = null, written = false, pressedAt = 0, hand = null, putting = null;
  // Where from the canvas' left it was pressed then.
  let pressedX = 0;
  // Where the button went down, while it is held, and whether what is chosen was chosen towards the words' start.
  let holding = null, leftward = false;
  // Where the slide itself was pressed last, null for a press elsewhere: a large one scrolled, the box of its words stands where they are, beside it.
  let slidePress = null;
  const onSlide = () => slidePress !== null && within(slidePress);
  // The box the engine types through: it stands where the notes are written, with the page's own window over it too.
  const box = () => canvas.parentElement?.querySelector(":scope > input") ?? null;
  // The box stays where it stood last once nothing is written in any: the engine's canvas has the keys then, whatever of
  // the page's own takes them after.
  let letGo = false;
  window.addEventListener("focusin", ({ target }) => {
    if (target === canvas) letGo = true;
    else if (target === box()) letGo = false;
  }, true);
  /** Where the keys go, in the engine's own points, where that is the pane; null where it isn't. */
  const caretNow = () => {
    const field = box();
    if (letGo || !field || !seen?.canvasRect || !seen.ui?.notes || seen.dialog || seen.showing || seen.backstage) return null;
    const [left, top, width, height] = seen.canvasRect, page = canvas.getBoundingClientRect(), at = field.getBoundingClientRect();
    const x = at.x - page.x, y = at.y - page.y;
    return y > top + height && x >= left && x <= left + width ? { x, y: Math.min(y - aboveFoot, page.height - 1) } : null;
  };
  /**
   * The same where the pane has the keys and its caret isn't seen in it: words longer than the pane put in at once leave it
   * under the pane's foot, and a hand that goes about in them anywhere.
   */
  const hiddenCaret = () => (written && !letGo && !onSlide() && box() && seen?.canvasRect && seen.ui?.notes && !seen.dialog && !seen.showing && !seen.backstage
    ? { x: seen.canvasRect[0], y: Infinity } : null);
  /**
   * Where the pane is pressed for a caret there: a press under its foot, or over its top, went to no words, and all that
   * was typed after it was lost.
   */
  const inSight = ({ x, y }) => {
    const [left, top, width, height] = seen.canvasRect, over = top + height;
    return y > over && y < over + (seen.ui.notesHeight ?? 0) - aboveFoot ? { x, y } : { x: left + width / 2, y: over + firstLine };
  };
  /** Whether the keys go to a box beside the slide, or of a window of the engine's, and not to the slide's own words. */
  const besideSlide = () => {
    const field = box();
    if (letGo || !field || !seen?.canvasRect || seen.showing || seen.backstage || over === placeOf(field)) return false;
    const page = canvas.getBoundingClientRect(), at = field.getBoundingClientRect();
    return Boolean(seen.dialog) || (!onSlide() && !within({ x: at.x - page.x, y: at.y - page.y }));
  };
  const within = ({ x, y }) => {
    const [left, top, width, height] = seen.canvasRect;
    return x >= left && x <= left + width && y >= top && y <= top + height;
  };
  /** Where the box stood as it was last found over what is chosen on the slide, null where it wasn't. */
  let over = null;
  const placeOf = (field) => field && `${field.style.left} ${field.style.top}`;
  const { execute } = control, chosenHere = async (now) => {
    const is = await overChosen(canvas, box(), (...asked) => execute.apply(control, asked), await now).catch(() => false);
    over = is ? placeOf(box()) : null;
    return is;
  };
  // Whether the keys went to the pane as last looked: where the box stands says so, but for one over what is chosen on the slide.
  let there = false;
  const inspect = async () => {
    seen = await uiInspect.call(control).catch(() => null);
    if (caretNow() && !there) {
      // The box takes its place in the drawing after the one something was chosen in.
      await draw(2);
      seen = await uiInspect.call(control).catch(() => null);
    }
    there = caretNow() !== null && !(await chosenHere(seen));
  };
  const tell = () => canvas.dispatchEvent(new CustomEvent("deckcraft:dirty", { detail: { dirty: true } }));
  const inPane = () => {
    if (written || !there || !caretNow()) return;
    written = true;
    tell();
  };
  // As the engine last told of the page, or as it tells now: a save asked for meanwhile waits for that, or it went
  // without the letter that had just ended.
  let looking = null, resting = 0, composing = false;
  // What is written from one rest to the next, `on` while the presentation hasn't all of it; and when a key last wrote.
  let run = { on: false }, wroteAt = 0;
  const look = ({ timeStamp }) => {
    // As it was typed: a busy page hears of two keys further apart, or nearer.
    if (timeStamp - wroteAt >= rests) run = { on: false };
    wroteAt = timeStamp;
    run.on = true;
    inPane();
    if (!written) looking ??= inspect().then(inPane).finally(() => (looking = null));
    clearTimeout(resting);
    // A letter being put together is still being written: its end is heard here too.
    resting = setTimeout(() => void (written && !composing && put(false).catch(() => undefined)), rests);
  };
  // What is chosen in the pane, while it is shut and come back to: whoever asks meanwhile is told that.
  let chosen = null;
  // From here to the caret's coming back nothing is waited for but promises, which no key comes in between of.
  // `anew`, the pane shows notes that are others by now: the caret is put before the words it says are after it.
  const putNow = async (leaves, anew = null) => {
    if (!written && anew === null) return;
    // The last keys first: the caret stands where they left it only once they are drawn.
    await draw(1);
    const caret = caretNow() ?? hiddenCaret(), field = box();
    const letterBack = caret && letterAside();
    const words = caret && !letterBack && !leaves && anew === null ? chosenWords(canvas, field) : "";
    chosen = words;
    // With one of the page's own menus open over the pane too, the caret, and what is chosen, are where they were.
    const letKeysGo = caret && !leaves && anew === null ? asHavingKeys(canvas, field) : () => undefined;
    // Without its pane the engine lets go of the keys, or takes them to its canvas, and the letter with them: they stay
    // where they are.
    for (const one of [field, canvas]) for (const name of ["blur", "focus"]) one[name] = () => undefined;
    try {
      const at = letterBack ? caretNow() ?? caret : caret;
      const among = caret && !leaves && anew === null ? await caretAmong(canvas, field, () => draw(1), words, leftward) : null;
      const putIn = anew === null ? control.steps?.more(run) : null;
      for (const notes of [false, true]) {
        ask("ui.set", { notes });
        await draw(2);
      }
      written = run.on = false;
      // Where the caret isn't seen — scrolled away from — the notes go in all the same.
      const back = async () => {
        const [left, , width] = seen.canvasRect;
        const press = anew === null ? inSight(at) : { y: inSight(at).y, x: elsewhere.map((share) => left + width * share).find((x) => Math.abs(x - pressedX) > width / 6) };
        pressedAt = performance.now();
        pressedX = press.x;
        // The box is put at the caret anew once the pane has the keys: moved aside, it tells when.
        const stood = field.style.left;
        field.style.left = aside;
        ask("ui.click", press);
        for (let drawings = 0; drawings < 10 && field.style.left === aside; drawings += 1) await draw(1);
        if (field.style.left === aside) field.style.left = stood;
        // Till it has had them for a drawing or two, an arrow goes from box to box and not in its words.
        await draw(3);
        if (among ?? anew) await caretWith(canvas, field, among ?? anew, () => draw(1));
        if (words) await chooseAgain(canvas, field, words, leftward, () => draw(2));
        if (hand) ask("ui.move", hand);
      };
      // To a page about to go there is no coming back; one that stays after all has it a moment later.
      if (caret && leaves) setTimeout(() => void back(), twice);
      else if (caret) await back();
      putIn?.();
    } finally {
      chosen = null;
      for (const one of [field, canvas]) for (const name of ["blur", "focus"]) delete one[name];
      letKeysGo();
      letterBack?.();
      // The letter isn't in what is saved now, which whoever says that all is saved asks (office-web's composing.ts).
      canvas.toggleAttribute("data-letter-out", Boolean(letterBack));
    }
  };
  // Whoever asks meanwhile where the person is hears of the page with its pane back, not of the one without.
  let without = null;
  const unseen = (leaves, anew) => (without = drawUnseen(() => putNow(leaves, anew)).finally(() => (without = null)));
  control.uiInspect = (...asked) => (without ? without.catch(() => undefined).then(() => control.uiInspect(...asked)) : uiInspect.apply(control, asked));
  // Nor is the pane taken from under a hand choosing words in it, or given back to one that has just left it.
  const untilLetGo = async (after = twice) => {
    for (let waits = 1; waits > 0;) {
      waits = holding ? 50 : pressedAt + after - performance.now();
      if (waits > 0) await sleep(waits);
    }
  };
  /** Puts what is written in the presentation; as the page is left (`leaves`) whatever another still waits for. */
  const put = (leaves) => leaves ? unseen(true) : (putting ??= (async () => {
    await untilLetGo();
    // What waits behind a paste goes in first (keys-held.js).
    await control.pastes?.settled();
    await inspect();
    await untilLetGo();
    await unseen(false);
  })().finally(() => (putting = null)));
  const step = stepsInNotes(canvas, control, {
    inPane: () => Boolean(caretNow()) && !onSlide() && over !== placeOf(box()),
    // Asked for by a key, which is one of what waits behind a paste: that isn't waited for here.
    putIn: async () => {
      await looking;
      if (!written) return;
      await untilLetGo();
      await inspect();
      await without;
      await unseen(false);
    },
    showAnew: async (after) => {
      await untilLetGo(0);
      await without;
      await unseen(false, after);
    },
  });
  for (const name of ["execute", "request"]) {
    const own = control[name];
    control[name] = function (command, ...rest) {
      if (command === "file.info") return own.call(this, command, ...rest).then((facts) => (written && facts ? { ...facts, dirty: true } : facts));
      if (steps.test(command)) {
        const asked = () => {
          // What is written after it is another step, however soon.
          run = { on: false };
          return step(() => own.call(this, command, ...rest));
        };
        return written || looking ? control.notesIn().then(asked, asked) : asked();
      }
      if (!gives.test(command)) return own.call(this, command, ...rest);
      const { leaves, ...given } = rest[0] ?? {};
      const asked = () => (rest.length ? own.call(this, command, given, ...rest.slice(1)) : own.call(this, command));
      if (!written && !putting && (leaves || !looking)) return asked();
      return Promise.resolve(leaves ? null : looking).then(() => put(Boolean(leaves))).catch(() => undefined).then(asked).finally(() => written && setTimeout(tell));
    };
  }
  const its = (event) => takenByEngine(event.target) && !toldByPage(event) && !toldInPane(event);
  window.addEventListener("keydown", (event) => {
    if (!its(event)) return;
    if (goes.has(event.key)) leftward = event.shiftKey && goesBack.has(event.key);
    else if (event.ctrlKey || event.metaKey) leftward = false;
    if (event.key === "Escape") written = false;
    else if (!writesNothing.has(event.key) && !undoesBy(event)) look(event);
  }, true);
  window.addEventListener("compositionstart", (event) => its(event) && (composing = true), true);
  window.addEventListener("compositionend", (event) => {
    if (!its(event)) return;
    composing = false;
    canvas.removeAttribute("data-letter-out");
  }, true);
  for (const kind of ["input", "paste", "cut", "compositionend"]) window.addEventListener(kind, (event) => its(event) && look(event), true);
  window.addEventListener("pointerdown", (event) => {
    if (!its(event)) return;
    pressedAt = performance.now();
    there = false;
    pressedX = event.clientX - canvas.getBoundingClientRect().x;
    if (event.button === 0) {
      holding = { x: event.clientX, y: event.clientY };
      const page = canvas.getBoundingClientRect(), at = { x: event.clientX - page.x, y: event.clientY - page.y };
      slidePress = seen?.canvasRect && within(at) ? at : null;
    }
    // Pressed anywhere else, the pane is left, and the engine puts them in itself.
    if (written) setTimeout(() => void inspect().then(() => caretNow() || (written = false)), 60);
  }, true);
  window.addEventListener("pointerup", ({ clientX, clientY }) => {
    if (holding) leftward = clientY < holding.y - onLine || (clientY <= holding.y + onLine && clientX < holding.x);
    holding = null;
  }, true);
  for (const kind of ["pointercancel", "blur"]) window.addEventListener(kind, () => (holding = null));
  window.addEventListener("pointermove", ({ target, clientX, clientY }) => {
    const { x, y } = canvas.getBoundingClientRect();
    hand = target === canvas ? { x: clientX - x, y: clientY - y } : null;
  }, { capture: true, passive: true });
  const { words, ...does } = boxControl(canvas);
  control.inBox = { ...does, words: () => chosen ?? words(), overChosen: () => chosenHere(uiInspect.call(control)) };
  // After what listens here: a press handed on lower down is one all the same. What it asks of the page is known here too.
  pressNotesWhole(canvas, control, (now) => (seen = now));
  keepNotesKeys(canvas, { beside: besideSlide, inNotes: control.inNotes, write: control.inBox.paste });
}
