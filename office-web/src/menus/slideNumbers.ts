// Insert › Slide numbers of a presentation. Where the caret is in a text a number goes in there; else a window has them on
// every slide or on those chosen, or takes them away (SlideNumbersWindow.tsx). The engine puts a number where a slide's
// layout has a place for one, and nothing without a word where it has none, as in many a received file and in ours: such a
// layout is given its places first, as the engine has them, and the number stands at the right end of its own, at whose
// left the engine has it. One with places for a date or a footer and none for a number is given no more: that is said.
import type { Call } from "../engineCalls";
import { t } from "../i18n";
import type { Do } from "./types";

type Run = (command: string, params?: object) => Promise<unknown>;
type Deck = { selection?: { slide?: number; slides?: number[]; text?: unknown; shapes?: number[]; target?: { kind?: string } }; slides?: { id: number }[] };
type Slide = { shapes?: { placeholder?: string | null }[]; layout?: string };

/** The commands that give a layout its places for a date, a footer and a number. */
export const numberPlaces = ["edit.undo", "slide.go", "view.slideMaster", "master.placeholders", "edit.selectAll", "edit.select", "edit.deselect", "format.align", "view.closeMaster"];

/** The slide shown and those chosen, by where they are in the deck, and of each slide its layout and whether it has a number. */
export async function numbersNow(run: Run) {
  const { selection = {}, slides = [] } = ((await run("document.inspect")) ?? {}) as Deck;
  const each = (await Promise.all(slides.map((_, index) => run("slide.inspect", { index })))) as (Slide | undefined)[];
  return {
    at: selection.slide ?? 0,
    chosen: slides.flatMap(({ id }, index) => (selection.slides?.includes(id) ? [index] : [])),
    slides: each.map((slide) => ({ layout: slide?.layout, has: !slide || Boolean(slide.shapes?.some(({ placeholder }) => placeholder === "sldNum")) })),
  };
}

const sent = (run: Run, calls: Call[]) => Promise.all(calls.map(([command, params]) => run(command, params ?? {})));
/**
 * Gives layouts their places, each opened in the theme builder by `open` and left by `leave`, the number's words at the
 * right of its own. What is done of all of them at a time is sent together, so that the theme builder is never drawn.
 */
async function givePlaces(run: Run, layouts: { open: Call[]; leave: Call[] }[]): Promise<void> {
  const inEach = async (calls: (at: number) => Call[]) => {
    const each = layouts.map(({ open, leave }, at) => ({ before: open.length, calls: calls(at), all: [...open, ...calls(at), ...leave] }));
    const told = await sent(run, each.flatMap(({ all }) => all));
    let from = 0;
    return each.map(({ before, calls: its, all }) => told.slice((from += all.length) - all.length + before, from - all.length + before + its.length));
  };
  const placed = await inEach(() => [["master.placeholders", { footers: true }], ["edit.selectAll"], ["document.inspect"]]);
  const ids = placed.map((told) => (told[2] as Deck | undefined)?.selection?.shapes ?? []);
  const shapes = (await inEach((at) => ids[at].map((id) => ["shape.inspect", { id }]))) as ({ shape?: { id: number; ph?: { kind?: string } | null } } | undefined)[][];
  await inEach((at) => {
    const number = shapes[at].find((one) => one?.shape?.ph?.kind === "slideNum")?.shape?.id;
    return [...(number === undefined ? [] : [["edit.select", { ids: [number] }], ["format.align", { align: "right" }]] as Call[]), ["edit.deselect"]];
  });
}

