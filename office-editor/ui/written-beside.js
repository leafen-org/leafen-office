// What is being written beside a document — a comment in the card the word processor draws at its line, or in its list of
// them all — is written on however the document is scrolled meanwhile, as in a box of any page's.
//
// The word processor's own boxes have the keys only while they are drawn, and till the mouse is pressed beside them. With
// a comment's card scrolled out of sight every letter typed on was dropped; and pressed on the bar it is scrolled by, the
// document was given the keys (keys-after-press.js), and what was typed on was written over the very words commented on.
//
// So as the document is scrolled from under a box, where its caret stands is kept in mind, and the browser's keys stay in
// the field the engine types through, in which an input method can begin a letter. Once the engine has let the box go it
// is pressed where the caret was: at once where that is in sight as the scrolling rests, and else with the next key, the
// card brought back in sight for it as a browser does; what is typed meanwhile waits for that (keys-held.js), and what the
// page asks the engine, which has the document go to its caret and back, for the press (view-kept.js).
//
// Of many comments close together the last card is put under the view's foot, and has the keys there: nobody sees what is
// typed, and the engine tells no more of its place than that. So it is brought in sight with the first key too.
import { onCanvas, saysAnew } from "./box-keeps.js";
import { beforeKeys, keysWait, passes, pastes } from "./keys-held.js";
import { drawAtOnce, letterOnItsWay, takenByEngine } from "./late-keys.js";
import { endsLetterIn } from "./letterEnds.js";
import { mouseBack } from "./presses-as-made.js";
import { savesBy } from "./writing-done.js";

const modifiers = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);
/** How long nothing is scrolled till the scrolling is over. */
const rests = 250;
/** How often it is asked at the most whether the view stands still: a scroll is eased over some drawings. */
const settles = 20;
/** What the engine leaves between two pages, and how near the view's edge a caret isn't well in sight, in its own points. */
const between = 18, edge = 24;
/** How long the engine may take to have its caret in a box it is pressed in; and where its field is put till then, which it moves to the caret. */
const takes = 1500, away = "-9px";

const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
const drawn = () => frame().then(frame);

/** Where the document begins, in the view: over it by all the pages before the first in sight. */
function startOf({ pages, pageIndexes }, sizes) {
  const [first] = pageIndexes, scale = pages[0][3] / sizes[first].h;
  return { scale, top: sizes.slice(0, first).reduce((top, { h }) => top - h * scale - between, pages[0][1]) };
}

/**
 * Watches the engine on `canvas`: `seen` answers what it told of itself last, and `inPlace` has what it is given do its
 * work with the view to itself, by the engine's own control calls, once it is ready. Answers what a press of the mouse is
 * told to first: whether it was on the bar with something being written, which goes on.
 */
