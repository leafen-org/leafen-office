// AltGr, by which a key writes a letter of its keyboard — "{" on a German one, "ł" on a Polish one. A computer may tell it
// as Ctrl and Alt held; the two themselves, with no letter coming of them, make a shortcut. A Mac has none, though a
// browser there may call ⌥ so.
const mac = /Mac|iP(?:hone|ad|od)/u.test(globalThis.navigator?.platform ?? "");
export const altGr = (event) => !mac && event.getModifierState("AltGraph");
