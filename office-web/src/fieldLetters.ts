// A document's fields made or written anew while it is open — a variable put in, a cross-reference, those refreshed —
// drawn as those it opened with are: one whose letters no single font of its text's has in one that does, its own name
// kept after it (the package's field-fonts.js, which says why). It is of the thing that made the field, undone with it,
// and no suggestion where changes are suggested.
import { aside, together, type Call, type Control } from "./engineCalls";
import { pressed } from "./menus/keys";

/** The package's own-fonts.js, field-fonts.js and font-files.js, as one. */
export type FieldFonts = {
  fieldFont: (faces: string, own: string, inherited?: string) => string;
  isFieldFont: (name: string | undefined) => boolean;
  inEastAsian: (words: string) => boolean;
  fieldWritten: (control: Control, words: string, own: string, eastAsian: string) => Promise<string | null>;
  /** A document handed over, by its name's ending, a copy's page and a file as the page is left, all with their fields in their own fonts. */
  inOwnFonts: (bytes: Uint8Array, name: string) => Promise<Uint8Array>;
  pageInOwnFonts: (html: string) => string;
  inOwnFontsNow: (bytes: Uint8Array) => Uint8Array;
};
const files = ["own-fonts.js", "field-fonts.js", "font-files.js"];
/** Those of a package, or null of one without them. */
export const fieldFonts = (part: (name: string) => Promise<object>): Promise<FieldFonts | null> =>
  Promise.all(files.map(part)).then((each) => Object.assign({}, ...each) as FieldFonts).then((fonts) => ("inOwnFontsNow" in fonts ? fonts : null), () => null);

/** A font by the name its person knows: a field's own, not those it is drawn in. */
export const ownFont = (name: string) => name.replace(drawnIn, "").replace(/^[=@]/u, "");
const drawnIn = /^.*;leafen-field;/u;
/** The name a field's text has itself, "@" before one of the theme's; "" where only its style has one. */
const namedBy = (name = "") => name.replace(drawnIn, "").replace(/^=.*$/u, "");

type Pos = { story: unknown; path: number[]; off: number };
type Selected = { anchor: Pos; focus: Pos; format?: { font?: string; fontEastAsia?: string } } | null;
type Props = { font?: string; fontEa?: string };
type Read = { paragraph?: { text?: string; objects?: { type?: string; instr?: string; result?: string }[]; runs?: { len: number; props?: Props }[] } } | null;
type Inspected = { blocks?: { type: string; objects?: { type?: string }[] }[]; parts?: { id: number; fields?: unknown[] }[] } | null;
type Field = { pos: Pos; words: string; props: Props };

/** Whether a font is one a field is drawn in, not its text's own kept as one ("Cambria;leafen-field;=Cambria"). */
const isDrawn = (name = "") => drawnIn.test(name) && !name.startsWith(`${ownFont(name)};`);

/** What puts one field in before the caret, what may write any of the document's anew, and what sets those chosen in another font. */
const puts = /^(?:insert\.(?:field|crossReference)|references\.citation)$/u;
const rewrites = /^(?:references\.(?:updateFields|citationStyle|sources|bibliography|caption)|fields\.setCode)$/u;
/** Those of them that only answer where they are told nothing. */
const asks = /^references\.(?:citationStyle|sources)$/u;
const restyles = /^(?:format\.(?:font|clear)|edit\.pasteFormat)$/u;
/** What puts the words chosen, or their paragraphs whole, in a style, with what was set on them gone. */
const dresses = /^(?:para\.(?:style|normal|heading\d)|styles\.apply|format\.(?:charStyle|resetChar))$/u;
/** The keys that do so, which the engine takes itself. */
const dressing = ["Mod+Alt+1", "Mod+Alt+2", "Mod+Alt+3", "Mod+Shift+N"];
const dressesBy = (event: KeyboardEvent) => dressing.some((keys) => pressed(keys, event)) || (event.code === "Space" && (event.ctrlKey || event.metaKey));
/** What has a style look as the words chosen do, and those words be in it. */
const matches = /^styles\.(?:updateToMatch|create)$/u;
export const writesFields = (command: string, parameters: object = {}) =>
  [puts, rewrites, restyles, dresses, matches].some((one) => one.test(command)) && !(asks.test(command) && !Object.keys(parameters).length);

