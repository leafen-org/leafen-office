// ⌘Enter (Ctrl+Enter) where a comment is written, which sends it as it does in any box a comment is written in.
//
// In a document comments are written in cards the word processor draws beside the page, and with the caret in the text
// the same key breaks the page. The word processor breaks the page for it either way: with a card being written it put
// the break in the text behind, over the words the comment is on, and the comment wasn't sent. So the key goes no
// further than here, and where the keys are says which of the two is done. A card is sent as a press on the page beside
// it sends it: the page is pressed where the caret stands, which leaves it there, with the keys.
//
// The spreadsheet and the presentations have a pane of the comments beside the file, whose boxes for a reply send it by
// Enter alone, and with ⌘ did nothing, or began the slideshow: there the key is that Enter.
import { rested } from "./handover.js";
import { keysWait } from "./keys-held.js";
import { takenByEngine } from "./late-keys.js";
import { endsLetterIn } from "./letterEnds.js";
import { mouseBack } from "./presses-as-made.js";

/** Whether the keys are in a comment's card. */
const inCard = ({ balloon, focused }) => (balloon ?? null) !== null && focused === false;
/** How deep the rulers, and the bars the view is scrolled by, stand over its edges: pressed there, a caret under them, they are what is pressed. */
const over = 18;
/** The caret's own place, where it is seen, `within` the view's edges; null where it isn't. */
const placeOf = ({ caret, canvasRect }, within = 0) => {
  if (!caret || !canvasRect) return null;
  const [left, top, width, height] = canvasRect, x = caret.x, y = caret.y + caret.h / 2;
  return x > left + within && x < left + width - within && y > top + within && y < top + height - within ? { x, y } : null;
};

/** The caret's place where the view stands still, by how it was a moment ago and is now: scrolled away from, the caret comes back in sight as it is put where it is. */
async function placeAtRest(control, before, seen) {
  const was = placeOf(before, over), now = placeOf(seen, over);
  if (was && now && Math.abs(was.y - now.y) < 0.5) return now;
  const { focus } = await control.execute("document.selection", {});
  await control.execute("caret.set", { pos: focus });
  await rested(control);
  return placeOf(await control.uiInspect());
}

/** In a document: what the key does, by where the keys are. */
async function sendOrBreak(control, canvas) {
  const seen = await control.uiInspect();
  if (!inCard(seen)) return seen.focused === false ? undefined : control.execute("text.pageBreak", {});
  const [comments, now] = await Promise.all([control.execute("review.comments", {}), control.uiInspect()]);
  // One just put there has no words yet that are the document's.
  const isNew = comments.some(({ id, text }) => id === seen.balloon && !text);
  // Nothing else has the page scroll from under the press.
  const at = await control.inPlace(async (engine) => {
    const place = await placeAtRest(engine, seen, now);
    if (place) await engine.request("ui.click", place);
    return place;
  });
  // Written on, it goes after the words the comment is on.
  if (at && isNew) await control.pastMark?.({ id: seen.balloon });
  if (at) await mouseBack(canvas, (...asked) => control.request(...asked), now);
}

/** Where the file ends and the engine's panes begin, across the canvas in the page's points: right of the slide, or of the cells. */
const panesFrom = (app, { canvasRect, grid, window: drawn }, canvas) => {
  const rect = app === "deckcraft" ? canvasRect : grid;
  const scale = app === "deckcraft" ? 1 : canvas.getBoundingClientRect().width / (drawn?.[0] || 1);
  return rect ? (rect[0] + rect[2]) * scale : Infinity;
};

/** `control` answers the engine's own control calls, once it is ready. */
export function sendCommentsByKeys(app, canvas, control) {
  const inPanes = app !== "wordcraft";
  let edge = Infinity;
  const look = () => void control()?.uiInspect().then((seen) => (edge = panesFrom(app, seen, canvas)), () => undefined);
  // A pane opens by a press or a key, and is there before anything is written in it.
  if (inPanes) window.addEventListener("pointerup", () => setTimeout(look, 100), true);
  window.addEventListener("keydown", (event) => {
    const { key, metaKey, ctrlKey, altKey, shiftKey, target } = event;
    if (!takenByEngine(target)) return;
    if (key !== "Enter" || metaKey === ctrlKey || altKey || shiftKey) return void (inPanes && key.length === 1 && edge === Infinity && look());
    // The field the engine types through stands where what is typed goes.
    if (inPanes && !(target instanceof HTMLInputElement && target.getBoundingClientRect().x - canvas.getBoundingClientRect().x > edge)) return;
    event.preventDefault();
    // What else on the page hears its keys does still: only the engine doesn't.
    event.stopPropagation();
    if (event.repeat) return;
    // A letter still being put together is written first.
    if (event.isComposing) endsLetterIn(target);
    // What is typed on at once comes after the page broken there.
    if (!inPanes) return void keysWait(sendOrBreak(control(), canvas)).catch(() => undefined);
    for (const type of ["keydown", "keyup"]) target.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
  }, true);
}
