// A file shown the moment it comes, before its editor can open it: the light
// view draws it to read (read.ts) — tens of kilobytes where the editor's
// engine is tens of megabytes, which a browser fetches the first time it
// opens a file of that kind —, and the editor takes its place once it has
// opened the file in its engine, at what the person was reading (seenThrough.ts),
// a presentation at the slide they were looking at. Where the file is read and not edited, what was drawn first is
// what is read. Where the opening waits for a save a page of the person's left
// here to reach the drive, that is what is drawn meanwhile (looksAt).
import { becameAddress } from "@leafen/shared-web/offlineMade";
import { takeOpening } from "./openingBegun";
import { prepareEngine, pressedPlace, readInLight, type EngineControl, type Kind, type Looks, type Presses } from "./engine";
import { editorTakes, onePlace } from "@leafen/shared-web/editorTakes";
import type { Control } from "./engineCalls";
import { untold } from "@leafen/shared-web/keptKeys";
import { windowOver } from "./keysBack";
import { openFile, type Reached } from "./offline";
import { engineBase, hangulBase } from "./packages";
import { isPlace, type Hears } from "./inHand";
import type { Held } from "./keptKeys";
import { leftHere, same } from "./leftSaves";
import { besideShown, foldSlides } from "./menus/besidePage";
import { keptView } from "./menus/viewKept";
import { canvasClear, commentsColumn, engineRuler, placeEdited, sideOf, startCanvas } from "./pagePlace";
import { pictured } from "./pictured";
import { seenThrough } from "./seenThrough";
import { readyLight } from "./read";
import { driveFacts, type DriveFacts } from "./wopi";
import "./first-look.css";
import { followPlace } from "./tabPlace";
import { takeFileLocale } from "./sheetFileLocale";
import { knownBeside } from "./keptBeside";
import { entriesOf, partOf } from "./zip";

/**
 * Where the package is, what the drive keeps of the file and how to open it,
 * as the page began them as it started (begin.ts) — once: the editor's own
 * askings after it are its own —, else asked now. A workbook takes the locale
 * kept with it, which what draws it first writes its numbers in; what the drive
 * keeps beside the file is known to the page, for a copy it may make of it.
 */
export async function begunOpening(fileId: string, hangul: boolean): Promise<[string | null, DriveFacts, () => Promise<Reached>]> {
  // A file made on this device, opened again where it was once it is in the drive: there.
  const there = await becameAddress(fileId, window.location.href);
  if (there) return window.location.replace(there), new Promise(() => undefined);
  const taken = takeOpening(fileId);
  const [base, facts] = await Promise.all([taken?.base ?? (hangul ? hangulBase() : engineBase()), taken?.facts ?? driveFacts(fileId)]);
  knownBeside(fileId, facts);
  if (!hangul) takeFileLocale(facts);
  return [base, facts, async () => (await taken?.reached) ?? openFile(fileId)];
}

export type FirstLook = {
  /** Draws the file to read: once, however many ask. */
  draw: () => Promise<void>;
  /**
   * The file is this, for one who may edit it or one who only reads, where what a page left of it here was drawn first:
   * drawn again where it is another — someone else saved it meanwhile, and what was left is in a copy —, and standing as it is where it isn't.
   */
  becomes: (content: () => Promise<Uint8Array>, editor: boolean) => void;
  /** The editor, `control` its engine's, has the file: it is drawn under what was drawn first, at what is read there, which goes then. */
  takeOver: (control: Looks, live: () => boolean, say: (opening: "under" | "seen") => void) => void;
  /** Once it has taken over. */
  over: () => Promise<void>;
  /**
   * Gives the editor the person: at the place they pressed in what was drawn, or a deck's slide they were at, with what
   * they typed there meanwhile (keptKeys.js), showing what they went on to read after. Where that place isn't to be found what they typed waits until it is pressed.
   * `stands` has the menus over the editor come: shortcuts pressed meanwhile are theirs, and so is the first one after.
   * `hears` has what the engine is given of it put on the device as what is typed in the file is.
   */
  handOver: (control: EngineControl, canvas: HTMLCanvasElement, stands: () => Promise<void>, hears?: Hears) => Promise<void>;
  /** The file is read after all: what was drawn shows again. */
  back: () => void;
};