export function writtenBeside(canvas, seen, inPlace) {
  // The place left, with whether the engine let go of the box since, or whether that isn't known, and what stops keeping the keys in its field.
  let left = null;
  // A bar it is scrolled by is held.
  let held = false;
  // Counts till the scrolling is over; 0 once it is.
  let resting = 0;
  const field = () => canvas.parentElement.querySelector(":scope > input");
  /** Where the caret of the box being written in is, and the document under it; null where none is. */
  const written = () => {
    const box = document.activeElement, now = seen();
    if (now?.focused !== false || now.dialogs?.length || !now.canvasRect || !now.pages?.length || !(box instanceof HTMLInputElement) || !takenByEngine(box)) return null;
    const on = canvas.getBoundingClientRect(), at = box.getBoundingClientRect(), scale = now.window[0] / on.width;
    const [x, y] = [(at.left + at.width / 2 - on.left) * scale, (at.top + at.height / 2 - on.top) * scale], [from, top, width, height] = now.canvasRect;
    // Within the view it is a card, which goes with the page; past it the list, which stays.
    const card = x > from && x < from + width;
    // One under the view's foot is written in all the same.
    if (y < top || (y > top + height && !card)) return null;
    return card && (now.balloon ?? null) === null ? null : { x, y, under: card ? now : null };
  };
  /** How far under where it is well in sight the caret of a card being written in is. */
  const tooLow = (place) => (place?.under ? place.y - (place.under.canvasRect[1] + place.under.canvasRect[3] - edge) : 0);
  /** Whether the mouse is over the document: a list of the comments beside it is scrolled alone. */
  const overDocument = ({ clientX }) => {
    const { canvasRect, window: drawn } = seen() ?? {}, { left: from, width } = canvas.getBoundingClientRect();
    const x = canvasRect && ((clientX - from) * drawn[0]) / width - canvasRect[0];
    return x > 0 && x < canvasRect?.[2];
  };
  const forget = () => {
    clearTimeout(resting);
    resting = 0;
    left?.free();
    left = null;
  };
  /** The keys stay in the engine's field whatever it asks for, as it draws and as it hears of a press: that it does tells that it has let the box go. */
  const keep = (place) => {
    const box = field(), lost = () => void (left && (left.lost = true));
    const mine = (left = { ...place, lost: false, free: () => undefined });
    const stays = () => {
      if (left !== mine) return;
      canvas.focus = box.blur = lost;
      mine.free = () => [canvas, box].forEach((one) => (delete one.focus, delete one.blur));
    };
    // With letters that wait in it the box has the keys by itself already, till they are given (box-keeps.js): what the
    // engine asks for till then isn't heard here, and it is asked before what comes next (comeBack).
    if (Object.hasOwn(canvas, "focus")) (mine.unknown = true, void pastes.settled().then(stays));
    else stays();
  };
  const scrolled = () => {
    if (!left) {
      if (!written()) return false;
      // A letter being put together there is done as it stands: the engine lets go of it with the box, and puts another field in the place of this one.
      if (letterOnItsWay()) endsLetterIn(document.activeElement);
      // With what was typed right before it, its caret stands further on.
      drawAtOnce();
      const place = written();
      if (!place) return false;
      keep(place);
    }
    rest();
    return true;
  };
  const rest = () => {
    clearTimeout(resting);
    resting = held ? 0 : setTimeout(() => {
      resting = 0;
      if (left?.lost) void keysWait(comeBack(false)).catch(() => undefined);
    }, rests);
  };
  /** What the engine tells of itself once the view stands still. */
  const standing = async (uiInspect) => {
    let now = await uiInspect();
    for (let asked = 0; asked < settles; asked += 1) {
      const before = now;
      now = await uiInspect();
      if (now.pages?.[0]?.[1] === before.pages?.[0]?.[1] && now.pageIndexes?.[0] === before.pageIndexes?.[0]) break;
    }
    return now;
  };
  /** Presses the box where its caret was; one out of sight only if it is to be brought (`bring`) there again. */
  const comeBack = (bring) => inPlace(async ({ execute, request, uiInspect }) => {
    const now = await standing(uiInspect);
    await saysAnew(uiInspect);
    // Pressed elsewhere since, or still in the box: it has stayed in sight.
    if (!left || !(left.lost || onCanvas(canvas))) return void (bring && forget());
    const { x, y, under } = left;
    let down = y;
    if (under) {
      const { pages } = await execute("document.layout", {}), [from, top, width, height] = now.canvasRect;
      // Where its caret stands as the view is told to be.
      const standsAt = (seen) => y + startOf(seen, pages).top - startOf(under, pages).top;
      const [least, most] = [top + edge + 1, top + height - edge - 1];
      down = standsAt(now);
      if (down < least || down > most) {
        if (!bring) return;
        // Where it was written in, or as near that as it is in sight. Only under the mouse is a scroll anything to the engine.
        await request("ui.move", { x: from + width / 2, y: top + height / 2 });
        await request("ui.wheel", { x: from + width / 2, y: top + height / 2, dx: 0, dy: Math.max(least, Math.min(most, y)) - down });
        await drawn();
        down = standsAt(await uiInspect());
      }
    }
    const { style } = field(), { top: was } = style;
    style.top = away;
    await request("ui.click", { x, y: down });
    const till = performance.now() + takes;
    do await frame(); while (style.top === away && performance.now() < till);
    if (style.top === away) style.top = was;
    forget();
    await mouseBack(canvas, request, seen());
  });
  /** The same for what is typed, once the scrolling is over: typed as that began, it would go to a box that is out of sight in the next drawing. */
  const goBack = async () => {
    while (left && (resting || held)) await frame();
    return comeBack(true);
  };
  /** Whether what is typed may be for a box that is gone. */
  const mayBeLost = () => Boolean(left && (left.lost || left.unknown || resting || held));
  // The card the document's end keeps out of sight.
  let kept = null;
  // One is being brought in sight: a turn of the wheel meanwhile is let go of, as where the card stands isn't known till then.
  let bringing = false;
  /** How far on it is goes by small steps, as past the window's foot the engine doesn't tell; and no further than the page of its words is in sight, without which it isn't drawn. */
  const bringUp = (card) => inPlace(async ({ execute, request, uiInspect }) => {
    const { caret } = await execute("document.layout", {});
    for (let turns = 0, by; turns < settles && (by = tooLow(written()) + 2 * edge) > 2 * edge; turns += 1) {
      const { canvasRect: [from, top, width, height], pages, pageIndexes } = await uiInspect(), [x, y] = [from + width / 2, top + height / 2];
      const page = pages[pageIndexes.indexOf(caret?.page)];
      if (!page || page[1] + page[3] - by < top + edge) break;
      await request("ui.move", { x, y });
      await request("ui.wheel", { x, y, dx: 0, dy: -by });
      await standing(uiInspect);
    }
    if (tooLow(written()) > 0) kept = card;
    await mouseBack(canvas, request, seen());
  });
  const next = (event) => {
    if (!takenByEngine(event.target) || pastes.holds(event)) return;
    // Nor is the document scrolled back to a comment as it is saved, unless a letter of it isn't done.
    if (event.type === "keydown" && (modifiers.has(event.key) || passes(event) || (savesBy(event) && !event.isComposing))) return;
    if (!left) {
      const place = written(), card = place?.under?.balloon;
      if (!(tooLow(place) > 0) || card === kept) return;
      bringing = true;
      void keysWait(bringUp(card)).catch(() => undefined).finally(() => (bringing = false));
      return;
    }
    if (!mayBeLost()) return forget();
    void keysWait(goBack()).catch(forget);
  };
  for (const kind of ["keydown", "beforeinput", "compositionstart", "paste"]) window.addEventListener(kind, next, true);
  // Typed while it was looked whether the box is in sight, or while anything else was waited for, it is given only then.
  beforeKeys(() => (mayBeLost() ? goBack().catch(forget) : null));
  window.addEventListener("wheel", (event) => {
    if (event.target !== canvas) return;
    if (bringing) event.stopImmediatePropagation();
    else if (overDocument(event)) scrolled();
    else forget();
  }, { capture: true, passive: true });
  // The keys gone to something else on the page, which may have the engine ask for them for its document.
  canvas.parentElement.addEventListener("focusout", () => left && setTimeout(() => document.activeElement !== field() && forget()));
  // The browser would give the keys to what is pressed.
  window.addEventListener("mousedown", (event) => held && event.preventDefault(), true);
  for (const kind of ["pointerup", "pointercancel"]) window.addEventListener(kind, () => held && ((held = false), rest()), true);
  return (event, onBar) => {
    held = Boolean(onBar) && event.pointerType !== "touch";
    if (held) held = scrolled();
    else if (event.target === canvas) forget();
    return held;
  };
}