/** Fields laid out as the text around them, each letter in its font (the package's word-fields.js). */
const asText = /^\s*(?:HYPERLINK|TOC|ADDIN)\b/iu;
/** The character that stands for a field in its paragraph's text, three bytes long as the engine counts. */
const object = "\uFFFC", objectLength = 3;
const whole = (pos: Pos): Call => ["select.range", { anchor: pos, focus: { ...pos, off: pos.off + objectLength } }];
/** Sets what is chosen by the first of each in fonts, which is nothing the person changed, where what they do is suggested. */
async function setFonts(one: Control, places: [chosen: Call, props: Props][]) {
  const { trackChanges } = ((await one.execute("file.info")) ?? {}) as { trackChanges?: boolean };
  const tracks = (value: boolean): Call[] => (trackChanges ? [["review.trackChanges", { value }]] : []);
  await aside(one, places.map(([chosen, props]) => [...tracks(false), chosen, ["format.set", { props }], ...tracks(true)]));
}

/** A paragraph's fields: where each is in it, its words and the fonts its text names. */
function fieldsIn(read: Read | undefined, story: unknown, path: number[]): Field[] {
  const { text = "", objects = [], runs = [] } = read?.paragraph ?? {}, letters = new TextEncoder(), found: Field[] = [];
  let at = 0;
  text.split(object).slice(0, -1).forEach((before, n) => {
    at += letters.encode(before).length;
    const { type, instr = "", result = "" } = objects[n] ?? {};
    if (type === "field" && !asText.test(instr)) {
      let end = 0;
      found.push({ pos: { story, path, off: at }, words: result, props: runs.find(({ len }) => (end += len) > at)?.props ?? {} });
    }
    at += objectLength;
  });
  return found;
}

/** The fields in the paragraphs of these places, or those there alone. */
async function fieldsAt(control: Control, places: Pos[], alone = false): Promise<Field[]> {
  const one = ({ story, path }: Pos) => JSON.stringify([story, path]);
  const paragraphs = [...new Map(places.map((pos) => [one(pos), pos])).values()];
  const quiet: Control = { execute: (command, parameters) => control.execute(command, parameters).catch(() => null) };
  const reads = (await together(quiet, paragraphs.map(({ story, path }): Call => ["document.paragraph", { story, path }]))) as Read[];
  return paragraphs.flatMap(({ story, path }, n) => fieldsIn(reads[n], story, path))
    .filter(({ pos }) => !alone || places.some((place) => one(place) === one(pos) && place.off === pos.off));
}

async function allFields(control: Control): Promise<Field[]> {
  const told = (await control.execute("document.inspect").catch(() => null)) as Inspected;
  // A table's cells are told by their words alone.
  const inBody = told?.blocks?.some(({ type, objects = [] }) => type === "table" || objects.some((one) => one.type === "field"));
  const stories: unknown[] = [...(inBody ? ["body"] : []), ...(told?.parts ?? []).filter(({ fields = [] }) => fields.length).map(({ id }) => ({ part: id }))];
  if (!stories.length) return [];
  const answers = await aside(control, stories.map((story): Call[] => [["caret.set", { pos: { story, path: [0], off: 0 } }], ["select.all"], ["fields.selected"]]));
  return fieldsAt(control, answers.flatMap((each) => (each[2] as { pos: Pos }[] | null) ?? []).map(({ pos }) => pos));
}

/** Has a style that took its look from a field's words, or those typed after it, name the text's own fonts, not those these are drawn in; whether it had to. */
async function ownStyle(one: Control, { style, name }: { style?: string; name?: string }): Promise<boolean> {
  const { font = "", fontEastAsia = "", style: its } = ((await one.execute("document.selection")) as { format?: { font?: string; fontEastAsia?: string; style?: string } } | null)?.format ?? {};
  const took = [["font", font], ["fontEa", fontEastAsia]].filter(([, is]) => drawnIn.test(is));
  // One the theme names is the theme's again as the file is written.
  const own = took.filter(([, is]) => ownFont(is) && !namedBy(is).startsWith("@")).map(([which, is]) => [which, ownFont(is)]);
  if (own.length) await one.execute("styles.modify", { style: style ?? name ?? its, chr: Object.fromEntries(own) });
  return took.length > 0;
}