/**
 * Has what draws a file of a kind to read come while the file itself comes,
 * and, where the person may edit it, the editor's engine come and compile
 * (engine.ts prepareEngine; `heard` hears its bytes come).
 */
export function readyToLook(base: string, kind: Kind | null, editor: boolean, heard: (come: number, there: number) => void): void {
  if (!kind) return;
  readyLight(base, kind);
  if (editor) prepareEngine(base, kind, heard);
}

/** Whether the file was drawn first, and for one who may edit it or one who only reads. */
export type Looked = "read" | "edit" | null;

/**
 * Whether keys are held, by one who may edit the file while it is drawn first and its editor still comes,
 * and whether what was drawn first shows: to read, and till the editor shows the file.
 */
export const shownFirst = (looked: Looked, phase: string, untouchable: boolean, opening: string | null) => ({
  holding: untouchable || (looked === "edit" && phase === "loading"),
  lightShown: phase === "reading" || (looked !== null && (phase === "loading" || (untouchable && (opening === "covered" || opening === "under")))),
});

type Looking = (kind: Kind, name: string, bytes: () => Promise<Uint8Array>, editor: boolean) => FirstLook;
/**
 * The looks an opening gives a file: at what a page of the person's left of it here, while that goes to the drive, which the
 * opening waits for (leftSaves.ts sendLeftSave) — a save of a megabyte and a half takes a slow line fourteen seconds —, then at
 * the file, once it is open. `at` draws one, `left` the first for a user who may edit, where there is any; the rest of the
 * opening goes on with what it answers, asked with the file's own kind, name and bytes and whether it is edited here.
 */
export function looksAt(at: Looking, left: { user: string; fileId: string; kind: () => Kind | null; name: string }): Looking {
  let first: FirstLook | null | undefined;
  void leftHere(left.user, left.fileId).then((bytes) => {
    const kind = bytes && first === undefined ? left.kind() : null;
    if (kind) void (first = at(kind, left.name, async () => bytes!, true)).draw().catch(() => undefined);
  }, () => undefined);
  return (kind, name, bytes, editor) => {
    const look = first ?? at(kind, name, bytes, editor);
    if (first) first.becomes(bytes, editor);
    else first = null;
    void look.draw().catch(() => undefined);
    return look;
  };
}

