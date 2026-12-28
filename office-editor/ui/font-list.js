// The word processor's fonts, in the page's bar. Its ribbon's font box and those of its Font window list the fonts by a
// thread, which a browser gives it none of: they say that the fonts are loading for good, and no font could be chosen. The
// list here names those Leafen's office offers, shows the one the text is in, and puts the one chosen on it.

/** The fonts offered, as the office's own list has them (office-web/src/menus/common.ts). */
export const fontNames = [
  "맑은 고딕", "바탕", "돋움", "굴림", "궁서", "Noto Sans KR", "Arial", "Calibri", "Cambria", "Courier New", "Georgia", "Helvetica",
  "Inter", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana",
];

/** How long after a key or a press the font there is read: not among the keys. */
const rest = 200;

/** Has `list`, a select, give the word processor of `control` its fonts; `back` gives the document the keys again. */
export function fontList(control, list, label, back) {
  list.title = label;
  list.setAttribute("aria-label", label);
  const option = (name) => Object.assign(document.createElement("option"), { value: name, textContent: name });
  list.replaceChildren(...[...fontNames].sort((one, other) => one.localeCompare(other)).map(option));
  list.hidden = false;
  const show = (name) => {
    // One of the file's own that isn't offered has its line while the text is in it; several, none.
    for (const own of list.querySelectorAll("[data-own]")) own.remove();
    if (name && !fontNames.includes(name)) {
      const own = option(name);
      own.dataset.own = "";
      list.prepend(own);
    }
    list.value = name ?? "";
  };
  let timer = 0;
  const read = async () => {
    const { format } = (await control.execute("document.selection").catch(() => null)) ?? {};
    if (format && document.activeElement !== list) show(format.font ?? format.fontEastAsia);
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(read, rest);
  };
  list.addEventListener("change", async () => {
    const name = list.value;
    await control.execute("format.font", { name, eastAsia: name }).catch(() => undefined);
    back();
    later();
  });
  for (const kind of ["keyup", "pointerup"]) window.addEventListener(kind, ({ target }) => target !== list && later(), true);
  later();
}
