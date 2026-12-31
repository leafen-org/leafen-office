// A press on a document's page takes the person out of a note, a header or a footer they were writing in, wherever on the
// page's body it is. The word processor takes one there for the nearest place of what is being written in: on the empty
// paper under the last line, or beside it, the caret stayed in the footnote, and in a header or a footer it did even on
// the body's own words; what was typed next went into every page's header.
//
// With the caret in the body the engine takes any press as it should, and one on a note's own line for the note. So it is
// put in the body first, and the press, which waits for that with all that comes after it (keys-held.js), given then.
import { doBeforeRests } from "./finger-scrolls.js";
import { takenByEngine } from "./late-keys.js";
import { doBeforePresses, keysWait } from "./keys-held.js";

/** How often where the caret is is asked for, as keys and presses may have taken it elsewhere; and for how long after one a command may still do so. */
const fresh = 300;
const settles = 3_000;
/** How many paragraphs of a header or a note are looked for. */
const most = 40;
/** Less than this between a note and the foot of the body is the note's, in points. */
const underNote = 20;
/** A finger that went less than this pressed. */
const still = 10;
/** One more press this soon after another, and this near it, is of the same double press. */
const twice = 600;
const near = 8;

/** Where a document's body begins, in a paragraph or in a table's first cell. */
const starts = [[0], [0, 0, 0, 0]].map((path) => ({ story: "body", path, off: 0 }));
const bytes = (text) => new TextEncoder().encode(text).length;

/** Where on its page a story is written, from top to bottom, in points; null where it isn't seen on one. */
async function rowsOf(control, story) {
  const paragraphs = Array.from({ length: most }, (_, n) => ({ story, path: [n], off: 0 }));
  const { places } = await control.execute("document.layout", { at: [...paragraphs, { story, path: [0, 0, 0, 0], off: 0 }] });
  const last = places.slice(0, most).findLastIndex(Boolean);
  if (last < 0) return null;
  // The last paragraph may be of several lines.
  const { paragraph } = await control.execute("document.paragraph", { story, path: [last] });
  const { places: [end] } = await control.execute("document.layout", { at: [{ story, path: [last], off: bytes(paragraph?.text ?? "") }] });
  const all = [...places, end].filter(Boolean), { page } = all[0], here = all.filter((one) => one.page === page);
  return { page, top: Math.min(...here.map(({ y }) => y)), bottom: Math.max(...here.map(({ y, h }) => y + h)) };
}

/** What is known of the `story` the caret is in, another than the body: where on the pages the body is with it, and where the body begins; null where the body has no such place. */
async function besideBody(control, story) {
  const [{ pages }, rows, { places }] = await Promise.all([control.execute("document.layout", {}), rowsOf(control, story),
    control.execute("document.layout", { at: starts })]);
  const start = starts[places.findIndex(Boolean)];
  if (!start) return null;
  // Without the print layout no note, header or footer is drawn: all the page is the body's.
  if (!rows) return { story, start, pages, top: 0, foot: (page) => page.h, note: null };
  const section = await control.execute("layout.section", {});
  const header = pages.some((one) => one.header === story.part), footer = pages.some((one) => one.footer === story.part);
  const top = Math.max(Math.abs(section.marginTop), header ? rows.bottom : 0);
  const foot = (page) => Math.min(page.h - Math.abs(section.marginBottom), footer ? rows.top : Infinity);
  return { story, start, pages, top, foot, note: header || footer ? null : rows };
}

/** Where a place on the engine's canvas, which shows what it `seen` tells, is in the body: its page, and its place there in points; null where it isn't in it. */
function placeIn({ pages, top, foot, note }, seen, x, y) {
  const at = seen.pages.findIndex(([left, over, width, height]) => x >= left && x <= left + width && y >= over && y <= over + height);
  const n = seen.pageIndexes?.[at] ?? at, page = pages[n];
  if (!page || seen.dialogs?.length || seen.ui?.backstage) return null;
  const [left, over, width] = seen.pages[at], down = (y - over) * page.w / width, last = foot(page);
  // Under a note at the page's foot is the note's.
  if (down < top || down > last || (note?.page === n && down > note.top && last - note.bottom < underNote)) return null;
  return { page: n, x: (x - left) * page.w / width, y: down };
}

