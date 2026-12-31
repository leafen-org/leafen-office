// A word of a document that may be spelled wrong, pressed: a small box over it with what it may be instead, which a press
// puts in its place, Ignore, a comment on it, and under ⋮ the dictionary and the card that goes through them all
// (SpellingCard.tsx). It comes and goes as a link's box does (usePressedLinks.ts), and the caret stays where the person put
// it. The right button's menu has the same of the word, and all that it may be (context/lines.ts). What is wrong with the
// grammar has none: the engine passes no such place by, so Ignore would do nothing of it.
import type { Chosen, Spot } from "../../chosenCells";
import { together } from "../../engineCalls";
import { whenShown } from "../../engineShows";
import { t, type MessageKey } from "../../i18n";
import { writeComment } from "../../newComment";
import { offered, type Control } from "../context/place";
import { followPages, inspected, shownOf } from "../pagesShown";
import { spelledWord } from "../spelledWord";
import { checkSpelling, type Issue } from "../spelling";
import type { Do } from "../types";
import type { Paragraph } from "../wordObjectChosen";
import { holds, type At } from "./link";
import { lineOnScreen, stageOf } from "./word";
import { wordLines } from "./wordPlaces";
import "../spelling-card.css";

/** The word pressed: what it may be, where it stands on the screen, and what is done with it. */
export type Spelled = {
  likeliest: string;
  at: DOMRect;
  follow: (told: (at: DOMRect | null) => void) => () => void;
  accept: Do; ignore: Do; comment: Do; learn: Do; check: Do;
};

/** Where the letters written together around a place in a paragraph begin and end, in the bytes the engine counts in; null beside any. */
function around(text: string, off: number): [from: number, to: number] | null {
  const bytes = new TextEncoder().encode(text), said = (from: number, to?: number) => new TextDecoder().decode(bytes.subarray(from, to));
  const before = /[\p{L}\p{M}\p{N}'’-]*$/u.exec(said(0, off))![0], after = /^[\p{L}\p{M}\p{N}'’-]*/u.exec(said(off))![0];
  const size = (letters: string) => new TextEncoder().encode(letters).length;
  return before || after ? [off - size(before), off + size(after)] : null;
}

/** The word spelled wrong under a press, as its line under the words marks it; null where none is, or none is marked. */
export async function spelledAt(control: Control, press: At): Promise<Spelled | null> {
  if (document.querySelector(".spelling-card")) return null;
  const [{ anchor, focus }, seen] = (await Promise.all([control.execute("document.selection"), inspected(control)])) as [Chosen, Awaited<ReturnType<typeof inspected>>];
  if (JSON.stringify(anchor) !== JSON.stringify(focus)) return null;
  const { path, story } = focus, stage = stageOf(press.canvas), shown = shownOf(seen, stage);
  const { paragraph } = ((await control.execute("document.paragraph", { path, story }).catch(() => null)) ?? {}) as { paragraph?: Paragraph };
  const text = paragraph?.text ?? "", word = around(text, focus.off);
  if (!shown || !word) return null;
  const pressedOf = async ([from, to]: [from: number, to: number]) => {
    const [lines] = await wordLines(control, [{ path, story, from, to, text }]);
    return lines.find((one) => {
      const at = lineOnScreen(one, shown, stage);
      return at && holds(at, press);
    });
  };
  // Only of a word is it asked what it may be, and not of a press beside the words: the editor takes the asking for something
  // done to the document, and reads anew where the caret is to rest (the Office Editor's comment-marks.js).
  let line = await pressedOf(word);
  if (!line) return null;
  const [found, view] = (await together(control, [["review.suggestions"], ["view.state"]])) as [Issue | null, { proofing?: boolean }];
  const likeliest = offered(found ?? {})[0];
  if (found?.kind !== "spelling" || !likeliest || view.proofing === false) return null;
  if (found.start.off !== word[0] || found.end.off !== word[1]) line = await pressedOf([found.start.off, found.end.off]);
  if (!line) return null;
  const its = line, of = await spelledWord((command, params) => control.execute(command, params), found, { anchor, focus });
  const spot = (off: number): Spot => ({ path, story, off });
  return {
    likeliest, at: lineOnScreen(its, shown, stage)!,
    // Gone with the word, changed or left by what no key or press was heard of (spelledWord.ts).
    follow: (told) => {
      const stops = [followPages(control, stage, undefined, (now) => now && told(lineOnScreen(its, now, stage))),
        whenShown(control, () => void of.isIn().then((is) => is || told(null), () => undefined))];
      return () => stops.forEach((stop) => stop());
    },
    accept: ({ run }) => of.to(run, "review.applySuggestion", { text: likeliest }),
    ignore: ({ run }) => of.to(run, "review.ignoreAll"),
    learn: ({ run }) => of.to(run, "review.addToDictionary"),
    comment: async ({ run }) => (await of.stands()) && (await run("select.range", { anchor: spot(found.start.off), focus: spot(found.end.off) }), writeComment()),
    // The check of them all begins at the word pressed, not after it.
    check: async (doing) => ((await of.stands()) && (await doing.run("caret.set", { pos: spot(found.start.off) })), checkSpelling(doing)),
  };
}