export function firstLook(base: string, kind: Kind, bytes: () => Promise<Uint8Array>, name: string, language: string,
  root: () => HTMLElement | null, tabs: () => HTMLElement | null, editing: boolean, keys: () => Held | null): FirstLook {
  let drawn: Promise<void> | null = null;
  // A workbook's sheets are listed under it, which the light view shows itself.
  let tabsShown = false;
  let slide = 0;
  // Where a document's page to be edited stands, let go of once the editor shows it or it is read after all.
  let unplace: () => void = () => undefined;
  // The editor took its place before it was drawn whole: the light view shows itself as it draws, and is put away again.
  let gone = false;
  // Where the person presses in it, for an editor: what is typed next goes there.
  let presses: Presses | null = null;
  let pressed = false;
  // What the editor keeps beside a document's page: the column of its comments and suggestions, where it has any.
  let beside = 0;
  // What they read in it, for a document's or a workbook's editor.
  const read = editing && kind !== "pptx" ? seenThrough(base, kind, root, tabs) : null;
  const places = editing ? pressedPlace(base) : null;
  void places?.catch(() => undefined);
  // The editor's taking over, let go of where the file is read after all.
  let taking: Promise<void> | null = null;
  const putAway = () => {
    const at = root();
    const under = tabs();
    if (under) under.hidden = true;
    if (at) at.hidden = true;
  };
  const paint = async () => {
    const at = root();
    const under = tabs();
    if (!at || !under) return;
    // Pages to be edited are drawn at the size the editor will show them at, not as wide as the window.
    if (editing) at.dataset.fit = "down";
    if (kind === "pptx") at.toggleAttribute("data-alone", !besideShown("pptx"));
    // Watched from before it shows: no press in it is missed.
    if (places) {
      // What a sheet has beside its cells tells a place none is written in; all else that tells none, where there is one alone.
      const heard = (place: object | null) => ((pressed = true), keys()?.press(place ?? (kind === "xlsx" && tabsShown ? null : untold)));
      const part = await places.catch(() => null);
      presses = part?.watchPresses(kind, at, under, heard) ?? null;
      if (!part) at.addEventListener("pointerdown", () => heard(null));
    }
    // Placed as its first page comes, and again once all of it has: drawn in the middle first, it moved as it was shown.
    const placed = editing && kind === "docx" && !gone ? standAsEdited(at, { beside: () => beside }) : null;
    if (placed) unplace = placed.stop;
    const content = await bytes();
    const commented = placed && withCards(content).then((has) => void (beside = has ? commentsColumn : 0), () => undefined);
    // A document's suggested changes shown, as the editor's markup shows them.
    await readInLight(base, kind, content, name, language, at, under, { changes: true });
    tabsShown = !under.hidden;
    await commented;
    placed?.place();
    if (gone) putAway();
  };
  return {
    draw: () => (drawn ??= paint()),
    becomes: (content, editor) => {
      const [first, left] = [drawn, bytes];
      [bytes, editing] = [content, editor];
      drawn = first && (async () => {
        const [was, now] = await Promise.all([left(), content()]);
        if (same(was, now)) return first;
        await first.catch(() => undefined);
        presses?.stop();
        unplace();
        root()?.replaceChildren();
        tabs()?.replaceChildren();
        await paint();
      })();
      void drawn?.catch(() => undefined);
    },
    takeOver: (control, live, say) => {
      let mine: Promise<void> | null = null;
      // A press under way ends on what it began on: a drag went on over the cover, and what it picked was picked no more.
      const letGoOf = async () => {
        while (presses?.down()) await new Promise((done) => window.setTimeout(done, 20));
        return taking === mine && live();
      };
      const take = async () => {
        if (presses?.down() && !(await letGoOf())) return;
        gone = true;
        if (kind === "docx") clearOutline(root(), beside);
        say("under");
        // A deck's slides down its side folded away in it, where they are to be, before it is seen (menus/besidePage.ts).
        const deck = kind === "pptx" && !besideShown("pptx") ? (globalThis as unknown as { deckcraft?: Control }).deckcraft : undefined;
        await pictured(deck && (() => foldSlides(deck)));
        if (!(await letGoOf())) return;
        await read?.shows(control);
        if (!(await letGoOf())) return;
        const at = root();
        unplace();
        if (at && kind === "pptx") slide = slideIn(at);
        putAway();
        say("seen");
      };
      taking = mine = take();
    },
    over: async () => taking ?? undefined,
    handOver: async (control, canvas, stands, hears) => {
      const part = await places?.catch(() => null);
      while (presses?.down()) await new Promise((done) => window.setTimeout(done, 20));
      presses?.stop();
      // Where the person was as its tab rested (tabPlace.ts), else a deck's slide they were at in what was drawn.
      const rested = pressed ? null : followPlace(kind, control);
      if (!pressed && !rested && slide > 0) await control.execute("slide.go", { index: slide }).catch(() => undefined);
      const show = async (place: object | null) => {
        if (place && "untold" in place) return onePlace(control, kind);
        if (!place || !part) return false;
        if (!("screen" in place)) return part.showPressed(kind, control, canvas, place);
        // Pressed on the editor itself, under its cover: there, as it stands already.
        const { x, y } = place.screen as { x: number; y: number }, on = canvas.getBoundingClientRect();
        await part.pressCanvas(canvas, x - on.left, y - on.top);
        return true;
      };
      const held = keys(), knows = async () => hears?.knows?.();
      if (held) hears?.takes(held.inHand);
      const given = Object.assign(Object.create(control) as EngineControl, { execute: (command: string, parameters?: object) => {
        if (command === "text.insert") hears?.puts?.((parameters as { text: string }).text);
        return control.execute(command, parameters);
      } });
      await held?.hand((kept, rests) => held.inHand.through(kept, async (pieces) => {
        if (pieces.length && !isPlace(pieces[0])) await knows();
        return editorTakes(given, canvas, kind, pieces, async (place) => (await show(place)) && (await knows(), true), windowOver, stands, rests);
      }, hears?.went), drawn ?? Promise.resolve());
      await stands();
      await read?.again(rested);
    },
    back: () => {
      presses?.stop();
      read?.stop();
      taking = null;
      gone = false;
      unplace();
      const at = root();
      const under = tabs();
      if (under && tabsShown) under.hidden = false;
      // Read after all, the pages are as wide as the window again, as the light view keeps them when it is resized.
      if (at?.dataset.fit) (delete at.dataset.fit, window.dispatchEvent(new Event("resize")));
    },
  };
}