/** Draws the fields a command wrote, through `one`, the engine of the thing it is of (oneUndo.ts), where the person is or was (`was`) as it was done. */
export async function drawFields(one: Control, command: string, fonts: FieldFonts, parameters: object = {}, was: Selected = null): Promise<void> {
  if (matches.test(command) && !(await ownStyle(one, parameters))) return;
  const at = was ?? (puts.test(command) || dresses.test(command) ? ((await one.execute("document.selection")) as Selected) : null);
  const near = puts.test(command) ? at?.focus : null;
  const chosen = restyles.test(command) || dresses.test(command) ? ((await one.execute("fields.selected")) as { pos: Pos }[] | null) ?? [] : null;
  const places = near ? [{ ...near, off: near.off - objectLength }] : chosen && [...chosen.map(({ pos }) => pos), ...(at ? [at.anchor, at.focus] : [])];
  const fields = (places ? await fieldsAt(one, places, !dresses.test(command)) : await allFields(one)).filter(({ words, props }) => /[^\u0000-\u024F]/u.test(words) || fonts.isFieldFont(props.font));
  if (!fields.length) return;
  const looks = (await aside(one, fields.map(({ pos }): Call[] => [whole(pos), ["document.selection"]]))).map((each) => (each[1] as Selected)?.format);
  const calls: [Call, Props][] = [];
  let after: Props | null = null;
  for (const [n, { pos, words, props }] of fields.entries()) {
    // The font its text is in, its style's where it names none.
    const shown = { font: ownFont(looks[n]?.font ?? ""), fontEa: ownFont(looks[n]?.fontEastAsia ?? "") };
    const faces = await fonts.fieldWritten(one, words, namedBy(props.font) || shown.font, namedBy(props.fontEa));
    const inFaces = (drawn: Props): Props => ({
      font: fonts.fieldFont(drawn.font ?? "", namedBy(props.font), shown.font),
      ...(fonts.isFieldFont(props.fontEa) || (faces && fonts.inEastAsian(words)) ? { fontEa: fonts.fieldFont(drawn.fontEa ?? "", namedBy(props.fontEa), shown.fontEa) } : {}),
    });
    const look = inFaces(faces ? { font: faces, fontEa: faces } : shown);
    if ((!faces && !fonts.isFieldFont(props.font)) || (look.font === props.font && (look.fontEa ?? props.fontEa) === props.fontEa)) continue;
    calls.push([whole(pos), look]);
    after = inFaces(shown);
  }
  if (!calls.length) return;
  await setFonts(one, calls);
  // What is typed on after one put in is in the text's own font.
  if (near && after) await one.execute("format.set", { props: after });
}

/** How long after the last key what was typed is looked at, in milliseconds. */
const settled = 500;
/**
 * What is typed right after a field is in its font, as the engine has it, and is to be in the text's own: set so once the
 * typing rests, one undo with it. A field put in a style by the engine's keys is drawn anew then, too. Answers how to stop.
 */
export function watchTyped(control: Control & { one: (under?: string) => Control }, fonts: Promise<FieldFonts | null>): () => void {
  let timer = 0, composing = false;
  /** Where the person was at each of those keys since the typing last rested. */
  const dressed: Promise<Selected>[] = [];
  const look = async () => {
    for (const was of dressed.splice(0)) {
      const [own, at, list] = [await fonts, await was, (await control.execute("edit.undoHistory").catch(() => null)) as { undo?: string[] } | null];
      if (own && at && list?.undo?.length) await drawFields(control.one(list.undo[0]), "para.style", own, {}, at);
    }
    const { anchor, focus, format } = ((await control.execute("document.selection").catch(() => null)) ?? {}) as { anchor?: Pos; focus?: Pos; format?: { font?: string; fontEastAsia?: string } };
    if (!focus || JSON.stringify(anchor) !== JSON.stringify(focus) || !isDrawn(format?.font)) return;
    const [read, own] = [(await control.execute("document.paragraph", { story: focus.story, path: focus.path }).catch(() => null)) as Read, await fonts];
    const { text = "", runs = [] } = read?.paragraph ?? {}, letters = new TextEncoder();
    // The run the caret is at the end of, or in, from the field in it on.
    let end = 0;
    const run = runs.find(({ len }) => (end += len) >= focus.off), start = end - (run?.len ?? 0);
    const before = new TextDecoder().decode(letters.encode(text).slice(0, focus.off));
    const from = Math.max(start, letters.encode(before.slice(0, before.lastIndexOf(object) + 1)).length);
    if (!own || !run || !isDrawn(run.props?.font) || from >= focus.off) return;
    const kept = (name = "") => own.fieldFont(ownFont(name), namedBy(name), ownFont(name));
    const chosen: Call = ["select.range", { anchor: { ...focus, off: from }, focus }];
    await setFonts(control.one("Typing"), [[chosen, { font: kept(run.props?.font), ...(own.isFieldFont(run.props?.fontEa) ? { fontEa: kept(run.props?.fontEa) } : {}) }]]);
  };
  const rests = () => (window.clearTimeout(timer), (timer = window.setTimeout(() => !composing && void look().catch(() => undefined), settled)));
  const keyed = (event: KeyboardEvent) => void (dressesBy(event) && dressed.push(control.execute("document.selection").then((at) => at as Selected, () => null)));
  const heard = (event: Event) => ((composing = event.type === "compositionstart" || (composing && event.type !== "compositionend")), rests());
  const events = ["keyup", "compositionstart", "compositionend"];
  for (const name of events) window.addEventListener(name, heard, true);
  window.addEventListener("keydown", keyed, true);
  return () => (window.clearTimeout(timer), window.removeEventListener("keydown", keyed, true), events.forEach((name) => window.removeEventListener(name, heard, true)));
}