const pictures = {
  ignore: "M165.66,101.66,139.31,128l26.35,26.34a8,8,0,0,1-11.32,11.32L128,139.31l-26.34,26.35a8,8,0,0,1-11.32-11.32L116.69,128,90.34,101.66a8,8,0,0,1,11.32-11.32L128,116.69"
    + "l26.34-26.35a8,8,0,0,1,11.32,11.32ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z",
  comment: "M216,48H40A16,16,0,0,0,24,64V224a15.84,15.84,0,0,0,9.25,14.5A16.05,16.05,0,0,0,40,240a15.89,15.89,0,0,0,10.25-3.78l.09-.07L83,208H216a16,16,0,0,0,16-16V64"
    + "A16,16,0,0,0,216,48ZM40,224h0ZM216,192H80a8,8,0,0,0-5.23,1.95L40,224V64H216Z",
  more: "M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128ZM128,72a12,12,0,1,0-12-12A12,12,0,0,0,128,72Zm0,112a12,12,0,1,0,12,12A12,12,0,0,0,128,184Z",
};
function button(className: string, words: string, press: () => void, picture?: string): HTMLButtonElement {
  const made = Object.assign(document.createElement("button"), { type: "button", className });
  made.addEventListener("click", press);
  if (!picture) return (made.textContent = words), made;
  const [svg, drawn] = [document.createElementNS("http://www.w3.org/2000/svg", "svg"), document.createElementNS("http://www.w3.org/2000/svg", "path")];
  for (const [name, value] of Object.entries({ viewBox: "0 0 256 256", width: "18", height: "18", "aria-hidden": "true" })) svg.setAttribute(name, value);
  drawn.setAttribute("d", picture);
  svg.append(drawn);
  made.append(svg);
  made.title = words;
  made.setAttribute("aria-label", words);
  return made;
}

/** How far over the word the box stands, and from the window's sides at least. */
const over = 4, edge = 8;

/** Shows the box; `act` does what a button of it is for, once it has gone. */
export function showSpelled({ likeliest, at, ...does }: Spelled, act: (what: Do) => unknown, onClosed: () => void) {
  const box = document.createElement("div");
  box.className = "spelled-box";
  box.dir = getComputedStyle(document.documentElement).direction;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", t("tools.spelling"));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    box.remove();
    onClosed();
  };
  const gone = (what: Do) => () => (close(), void act(what));
  const list = document.createElement("div");
  list.className = "review-list";
  list.setAttribute("role", "menu");
  list.hidden = true;
  const line = (label: MessageKey, what: Do) => {
    const made = button("", t(label), gone(what));
    made.setAttribute("role", "menuitem");
    return made;
  };
  list.append(line("context.dictionary", does.learn), line("tools.checkAll", does.check));
  const more = button("round", t("spelling.more"), () => more.setAttribute("aria-expanded", String(!(list.hidden = !list.hidden))), pictures.more);
  more.setAttribute("aria-haspopup", "menu");
  more.setAttribute("aria-expanded", "false");
  box.append(button("spelled-word", likeliest, gone(does.accept)), button("round", t("context.ignore"), gone(does.ignore), pictures.ignore),
    button("round", t("insert.comment"), gone(does.comment), pictures.comment), more, list);
  box.setAttribute("popover", "manual");
  document.body.append(box);
  box.showPopover?.();
  const stand = (now: DOMRect | null) => {
    if (closed || !now) return close();
    const [wide, tall] = [box.offsetWidth, box.offsetHeight], start = box.dir === "rtl" ? window.innerWidth - now.right : now.left;
    // Over the word; under it where that is under the toolbar.
    const top = now.top - over - tall, room = document.querySelector(".office-stage")?.getBoundingClientRect().top ?? 0;
    box.style.insetInlineStart = `${Math.max(edge, Math.min(start, window.innerWidth - wide - edge))}px`;
    box.style.insetBlockStart = `${top >= room ? top : now.bottom + over}px`;
  };
  stand(at);
  return { box, stand, close };
}