/** What the engine does to the slides of some layouts, each tried on one of its own and taken back before it is drawn: whether they are given a number, and whether they are title slides. What may be done again after it leaves a title slide as it is. */
async function triedOn(run: Run, slides: { index: number; layout?: string }[]): Promise<Map<string | undefined, { given: boolean; title: boolean }>> {
  const numbered = (hideOnTitle: boolean): Call => ["design.headerFooter", { slideNumber: true, hideOnTitle, all: false }];
  // The one step, in the frame it was done in: what was typed before it is looked at by any other undo first (the package's one-step.js).
  const back: Call = ["edit.undo", { steps: 1 }];
  const each = slides.filter(({ layout }, at) => slides.findIndex((one) => one.layout === layout) === at);
  const calls = each.map(({ index }): Call[] => [["slide.go", { index }], numbered(false), ["slide.inspect", { index }], back, numbered(true), ["slide.inspect", { index }], back]);
  const told = await sent(run, calls.flat()), has = (slide: unknown) => Boolean((slide as Slide | undefined)?.shapes?.some(({ placeholder }) => placeholder === "sldNum"));
  return new Map(each.map(({ layout }, at) => {
    const [, , on, , , off] = told.slice(at * 7, at * 7 + 7), given = has(on);
    return [layout, { given, title: given && !has(off) }];
  }));
}

/**
 * Has the slides numbered, or not: those of `only`, or all of them; not the title slides where said. Answers whether the
 * layout of any has no place for one. What the slides are given is `one` thing to undo; the layouts' places, which nobody
 * sees without it, are put in by the engine as it is: each command of `one` has the deck read before it. The engine keeps
 * a step of a slide it changes nothing of too, which that doesn't show: only those that change are gone to.
 */
export async function numberSlides(run: Run, one: Run, { show, notOnTitle, only }: { show: boolean; notOnTitle: boolean; only: number[] | null }): Promise<boolean> {
  const { at, chosen, slides } = await numbersNow(run);
  const back: Call[] = [["slide.go", { index: at }], ...(chosen.length > 1 ? [["slide.selectSlides", { indices: chosen }] as Call] : [])];
  const asked = slides.map((slide, index) => ({ ...slide, index })).filter(({ index }) => !only || only.includes(index));
  const put = async (changed: { index: number }[]) => {
    const all = !only, set: Call = ["design.headerFooter", { slideNumber: show, hideOnTitle: show && notOnTitle, all }];
    if (changed.length) await sent(one, [...(all ? changed.slice(0, 1) : changed).flatMap(({ index }): Call[] => [["slide.go", { index }], set]), ...back]);
  };
  if (!show) return (await put(asked.filter(({ has }) => has)), false);
  const lacking = asked.filter(({ has }) => !has);
  if (!lacking.length && !notOnTitle) return false;
  let does = await triedOn(run, asked);
  const nowhere = lacking.filter(({ layout }) => !does.get(layout)?.given);
  if (nowhere.length) {
    await givePlaces(run, nowhere.filter(({ layout }, n) => nowhere.findIndex((one) => one.layout === layout) === n)
      .map(({ index }) => ({ open: [["slide.go", { index }], ["view.slideMaster"]], leave: [["view.closeMaster"]] })));
    does = await triedOn(run, asked);
  }
  await sent(run, back);
  const wanted = ({ layout, has }: (typeof asked)[number]) => { const { given = false, title = false } = does.get(layout) ?? {}; return title && notOnTitle ? false : has || given; };
  await put(asked.filter((slide) => wanted(slide) !== slide.has));
  return lacking.some(({ layout }) => !does.get(layout)?.given);
}

/** Insert › Slide numbers: at the caret in a text, the window, or in the theme builder the number of the layout edited there. */
export const slideNumber: Do = async (doing) => {
  const run: Run = (command, params) => doing.run(command, params);
  const { selection } = ((await run("document.inspect")) ?? {}) as Deck, kind = selection?.target?.kind;
  if (selection && !selection.text && kind === "slides" && doing.chips?.window) return doing.chips.window("numbers");
  if (!selection || selection.text || (kind !== "slides" && kind !== "layout")) return void (await run("insert.slideNumber"));
  const lacking = async () => (await numbersNow(run)).slides.filter(({ has }) => !has).length;
  const before = await lacking();
  if (!before) return doing.tell?.(t("slides.allNumbered"));
  await run("insert.slideNumber");
  if (!(await lacking())) return;
  await run("edit.undo");
  await givePlaces(run, [{ open: [], leave: [] }]);
  await run("insert.slideNumber");
  const without = await lacking();
  if (without === before) await run("edit.undo");
  if (without) doing.tell?.(t("slides.noNumberPlace"));
};
