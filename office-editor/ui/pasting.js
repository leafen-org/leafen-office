// What the browser pastes, given once to the engine. The word processor's web
// build (0.22.0) takes the browser's paste event and then asks its own
// clipboard for the words, which nothing has put there: Ctrl+V pasted nothing
// and said the clipboard was empty. The presentations' (0.20.0) pastes its own
// last copy at the key and what the event brings after it: one Ctrl+V pasted
// a copied shape, slide or word twice; and it cuts at the key as well as at the
// browser's cut event, whose second cut, of nothing, left the clipboard without
// the words. So the keys go no further than here, and the event's words and
// HTML go to the engine's own paste command, which knows a copy of its own by
// the words and keeps all of it. A paste into one of its boxes — a comment's
// card, a window's field — goes on as it came.
//
// A picture — a screenshot, an image copied on a page or in the Finder — none
// of the three web builds puts in: each takes the event and looks for words in
// it alone, so nothing came and nothing was said. It is put in as their own
// Insert › Picture puts one in.
//
// A picture let go over the page is put in the same way: the engines put one
// in themselves, but a document's in place of the picture put in before it,
// which was lost, and the spreadsheets' opened it as a workbook of its own,
// in front of the file's. And a photo is given to them the right way up
// (shared-web/src/uprightPicture.js), the one chosen by the button on their
// own ribbon too.
//
// What is typed or pressed while the engine is asked where a paste goes waits for it (keys-held.js).
import { clipboardEvent } from "./clipboardEvent.js";
import { gave, keysWait, tellNow } from "./keys-held.js";
import { putPicture } from "./picture-put.js";
import "./uprightPicture.js";

/** What stands on the clipboard for an object without words: the presentations' own mark for one, and Leafen's for the word processor's. */
const wordless = "\u2060";

/** Whether the keys are in one of the engine's boxes — a comment's card, a pane's or a window's field —, not in the document. */
const inBox = {
  wordcraft: async (control) => (await control.uiInspect()).focused === false,
  // The hidden field it types through stands where what is typed goes: over the slide or its notes, or over a box beside them.
  // Over the middle of what is chosen, that may be under the slide: of a table longer than it.
  deckcraft: async (control, field, canvas) => {
    const [{ dialog, canvasRect }, { selection }] = await Promise.all([control.uiInspect(), control.execute("document.inspect")]);
    if (dialog) return true;
    if (!(field instanceof HTMLInputElement) || !canvasRect || selection?.text?.notes) return false;
    const on = canvas.getBoundingClientRect(), { x, y } = field.getBoundingClientRect(), [left, top, width, height] = canvasRect;
    const beside = x - on.x < left || x - on.x > left + width || y - on.y < top || y - on.y > top + height;
    return beside && !(await control.inBox?.overChosen?.());
  },
};

/** Whether a picture has nowhere to go in a spreadsheet: a cell is being typed in, or a window of the engine's is open. */
const cellTaken = async (control) => {
  const { editor, dialog } = await control.uiInspect();
  return Boolean(editor || dialog);
};

/** A picture as an engine's own Insert › Picture takes it, on a slide where picture-put.js has it stand; a spreadsheet's over the cells, as a picture pasted there goes. */
const asInserted = {
  wordcraft: ({ base64 }) => ({ data: base64 }),
  gridcraft: ({ base64, mime }) => ({ base64, mime, placement: "overCells" }),
};
const pictureTypes = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"];

/**
 * The pictures a paste is of; none where it is of words, or of files that are not all pictures. Cells and words copied
 * in an office app bring a picture of themselves along, and are words. A picture copied on a page brings the HTML that
 * shows it and nothing else, and files copied in the Finder their names.
 */
function picturesOf(data) {
  const files = [...data.files];
  if (!files.length || !files.every(({ type }) => pictureTypes.includes(type))) return [];
  const html = data.getData("text/html");
  if (html) {
    const { body } = new DOMParser().parseFromString(html, "text/html");
    return body.querySelector("img") && !body.textContent.trim() ? files : [];
  }
  const names = files.map(({ name }) => name);
  return data.getData("text/plain").split(/[\r\n]+/u).every((line) => !line.trim() || names.includes(line.trim())) ? files : [];
}

