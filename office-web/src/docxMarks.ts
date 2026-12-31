// A Word file's suggestions (its tracked changes) and comments as they are
// shown beside the pages (ReadingMargin.tsx), read from the file itself: who
// made each and when, which the light view's drawing of them (an <ins>, a
// <del>) doesn't say, and each one's colour. Each person who suggested has a
// colour of their own, in turn — those who took words out first, then those who
// put words in, each in the document's order. A comment is found in the drawing
// by its words and what stands before them. A suggestion in a header, a footer
// or a note is one as those of the body are; a header's, drawn on every page,
// is told once, by the first.
import { googleWrote } from "@leafen/shared-web/googleWrote";
import { part, resolvedOf, utcOf, W14 } from "./docxComments";
import { steps } from "./edits";
import { entriesOf, partOf } from "./zip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
/** Where Word keeps when a change was made by universal time. */
const W16DU = "http://schemas.microsoft.com/office/word/2023/wordml/word16du";

/** The colours for the people who suggest, in the order they are given (palette-editor.css). */
export const personColours = Array.from({ length: 8 }, (_, index) => `var(--suggester-${index + 1})`);

/** What of a page a change is in: its body, its header or footer, or the notes under it. */
type Area = "article" | "header" | "footer" | "ol";
/** A note whose number is in a change, and what is written in it. */
export type FileNote = { kind: "footnote" | "endnote"; id: string; text: string };
/** What a change is of that nothing is drawn of: the end of a page, of a column or of a line or a paragraph, or a field that shows no words. */
export type Unseen = "page" | "column" | "line" | "field";
/**
 * `unseen` what one with no words is of; `goesOn` one right after the change before it, by the same person; `row` the table row, counted among those put in or taken out whole, that the words go with; `part` the part of the file it is in, for a header's or a footer's;
 * `note` where the note it is in stands among the file's; `notes` those whose numbers are in it; `within` the change with the number of the note it is in, put in or taken out with it by the same person: they are one.
 */
export type Change = { kind: "ins" | "del"; author: string; date: string; text: string; area: Area; unseen?: Unseen;
  goesOn?: boolean; part?: string; row?: number; note?: number; notes?: FileNote[]; within?: number };
export type FileComment = { id: string; author: string; date: string; text: string; resolved: boolean; on: string; before: string; at: number };
/** `suggestions` how many there are: changes right after one another by one person are one (a word replaced), and so are a table's row put in or taken out with its words, and a note with its own. */
export type Marks = { changes: Change[]; comments: FileComment[]; colours: Map<string, string>; suggestions: number };

const none: Marks = { changes: [], comments: [], colours: new Map(), suggestions: 0 };
/** Words as they are compared with what is drawn: without their spaces, and the joining and soft hyphens and turns drawn for what is no letter in the file. */
export const bare = (words: string) => words.replace(/[\s\u00ad\u2011\u202a-\u202e]+/gu, "");

async function wordsIn(bytes: Uint8Array, name: string): Promise<string | null> {
  const entry = entriesOf(bytes)?.find((one) => one.name === name);
  return entry ? new TextDecoder().decode(await partOf(bytes, entry)) : null;
}
function parsed(xml: string | null): Document | null {
  if (xml === null) return null;
  const read = new DOMParser().parseFromString(xml, "application/xml");
  endsSaid(read);
  return read;
}
const xmlOf = async (bytes: Uint8Array, name: string) => parsed(await wordsIn(bytes, name));

/** A break of a kind no file has: the end of a paragraph. */
const ofParagraph = "paragraph";
/** Says the end of each paragraph put in or taken out last in it, as the light view does (light-unseen.js): the file has it among what the paragraph looks like. */
function endsSaid(read: Document): void {
  const own = (at: Element | undefined, name: string) => [...(at?.children ?? [])].find((one) => one.localName === name);
  for (const paragraph of [...read.getElementsByTagNameNS(W, "p")]) {
    const mark = [...(own(own(paragraph, "pPr"), "rPr")?.children ?? [])].find(kindOf);
    if (!mark) continue;
    const [said, run, end] = [mark.cloneNode(false) as Element, read.createElementNS(W, "w:r"), read.createElementNS(W, "w:br")];
    end.setAttributeNS(W, "w:type", ofParagraph);
    run.append(end);
    said.append(run);
    paragraph.append(said);
  }
}