/**
 * A document's page drawn for one who will edit it stands where its editor will draw it once the outline beside it has come
 * (pagePlace.ts placeEdited), not where it would move from as the editor comes: in the middle, or clear of the outline the
 * person keeps open or folded, past the ruler they keep. `previewed`, as the editor stands a page while its suggestions are
 * previewed settled: with no ruler, in the middle of the room left of the scroll bar. Placed again as the window changes.
 * `beside` what the editor will keep beside the page.
 */
export function standAsEdited(root: HTMLElement, { previewed = false, beside = () => 0 }: { previewed?: boolean; beside?: () => number } = {}):
  { place: () => void; stop: () => void } {
  let stopped = false;
  const wrapper = () => root.querySelector<HTMLElement>(":scope > .docx-wrapper");
  const place = () => {
    const box = wrapper();
    const page = root.querySelector<HTMLElement>("section.docx");
    const stage = root.parentElement;
    if (stopped || !box || !page || !stage || root.hidden) return;
    first.disconnect();
    box.style.removeProperty("inset-inline-start");
    const [ruler, side] = besidePage();
    const left = previewed ? placeEdited(root.clientWidth, page.offsetWidth, 0, side)
      : placeEdited(stage.clientWidth, page.offsetWidth, ruler, side, beside());
    const now = page.getBoundingClientRect().left - stage.getBoundingClientRect().left;
    if (Math.abs(left - now) > 0.5) box.style.setProperty("inset-inline-start", `${left - now}px`);
  };
  const first = new MutationObserver(place);
  first.observe(root, { childList: true, subtree: true });
  const resized = new ResizeObserver(place);
  resized.observe(root);
  return { place, stop: () => {
    stopped = true;
    first.disconnect();
    resized.disconnect();
    wrapper()?.style.removeProperty("inset-inline-start");
  } };
}

/** What stands beside a document's page in its editor, as the person keeps it: the ruler's width and the outline's. */
const besidePage = (): [number, number] => {
  const kept = keptView("docx");
  return [kept.ruler === false ? 0 : engineRuler, sideOf(besideShown("docx"))];
};

/** The editor's page, about to be drawn under the one read, clear of the outline to come: it stood in the middle till that came. */
function clearOutline(root: HTMLElement | null, beside: number): void {
  const page = root?.querySelector<HTMLElement>("section.docx");
  const stage = root?.parentElement;
  const canvas = stage?.querySelector("canvas");
  if (page && stage && canvas) startCanvas(canvas, canvasClear(stage.clientWidth, page.offsetWidth, ...besidePage(), beside));
}

/** Whether a Word file has comments or suggestions, whose cards its editor shows in a column beside the page (pageRow.ts). */
async function withCards(bytes: Uint8Array): Promise<boolean> {
  const has = async (name: string, what: RegExp) => {
    const entry = entriesOf(bytes)?.find((one) => one.name === name);
    return Boolean(entry) && what.test(new TextDecoder().decode(await partOf(bytes, entry!)));
  };
  return (await has("word/comments.xml", /<w:comment\b/u)) || has("word/document.xml", /<w:(?:ins|del|moveFrom|moveTo|\w+Change)\s/u);
}

/** The slide in view of a deck drawn to read, counted from 0: the first whose bottom is below the top third of the view. */
function slideIn(root: HTMLElement): number {
  const top = root.getBoundingClientRect().top + root.clientHeight / 3;
  const slides = [...root.querySelectorAll<HTMLElement>(SLIDES)];
  return Math.max(0, slides.findIndex((slide) => slide.getBoundingClientRect().bottom > top));
}

/** A slide as the light view draws a deck: each a box in the box pptx-renderer draws them in. */
const SLIDES = ":scope > div > div";