/** A file's bytes as the base64 the engines take one in. */
const base64Of = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/u, ""));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** The pictures of a paste or a drop as they are put in: read at once, as the browser lets go of what the event brings when it ends. */
const read = (files) => files.map((given) => {
  const file = leafenUpright.picture(given);
  return { given, file, base64: file.then(base64Of) };
});

/** `app` is the name the engine's control calls come under (window.<app>), there once it is ready. */
export function givePastes(app, canvas) {
  let handed = null;
  const mac = /Mac|iP(?:hone|ad|od)/u.test(navigator.platform);
  /** Whether the event is the engine's: on its canvas, on the hidden field beside it that it types through, or on nothing. */
  const isItsOwn = ({ target }) => target === canvas || target === document.body || (target instanceof HTMLInputElement && target.parentElement === canvas.parentElement);
  // The pictures of one paste or drop in their order, each once the one before it is in.
  const putIn = async (control, pictures) => {
    for (const { given: { name, type }, file, base64 } of pictures) {
      if (app === "deckcraft") await putPicture(control, { name, file: await file, base64: await base64 });
      else await control.execute("insert.picture", asInserted[app]({ base64: await base64, mime: type }));
    }
  };
  window.addEventListener("paste", (event) => {
    const control = globalThis[app], data = event.clipboardData;
    if (event === handed || !control || !data || canvas.hidden || !isItsOwn(event)) return;
    const files = picturesOf(data);
    if (!files.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const pictures = read(files);
    void keysWait((async () => {
      if (!(await (inBox[app] ?? cellTaken)(control, event.target, canvas))) await putIn(control, pictures);
    })()).catch(() => undefined);
  }, true);
  // Not under a window of the engine's, nor in a document only read there; and after the page about the engine, which has
  // the places for pictures on a slide (office-web/src/menus/PicturePlaces.tsx).
  document.addEventListener("drop", (event) => {
    const control = globalThis[app], files = [...event.dataTransfer?.files ?? []];
    if (event.target !== canvas || !control || !files.length || !files.every(({ type }) => pictureTypes.includes(type))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const pictures = read(files);
    void keysWait((async () => {
      const [{ dialog }, view] = await Promise.all([control.uiInspect(), app === "wordcraft" ? control.execute("view.state") : null]);
      if (!dialog && !view?.readMode) await putIn(control, pictures);
    })()).catch(() => undefined);
  }, true);
  // The chooser of the engine's own ribbon, which it keeps on the page.
  window.addEventListener("change", (event) => {
    if (event.target instanceof Element && event.target.closest("#rfd-overlay")) leafenUpright.chosen(event);
  }, true);
  // The spreadsheets' engine takes words from the event itself.
  if (!inBox[app]) return;
  const ends = app === "deckcraft" ? ["V", "X"] : ["V"];
  // The browser's event follows the key all the same.
  window.addEventListener("keydown", (event) => {
    const { code, key, shiftKey, altKey, metaKey, ctrlKey } = event;
    if (shiftKey || altKey || !(mac ? metaKey && !ctrlKey : ctrlKey && !metaKey) || !isItsOwn(event)) return;
    if (ends.some((letter) => key.toUpperCase() === letter || code === `Key${letter}`)) event.stopImmediatePropagation();
  }, true);
  window.addEventListener("paste", (event) => {
    const control = globalThis[app], data = event.clipboardData;
    if (event === handed || !control || !data || canvas.hidden || !isItsOwn(event)) return;
    const given = Object.fromEntries([["text", "text/plain"], ["html", "text/html"]].map(([name, type]) => [name, data.getData(type)]).filter(([, words]) => words));
    if (!Object.keys(given).length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { target } = event;
    let sent = false;
    // Sent, it is before whatever comes to the engine from then on.
    const put = () => {
      if (sent) return;
      sent = true;
      gave();
      void control.execute("edit.paste", given.text === wordless ? {} : given).catch(() => undefined);
    };
    void keysWait((async () => {
      if (!(await inBox[app](control, target, canvas))) return put();
      if (sent) return;
      // The event again, as it came.
      const copy = new DataTransfer();
      for (const [name, type] of [["text", "text/plain"], ["html", "text/html"]]) if (given[name]) copy.setData(type, given[name]);
      handed = clipboardEvent("paste", copy);
      tellNow(target, handed);
    })(), put).catch(() => undefined);
  }, true);
}
