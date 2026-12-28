// What a person copied stays what they paste, though words are moved by the engine's own cut and paste in between
// (moved-words.js): dragging words elsewhere copies nothing. The computer's clipboard isn't given them. The engines keep a
// copy of their own besides, with all of its look, of which there is one: that is the moved words' from then on, and what
// was copied before came back as plain words, or, being a picture or a shape, as the words that were moved.
//
// So a paste of what was copied before has the engine take that up again: the word processor from its list of what was
// copied, which the moved words are taken off; the presentations, which have none, by copying it again from where it still
// stands. Copied once more anywhere, the engine's own copy is of that.
import { takenByEngine } from "./late-keys.js";
import { drawn } from "./presses.js";

const hasWords = ({ text, html, rtf } = {}) => Boolean(text || html || rtf);
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** Does `work` with nothing the engine copies meanwhile given to the computer's clipboard. */
async function quietly(work) {
  const { clipboard } = navigator, names = clipboard ? ["write", "writeText"] : [], own = names.map((name) => Object.getOwnPropertyDescriptor(clipboard, name));
  for (const name of names) Object.defineProperty(clipboard, name, { configurable: true, value: async () => undefined });
  try {
    return await work();
  } finally {
    names.forEach((name, n) => (own[n] ? Object.defineProperty(clipboard, name, own[n]) : Reflect.deleteProperty(clipboard, name)));
  }
}

/** In a document: the engine's list has what was copied, the newest first. */
function inDocument({ ask }) {
  const items = async () => (await ask("edit.clipboardItems", {}).catch(() => null)) ?? [];
  const words = (text) => String(text ?? "").replace(/\s+/gu, " ").trim();
  let first = null;
  return {
    copied: () => undefined,
    may: async () => true,
    async around(work) {
      const [was] = await items(), answer = await work(), [is] = await items();
      if (is && !same(is, was)) await ask("edit.deleteClipboardItem", { index: 0 }).catch(() => undefined);
      [first = null] = await items();
      return answer;
    },
    // The list has the words' beginning.
    is: ({ text }) => {
      const begins = words(first?.preview).replace(/…$/u, "");
      return Boolean(begins) && (first.preview.endsWith("…") ? words(text).startsWith(begins) : words(text) === begins);
    },
    paste: async () => first && [["edit.pasteClipboardItem", { index: 0 }]],
  };
}

/** In a presentation: what was copied is copied again where it stands, if it stands there unchanged. */
function inSlides({ ask }) {
  /** What was copied last: its words, whether it was words alone, and where it stands: none once cut away. */
  let last = null, asked = Promise.resolve();
  const chooses = ({ slides, ids, words }) => (slides ? [["slide.selectSlides", { ids: slides }]]
    : words ? [["text.edit", { id: words.shape, ...(words.cell ? { cell: words.cell } : {}) }], ["text.select", { anchor: words.anchor, caret: words.caret }]] : [["edit.select", { ids }]]);
  const shapes = async (index, ids) => (await ask("slide.inspect", { index })).shapes.filter(({ id }) => ids.includes(id));
  const standing = async (cut) => {
    const { selection, slides, undo } = await ask("document.inspect", {}), { slide, shapes: ids, text } = selection, on = slides[slide]?.id;
    if (text) return { alone: true, at: same(text.anchor, text.caret) ? null : { on, words: text } };
    if (ids.length) return { at: { on, ids, look: await shapes(slide, ids) } };
    return { at: cut && undo === "Cut" ? null : { on, slides: selection.slides?.length ? selection.slides : [on] } };
  };
  const learn = (text, cut) => {
    asked = standing(cut).then((now) => { last = { text, ...now }; }, () => { last = null; });
  };
  return {
    copied: (words) => learn(words, true),
    pasted: () => asked.then(() => last && !last.alone && !last.at && learn(last.text, false)),
    // What was cut and isn't put in anywhere yet is the engine's alone: moving words would lose it.
    may: () => asked.then(() => !last || last.alone || Boolean(last.at)),
    around: (work) => work(),
    is: ({ text }) => last?.text === text,
    async paste(given) {
      const { selection: { slide, text, shapes: chosen }, slides } = await ask("document.inspect", {}), at = last?.at;
      const from = at ? slides.findIndex(({ id }) => id === at.on) : -1;
      if (from < 0 || (at.ids && !same(await shapes(from, at.ids), at.look))) return null;
      const back = text ? chooses({ words: text }) : chosen.length ? chooses({ ids: chosen }) : [["text.exit", {}], ["edit.deselect", {}]];
      const copy = at.slides ? { scope: "slides" } : {};
      return [["slide.go", { index: from }], ...chooses(at), ["edit.copy", copy], ["slide.go", { index: slide }], ...back, ["edit.paste", given.scope ? { scope: given.scope } : {}]];
    },
    again: true,
  };
}
const ways = { docx: inDocument, pptx: inSlides };

/**
 * Keeps what was copied in the engine that `control` asks, `own` asking it itself. Answers `without`, which moves words with
 * nothing copied by it, and `may`, whether they may be moved now.
 */
export function keepsCopied(control, ext, own) {
  const kept = ways[ext](own), { execute } = control;
  let moved = false;
  const copied = (words) => {
    moved = false;
    kept.copied(words);
  };
  const paste = async (params) => {
    const calls = await kept.paste(params);
    if (!calls) return hasWords(params) ? execute.call(control, "edit.paste", params) : undefined;
    const answers = await quietly(() => Promise.allSettled(calls.map(([command, given]) => own.ask(command, given))));
    if (kept.again) moved = false;
    return answers.at(-1).value;
  };
  control.execute = (command, params, ...rest) => {
    if (moved && command === "edit.paste" && !params?.privateClipboard && (!hasWords(params) || kept.is(params))) {
      const mine = paste(params ?? {});
      return control.pastes?.wait(mine) ?? mine;
    }
    const answer = execute.call(control, command, params, ...rest), then = (does) => void Promise.resolve(answer).then(does, () => undefined);
    if (command === "edit.copy" || command === "edit.cut") then((said) => copied(said?.text));
    else if (command === "edit.paste" && kept.pasted) then(kept.pasted);
    return answer;
  };
  // Its own keys copy with no command, where no page around has them.
  for (const kind of ["copy", "cut"]) window.addEventListener(kind, (event) => event.isTrusted && takenByEngine(event.target) && void drawn().then(() => event.defaultPrevented || copied()), true);
  return {
    may: () => kept.may(),
    async without(work) {
      const answer = await quietly(() => kept.around(work));
      moved = true;
      return answer;
    },
  };
}
