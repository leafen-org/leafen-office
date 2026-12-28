// The presentations write who comments by the name their own preferences have for the person, which is nobody's
// ("Presenter") each time they start and which no command sets: whoever commented on a presentation, its file said that
// one and the same had, and what two people wrote to each other was one's talk with themselves, in any program it was
// opened in after. So as the engine starts, before the file is open and while the page still covers it, the person's name
// is written there, in the preferences' own box: by the engine's own requests, which take no key of the page's.
import { drawAtOnce } from "./late-keys.js";
import { drawUnseen } from "./unseen.js";

/** Where the window has the box for the name, near its end, clear of all else on the window whatever its language; its Done, and its cross. */
const box = ([x, y, width]) => ({ x: x + width * 0.9, y: y + 272 });
const done = ([x, y, width]) => ({ x: x + width - 40, y: y + 355 });
const cross = ([x, y, width]) => ({ x: x + width - 17, y: y + 17 });

/** A page lower than this, a phone's on its side or a file's small frame, has the window cut short: the engine is had as high while it is up. */
const highEnough = 460;

/** Its answer, the engine drawing `times` over at once for it, and not a picture of the browser's after another: the file waits for this. */
async function at(answer, times) {
  for (let drawings = 0; drawings < times; drawings += 1) {
    for (let promises = 0; promises < 16; promises += 1) await null;
    drawAtOnce();
  }
  return answer;
}

/** Has the presentations write what the person comments and answers under `name`. */
export function nameCommenter(control, name) {
  const canvas = document.getElementById("deckcraft_canvas"), field = canvas?.parentElement?.querySelector(":scope > input");
  if (!field) return Promise.resolve();
  const look = (times = 1) => at(control.uiInspect(), times);
  /** The window's place, once it is where it stays: it opens at the size it had, and moves to the middle. */
  const settled = async () => {
    for (let looks = 0, last = ""; looks < 20; looks += 1) {
      const { dialog, dialogRect } = await look(2);
      if (dialog === "preferences" && dialogRect && String(dialogRect) === last) return dialogRect;
      last = String(dialogRect ?? "");
    }
    return null;
  };
  const minHeight = canvas.style.minHeight;
  return drawUnseen(async () => {
    // The keys stay with what the person writes in on the page meanwhile.
    for (const one of [field, canvas]) for (const way of ["blur", "focus"]) one[way] = () => undefined;
    try {
      if (canvas.clientHeight < highEnough) {
        canvas.style.minHeight = `${highEnough}px`;
        for (let looks = 0; looks < 20 && (await look()).window?.[1] < highEnough; looks += 1);
      }
      await at(control.execute("app.preferences", {}), 3);
      const place = await settled();
      if (!place) return;
      // Pressed twice, the box has the word in it chosen, which the name goes in place of. A press is drawn a piece at a time.
      await at(control.request("ui.click", { ...box(place), count: 2 }), 8);
      await at(control.request("ui.ime", { commit: name }), 3);
      for (const way of [done, done, cross]) {
        await at(control.request("ui.click", way(place)), 5);
        for (let looks = 0; looks < 4; looks += 1) if ((await look()).dialog !== "preferences") return;
      }
    } finally {
      canvas.style.minHeight = minHeight;
      for (const one of [field, canvas]) for (const way of ["blur", "focus"]) delete one[way];
    }
  });
}
