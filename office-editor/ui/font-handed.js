// The one place a font is handed to an engine. The presentations and the spreadsheet write down what there is of a letter
// still being put together out of several keys — Korean, Japanese, Chinese — as they take a font, and what the input
// method makes of it next is written after it: 한글 typed as the Korean face came was left 하한글, and the first Chinese
// word on a slide had its spelling before it (ㄋㄧ你好). It is all the same whose letters the font has. So they are told
// the letter has nothing written yet, are handed the font, and are told the letter again, all before the next key and
// the next picture: nobody sees it gone. The word processor takes a font with a letter on its way.

import { drawAtOnce, drawTillReady, letterAside, letterOnItsWay } from "./late-keys.js";

/** The most drawings a font is waited for while the letter is aside; and the promises a command is on its way to the engine for. */
const mostDrawings = 16, onItsWay = 16;

/** What is to be handed over, while some is being. */
const next = [];
let handing = false;

/**
 * Hands an engine a font (its `name`, its `data` as base64, the `names` it goes by in the spreadsheet), and answers as it
 * does: the presentations take one as a command, the others as a method of their control channel.
 */
export function handFont(control, font) {
  const ask = () => (control === globalThis.deckcraft ? control.execute("font.add", { data: font.data }) : control.request("font.add", font));
  if (control === globalThis.wordcraft) return ask();
  const answer = new Promise((resolve, reject) => next.push(async () => {
    try {
      resolve(await ask());
    } catch (error) {
      reject(error);
    }
  }));
  if (!handing) void hand();
  return answer;
}

/** Has the engine do what it was asked by now, and answer it: with nothing waited for but promises, which no key comes in between of. */
async function done() {
  for (let promises = 0; promises < onItsWay; promises += 1) await null;
  drawAtOnce();
  for (let promises = 0; promises < onItsWay; promises += 1) await null;
}

async function hand() {
  handing = true;
  // Those asked for together are handed over together.
  await null;
  // A save asked for before has the letter in it.
  if (letterOnItsWay()) await done();
  let letterBack = null;
  try {
    while (next.length) {
      letterBack ??= letterAside();
      const asked = next.splice(0).map((ask) => ask());
      if (!letterBack) continue;
      let there = false;
      void Promise.allSettled(asked).then(() => (there = true));
      for (let drawings = 0; drawings < mostDrawings && !there; drawings += 1) await done();
    }
    // The spreadsheet looks at no letter while it makes its own ready anew.
    if (letterBack) drawTillReady();
  } finally {
    handing = false;
    letterBack?.();
  }
}