/** Has a press on the body of a document's page go into the body; `canvas` is what the engine is drawn on. */
export function pressLeavesNotes(canvas, control) {
  /** Where the caret is, where that isn't the body: asked for after what may have taken it there, and what is written there may have moved. */
  let beside = null, askedAt = -fresh, asking = false, changedAt = performance.now(), timer = 0;
  // As of when that is, and the last key.
  let knownAt = 0, typedAt = 0;
  const storyNow = async () => {
    const { focus } = await control.execute("document.selection", {});
    return focus.story?.part === undefined ? null : focus.story;
  };
  // Not as a command of the page's, after which what the engine shows is asked for over and over (engine-shows.js, which comes after this).
  const only = { execute: control.execute.bind(control) };
  const besideNow = () => storyNow().then((story) => story && besideBody(only, story)).catch(() => null);
  const look = () => {
    const now = performance.now();
    if (asking || timer || now - changedAt > settles) return;
    if (now - askedAt < fresh) {
      timer = setTimeout(() => look((timer = 0)), askedAt + fresh - now);
      return;
    }
    asking = true;
    void besideNow().then((found) => {
      [beside, askedAt, knownAt, asking] = [found, performance.now(), now, false];
      // What came right before it was asked may not have been done yet.
      if (now - changedAt < fresh) look();
    });
  };
  look();
  window.addEventListener("pointermove", ({ target }) => target === canvas && look(), { capture: true, passive: true });
  for (const kind of ["pointerup", "keyup"]) {
    window.addEventListener(kind, ({ target }) => {
      changedAt = performance.now();
      if (kind === "keyup" && takenByEngine(target)) typedAt = changedAt;
      look();
    }, { capture: true, passive: true });
  }
  // A command takes it there too, however long that is after the press on its line of the menu: a header begun, a note put in.
  const { execute } = control;
  control.execute = (command, ...rest) => {
    const answer = execute.call(control, command, ...rest);
    const done = () => {
      changedAt = performance.now();
      look();
    };
    if (/^(?:insert|references)\./.test(command)) void Promise.resolve(answer).then(done, done);
    return answer;
  };
  // The last press, by which a double press's second is known: its first took the person out already, or will.
  let last = null;
  /** Where a press is in the body, the caret in none of its words, and where that begins; null for any other. */
  const leaves = ({ target, button, shiftKey, clientX, clientY, timeStamp }) => {
    const again = last !== null && timeStamp - last.at < twice && Math.hypot(clientX - last.x, clientY - last.y) < near;
    last = { at: timeStamp, x: clientX, y: clientY };
    if (again) return null;
    // Right after a key it isn't known yet, and asked now.
    const known = typedAt <= knownAt;
    if ((known && !beside) || target !== canvas || button !== 0 || shiftKey) return null;
    // Over a picture of the header's, or a handle of one, the engine shows the hand another than over words.
    if (!["", "default", "text"].includes(canvas.style.cursor)) return null;
    const on = canvas.getBoundingClientRect();
    return Promise.all([known ? beside : besideNow(), control.uiInspect(), storyNow()]).then(([of, seen, story]) => {
      const there = of && story?.part === of.story.part && placeIn(of, seen, clientX - on.x, clientY - on.y);
      return there ? { there, start: of.start } : null;
    }).catch(() => null);
  };
  // The engine does what it is asked before it takes what is pressed after.
  const go = (pos) => void control.execute("caret.set", pos).catch(() => undefined);
  doBeforePresses((event) => leaves(event)?.then((to) => to && go({ pos: to.start })));
  // A finger's press goes to the engine at once, and the caret after it; but for one that rests on a word, which is chosen.
  let finger = null;
  window.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" || !takenByEngine(event.target)) return;
    const to = leaves(event);
    finger = to && { to, x: event.clientX, y: event.clientY };
  }, true);
  doBeforeRests(() => {
    const { to } = finger ?? {};
    finger = null;
    return to?.then((found) => found && go({ pos: found.start }));
  });
  window.addEventListener("pointerup", ({ pointerType, clientX, clientY }) => {
    if (pointerType !== "touch" || !finger) return;
    const { to, x, y } = finger;
    finger = null;
    if (Math.hypot(clientX - x, clientY - y) > still) return;
    void keysWait(to.then(async (found) => {
      if (!found || !(await storyNow())) return;
      go({ pos: found.start });
      go(found.there);
    }));
  }, true);
}
