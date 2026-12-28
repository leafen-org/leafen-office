// A presentation's comments, which are in the file itself: read of the engine slide by slide for the side sheet that
// shows them (SlideComments.tsx), and the window a new one is written in.
import type { Ask } from "./types";

type Engine = (command: string, params?: object) => Promise<unknown>;
type Said = { author: string; date: string; text: string; resolved: boolean; replies: Said[] };
/** A comment where it stands: the slide it is on, its number among that slide's, and what it is told apart by as others come and go. */
export type SlideComment = Said & { key: string; slide: number; index: number };
/** The slides with something said on them, in their order, and the one the person is at. */
export type SlidesSaid = { at: number; slides: { slide: number; said: SlideComment[] }[] };

export async function slidesSaid(engine: Engine): Promise<SlidesSaid> {
  const { slides, selection } = (await engine("document.inspect")) as { slides: { id: number }[]; selection?: { slide?: number } };
  const all = (await Promise.all(slides.map((_, slide) => engine("comment.list", { slide })))) as Said[][];
  const met = new Map<string, number>();
  const told = (slide: number) => (one: Said, index: number): SlideComment => {
    const key = JSON.stringify([slides[slide].id, one.author, one.date, one.text]), nth = met.get(key) ?? 0;
    met.set(key, nth + 1);
    return { ...one, key: `${key}${nth}`, slide, index };
  };
  return { at: selection?.slide ?? 0, slides: all.map((said, slide) => ({ slide, said: said.map(told(slide)) })).filter(({ said }) => said.length) };
}

/** Does something to a comment: the engine takes one of the slide it is at and no other, so it goes there first. */
export async function toComment(engine: Engine, { slide, index }: SlideComment, ...steps: [command: string, params: object][]): Promise<void> {
  await toSlide(engine, slide);
  for (const [command, params] of steps) await engine(command, { index, ...params });
}

export async function toSlide(engine: Engine, slide: number): Promise<void> {
  const { selection } = (await engine("document.inspect")) as { selection?: { slide?: number } };
  if (selection?.slide !== slide) await engine("slide.go", { index: slide });
}

/** The window a comment on the slide is written in: `run` puts it in, and `shown` has it seen beside the slide. */
export const commentAsk = (run: Engine, shown?: () => void): Ask => ({
  title: "insert.comment", fields: [{ name: "text", label: "ask.comment", kind: "lines" }], press: "ask.add",
  then: async ({ text }) => {
    if (await run("comment.add", { text })) shown?.();
  },
});