/** What may stand between two changes that are one: marks of no width. */
const unseen = new Set(["proofErr", "bookmarkStart", "bookmarkEnd", "permStart", "permEnd"]);
const attr = (at: Element, name: string) => at.getAttributeNS(W, name) ?? at.getAttribute(`w:${name}`) ?? "";
/** What a note's number stands as in the file's words: the file has none, the drawing counts it. */
export const noteMark = "\ufffc";
/** And a letter of a symbol font, which the file has by its place there: the drawing has it as a letter. */
export const symbolMark = "\ufffd";
/** What a run has beside its words that the drawing has as letters; a note's own number, where the note is, too. */
const letters = new Map([["footnoteReference", noteMark], ["endnoteReference", noteMark], ["footnoteRef", noteMark], ["endnoteRef", noteMark],
  ["sym", symbolMark], ["softHyphen", "\u00ad"], ["tab", "\t"], ["ptab", "\t"], ["noBreakHyphen", "\u2011"]]);
/** The words in something of the file, as they are drawn: those over others after them, where the file has them before. */
const wordsOf = (at: Element): string => {
  if (at.localName === "t" || at.localName === "delText") return at.textContent ?? "";
  if (at.parentElement?.localName === "r" && letters.has(at.localName)) return letters.get(at.localName)!;
  const parts = [...at.children];
  return (at.localName === "ruby" ? parts.reverse() : parts).map(wordsOf).join("");
};

/** Whether something puts words in or takes them out; words moved are drawn as taken out where they were and put in where they went. */
const kinds: Record<string, Change["kind"]> = { ins: "ins", moveTo: "ins", del: "del", moveFrom: "del" };
const kindOf = (at: Element): Change["kind"] | undefined => kinds[at.localName];

/**
 * When something was made, by the clock of who made it: a Word file's date is what that clock said, though it ends in Z
 * as a universal time does — which it keeps apart, where it has it, and which it is in some (`google`, told by googleWrote.js).
 */
const madeAt = (date: string, utc: string, google: boolean) => utc || (google ? date : date.replace(/Z$/u, ""));

/** Whether something of the file, or of its drawing, holds a picture; one put in by itself has no words. */
export const pictured = (at: Element) => at.querySelector("drawing, pict, object, img, svg, canvas") !== null;
/** Whether there is something of a change drawn to be told: one of what nothing is drawn of is named so by the light view (light-unseen.js). */
const toTell = (drawn: Element) => Boolean(drawn.textContent) || pictured(drawn) || drawn.querySelector(".unseen-change") !== null;
/** What one of the file with no words is of: a field, or the furthest that ends in it. */
function unseenIn(at: Element): Unseen | undefined {
  const held = [...at.getElementsByTagNameNS(W, "*")];
  if (held.some((one) => one.localName === "fldSimple" || (one.localName === "fldChar" && attr(one, "fldCharType") === "begin"))) return "field";
  const ends = held.filter(({ localName }) => localName === "br" || localName === "cr").map((one) => attr(one, "type"));
  return ends.includes("page") ? "page" : ends.includes("column") ? "column" : ends.length ? "line" : undefined;
}
/** Whether there is something of a change of the file to be told. */
const holds = (at: Element) => Boolean(wordsOf(at)) || pictured(at) || unseenIn(at) !== undefined;
/** What stands right before a change, marks of no width and what holds nothing passed over: at a paragraph's start, the end of the one above it, where that was put in or taken out. */
function aheadOf(at: Element): Element | null {
  const past = (one: Element | null | undefined) => {
    let here = one;
    while (here && (unseen.has(here.localName) || here.localName === "pPr" || (kindOf(here) && !holds(here)))) here = here.previousElementSibling;
    return here ?? null;
  };
  const here = past(at.previousElementSibling);
  if (here || at.parentElement?.localName !== "p") return here;
  const above = past(at.parentElement.previousElementSibling), last = above?.localName === "p" ? past(above.lastElementChild) : null;
  return last && kindOf(last) && [...last.getElementsByTagNameNS(W, "br")].some((one) => attr(one, "type") === ofParagraph) ? last : null;
}

/** What a table's row is put in or taken out by, where it is: `w:ins` or `w:del` among its properties. */
const rowMark = (row: Element | null | undefined) => {
  const props = [...(row?.children ?? [])].find((one) => one.localName === "trPr");
  const [put, taken] = ["ins", "del"].map((kind) => [...(props?.children ?? [])].find((one) => one.localName === kind));
  return taken ?? put;
};

/** The file's suggestions in the document's order, its comments with the words they are on, and each suggester's colour. */
export async function readMarks(bytes: Uint8Array): Promise<Marks> {
  const [words, notes, ids, dates, threads] = await Promise.all([wordsIn(bytes, "word/document.xml"), xmlOf(bytes, "word/comments.xml"),
    ...["commentsIds", "commentsExtensible", "commentsExtended"].map((name) => part(bytes, `word/${name}.xml`))]);
  const body = parsed(words);
  if (!body) return none;
  const google = await googleWrote(entriesOf(bytes)!.map(({ name }) => name), () => words!);
  const changes: Change[] = [];
  const comments = new Map<string, FileComment>();
  const [utc, resolved] = [utcOf(ids, dates), resolvedOf(threads)];
  for (const note of notes?.getElementsByTagNameNS(W, "comment") ?? []) {
    const paragraphs = [...note.getElementsByTagNameNS(W, "p")];
    const last = paragraphs.at(-1)?.getAttributeNS(W14, "paraId") ?? "", date = madeAt(attr(note, "date"), utc(last), google);
    const text = paragraphs.map(wordsOf).join("\n").replace(/[\ufffc\ufffd]/gu, "").trim();
    comments.set(attr(note, "id"), { id: attr(note, "id"), author: attr(note, "author"), date, text, resolved: resolved(last), on: "", before: "", at: Infinity });
  }
  const noted = new Map(await Promise.all((["footnote", "endnote"] as const).map(async (kind) => {
    const referred = [...body.getElementsByTagNameNS(W, `${kind}Reference`)].map((one) => attr(one, "id"));
    const held = referred.length ? await xmlOf(bytes, `word/${kind}s.xml`) : null;
    const byId = new Map([...(held?.getElementsByTagNameNS(W, kind) ?? [])].map((one) => [attr(one, "id"), one]));
    // In the order the body refers to them, which is how they are drawn.
    return [kind, new Map(referred.flatMap((id) => (byId.has(id) ? [[id, byId.get(id)!]] : [])))] as const;
  })));
  // And as the file has them, which is how the editor counts them (noteChanges.ts).
  const follows = (one: Element, other: Element) => (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  const inFile = [...noted.values()].flatMap((all) => [...all.values()].sort(follows));
  const stands = new Map(inFile.map((note, n): [Document | Element, number] => [note, n]));
  const noteOf = (reference: Element): FileNote => {
    const kind = reference.localName === "endnoteReference" ? "endnote" : "footnote", id = attr(reference, "id");
    const words = (note?: Element) => [...(note?.getElementsByTagNameNS(W, "p") ?? [])].map(wordsOf).join(" ").replace(/[\s\ufffc\ufffd]+/gu, " ").trim();
    // Its words but those taken out of it; or these, where it went with them.
    const whole = noted.get(kind)?.get(id), left = whole?.cloneNode(true) as Element | undefined;
    left?.querySelectorAll("del, moveFrom").forEach((gone) => gone.remove());
    return { kind, id, text: words(left) || words(whole) };
  };
  // Each part walked in order: its words, each change with what it holds, each comment from its start to its end.
  let read = "";
  let suggestions = 0;
  let rows = 0;
  const open = new Map<string, number>();
  const walk = (whole: Document | Element, area: Area, named?: string, note?: Omit<FileNote, "text">) => {
    // The note itself put in or taken out: what the same person put in it, or took out, goes with it.
    const itself = note ? changes.findIndex(({ notes: its }) => its?.some(({ kind, id }) => kind === note.kind && id === note.id)) : -1;
    let row: { at: Element; mark: Element } | undefined;
    for (const at of whole.getElementsByTagNameNS(W, "*")) {
      const name = at.localName;
      if (name === "ruby" || ((name === "t" || name === "delText") && !at.closest("ruby"))) read += wordsOf(at);
      else if (name === "tr" && !row?.at.contains(at)) {
        const mark = rowMark(at);
        // Rows of one person's right under one another are one.
        const goesOn = mark && row?.at === at.previousElementSibling && mark.localName === row?.mark.localName && attr(row.mark, "author") === attr(mark, "author");
        if (mark && !goesOn) [suggestions, rows] = [suggestions + 1, rows + 1];
        row = mark && { at, mark };
      } else if (kindOf(at) && !at.parentElement?.closest("ins, del, moveTo, moveFrom")) {
        if (!holds(at)) continue;
        const text = wordsOf(at), nothing = text || pictured(at) ? undefined : unseenIn(at);
        const ahead = aheadOf(at);
        const goesOn = ahead !== null && kindOf(ahead) !== undefined && attr(ahead, "author") === attr(at, "author");
        const kind = kindOf(at)!;
        const withRow = row?.at.contains(at) && row.mark.localName === kind && attr(row.mark, "author") === attr(at, "author");
        const within = itself >= 0 && changes[itself].kind === kind && changes[itself].author === attr(at, "author");
        if (!goesOn && !withRow && !within) suggestions += 1;
        const its = [...at.querySelectorAll("footnoteReference, endnoteReference")].map(noteOf);
        const date = madeAt(attr(at, "date"), at.getAttributeNS(W16DU, "dateUtc") ?? "", google);
        changes.push({ kind, author: attr(at, "author"), date, text, area, ...(nothing ? { unseen: nothing } : {}), ...(goesOn ? { goesOn } : {}),
          ...(named ? { part: named } : {}), ...(note ? { note: stands.get(whole) } : {}), ...(withRow ? { row: rows } : {}), ...(its.length ? { notes: its } : {}), ...(within ? { within: itself } : {}) });
      } else if (name === "commentRangeStart") open.set(attr(at, "id"), read.length);
      else if (name === "commentRangeEnd") {
        const id = attr(at, "id");
        const from = open.get(id);
        const comment = comments.get(id);
        if (from === undefined || !comment) continue;
        open.delete(id);
        Object.assign(comment, { on: read.slice(from), before: bare(read.slice(Math.max(0, from - 40), from)).slice(-12), at: from });
      }
    }
  };
  walk(body, "article");
  for (const [kind, all] of noted) for (const [id, note] of all) walk(note, "ol", undefined, { kind, id });
  for (const { name } of entriesOf(bytes) ?? []) {
    const area = /^word\/(header|footer)\d*\.xml$/u.exec(name)?.[1] as Area | undefined;
    const held = area && (await xmlOf(bytes, name));
    if (area && held) walk(held, area, name);
  }
  const colours = new Map<string, string>();
  for (const kind of ["del", "ins"]) {
    for (const change of changes) {
      if (change.kind === kind && !colours.has(change.author)) colours.set(change.author, personColours[colours.size % personColours.length]);
    }
  }
  // Listed in the order of where they are, one not found in the body last.
  const placed = [...comments.values()].filter((comment) => comment.text).sort((one, other) => one.at - other.at);
  return { changes, comments: placed, colours, suggestions };
}

/** What stands right before a node, empty text and a change there is nothing to tell of passed over. */
function before(node: Node): Node | null {
  const passed = (at: Node) => (at.nodeType === Node.TEXT_NODE ? !at.textContent?.trim() : at instanceof Element && at.matches("ins, del") && !toTell(at));
  let at = node.previousSibling;
  while (at && passed(at)) at = at.previousSibling;
  return at;
}

/** The suggestions drawn, in the document's order: changes right after one another are one (a word replaced, words with the ends of their paragraphs), and so are those of a table's row put in or taken
   out, and a note's number with what goes with it in the note; one that goes on on the next page is the one it goes on from, and one of a header is that of the first page it is on. */
export function changeGroups(root: HTMLElement): HTMLElement[][] {
  const found: HTMLElement[][] = [];
  for (const change of root.querySelectorAll<HTMLElement>("section.docx :is(ins, del):not([data-continued], [data-again])")) {
    if (change.parentElement?.closest("ins, del") || !toTell(change)) continue;
    const { within } = change.dataset;
    const itself = within && found.find((parts) => parts.some((part) => part.dataset.change === within));
    if (itself) {
      itself.push(change);
      continue;
    }
    const last = found.at(-1);
    const follows = last && change.dataset.goesOn && Number(change.dataset.change) === Number(last.at(-1)!.dataset.change) + 1;
    const goesOn = last && (follows || (change.dataset.row && change.dataset.row === last[0].dataset.row) || (before(change) === last.at(-1) && change.dataset.author === last[0].dataset.author));
    if (last && goesOn) last.push(change);
    else found.push([change]);
  }
  return found;
}

const marked = (words: string) => new RegExp(`^${words.split(/[\ufffc\ufffd]/u).map((one) => one.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&")).join(".{1,8}")}$`, "u");

/** Whether a change of the file is one drawn: of a kind, and of the words, or the first of them where the rest goes on on the next page; a note's number is any, as a symbol. */
function isDrawn({ kind, text }: Change, drawn: HTMLElement, said = drawn.textContent): boolean {
  if (drawn.tagName.toLowerCase() !== kind) return false;
  const [words, held] = [bare(said ?? ""), bare(text)];
  if (held.includes(noteMark) || held.includes(symbolMark)) return marked(held).test(words);
  return words === held || (words !== "" && held !== "" && (held.startsWith(words) || words.startsWith(held)));
}

/**
 * Has each change drawn say who made it and when, and wear its maker's colour (--person), the parts it goes on in on the
 * next pages too: matched to the file's in order, by kind and words, each area of the pages with its own.
 */
export function markChanges(root: HTMLElement, { changes, colours }: Marks): void {
  const told = new Set<number>();
  const say = (drawn: HTMLElement, at: number) => {
    const { author, goesOn, row, within } = changes[at];
    Object.assign(drawn.dataset, { author, change: String(at), ...(goesOn ? { goesOn: "1" } : {}), ...(row ? { row: String(row) } : {}), ...(within === undefined ? {} : { within: String(within) }) });
    drawn.style.setProperty("--person", colours.get(author) ?? personColours[0]);
  };
  const all = (within: Element[]) => within.flatMap((one) => [...one.querySelectorAll<HTMLElement>("ins, del")].filter((drawn) => !drawn.parentElement?.closest("ins, del") && toTell(drawn)));
  const match = (drawn: HTMLElement[], own: number[]) => {
    const first = drawn.filter((one) => !one.dataset.continued);
    // One that begins with a page's end has its words on the next page alone.
    const said = new Map<HTMLElement, string>();
    let begun: HTMLElement | undefined;
    for (const one of drawn) {
      if (!one.dataset.continued) said.set((begun = one), one.textContent ?? "");
      else if (begun && !said.get(begun)) said.set(begun, one.textContent ?? "");
    }
    const pairs = new Map(steps(own, first, (at, one) => isDrawn(changes[at], one, said.get(one))).filter(({ how }) => how === "same").map(({ from, to }) => [first[to], own[from]]));
    let last: number | undefined;
    for (const one of drawn) {
      if (!one.dataset.continued) last = pairs.get(one);
      if (last !== undefined) say(one, last);
    }
    return pairs;
  };
  const of = (area: Area) => [...changes.keys()].filter((at) => changes[at].area === area);
  for (const area of ["article", "ol"] as const) match(all([...root.querySelectorAll(`section.docx > ${area}`)]), of(area));
  for (const area of ["header", "footer"] as const) {
    const own = of(area);
    const parts = [...new Set(own.map((at) => changes[at].part))].map((part) => own.filter((at) => changes[at].part === part));
    if (!parts.length) continue;
    for (const one of root.querySelectorAll(`section.docx > ${area}`)) {
      const drawn = all([one]);
      // Which of the file's headers is drawn here is told by what changed in it.
      const here = parts.find((part) => part.length === drawn.length && part.every((at, index) => isDrawn(changes[at], drawn[index]))) ?? own;
      for (const [change, at] of match(drawn, here)) {
        change.toggleAttribute("data-again", told.has(at));
        told.add(at);
      }
    }
  }
}

/** The drawn body's words, each letter but spaces with the text and the place it is at. */
function lettersOf(root: HTMLElement): { letters: string; at: [Text, number][] } {
  let letters = "";
  const at: [Text, number][] = [];
  for (const body of root.querySelectorAll("section.docx > article")) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      for (let index = 0; index < text.data.length; index += 1) {
        if (/\s/u.test(text.data[index])) continue;
        letters += text.data[index];
        at.push([text, index]);
      }
    }
  }
  return { letters, at };
}

/** Where each comment is in the drawn body, found in the document's order; null where its words can't be found. */
export function commentRanges(root: HTMLElement, comments: FileComment[]): (Range | null)[] {
  if (!comments.length) return [];
  const { letters, at } = lettersOf(root);
  let from = 0;
  return comments.map(({ on, before: ahead }) => {
    const words = bare(on);
    if (!words) return null;
    let start = letters.indexOf(ahead + words, from);
    start = start >= 0 ? start + ahead.length : letters.indexOf(words, from);
    if (start < 0) return null;
    from = start + words.length;
    const range = document.createRange();
    range.setStart(at[start][0], at[start][1]);
    range.setEnd(at[from - 1][0], at[from - 1][1] + 1);
    return range;
  });
}
