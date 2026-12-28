// Where a document's links stand on its pages, a line of each at a time, as its engine tells where its letters are.
import type { Spot } from "../../chosenCells";
import { together, type Call, type Control } from "../../engineCalls";
import type { Paragraph } from "../wordObjectChosen";
import type { OnPage } from "../pagesShown";

/** Some of a paragraph's words, from where to where in the bytes the engine counts in, and what they are. */
export type Words = { path: Spot["path"]; story: Spot["story"]; from: number; to: number; text: string };
/** A line of them, in its page's points, and the bytes it goes from and to. */
export type WordLine = { page: number; pageWidth: number; box: [left: number, top: number, width: number, height: number]; from: number; to: number };

/** How many places are asked in a command, and how many letters of one link at most: past them its line is told by those before. */
const perCall = 384;
const most = 1_500;
const encoder = new TextEncoder();

/** The bytes a paragraph's letters start at, from one to another, that one with them. */
function starts({ text, from, to }: Words): number[] {
  const found: number[] = [];
  let at = 0;
  for (const letter of text) {
    if (at >= from && at < to) found.push(at);
    at += encoder.encode(letter).length;
    if (at >= to || found.length >= most) break;
  }
  return [...found, to];
}

async function placesAt(control: Control, spots: Spot[]): Promise<(OnPage | null)[]> {
  const calls: Call[] = [];
  for (let from = 0; from < spots.length; from += perCall) calls.push(["document.layout", { at: spots.slice(from, from + perCall) }]);
  const told = (await together(control, calls)) as { places?: (OnPage | null)[] }[];
  return told.flatMap((one, n) => one?.places ?? new Array<null>((calls[n][1] as { at: Spot[] }).at.length).fill(null));
}
const sameLine = (one: OnPage, other: OnPage) => one.page === other.page && Math.abs(one.y - other.y) < 1;

/** The lines each of `links` stands in. One in a line is told by its two ends; one over several, by all its letters. */
export async function wordLines(control: Control, links: Words[]): Promise<WordLine[][]> {
  const spot = ({ path, story }: Words, off: number) => ({ path, story, off }) as Spot;
  const ends = await placesAt(control, links.flatMap((one) => [spot(one, one.from), spot(one, one.to)]));
  const lines = links.map((one, n): WordLine[] | null => {
    const [first, last] = [ends[2 * n], ends[2 * n + 1]];
    if (!first || !last) return [];
    if (!sameLine(first, last)) return null;
    return [{ page: first.page, pageWidth: first.pageWidth, box: [Math.min(first.x, last.x), first.y, Math.abs(last.x - first.x), first.h], from: one.from, to: one.to }];
  });
  const long = links.filter((_, n) => lines[n] === null);
  if (!long.length) return lines as WordLine[][];
  const offs = long.map(starts);
  const all = await placesAt(control, long.flatMap((one, n) => offs[n].map((off) => spot(one, off))));
  let next = 0;
  const parted = offs.map((of) => {
    const places = all.slice(next, (next += of.length));
    const found: { at: OnPage; left: number; right: number; from: number; to: number; last: number; step: number }[] = [];
    places.forEach((place, n) => {
      if (!place) return;
      const now = found.at(-1);
      if (now && sameLine(now.at, place)) Object.assign(now, { left: Math.min(now.left, place.x), right: Math.max(now.right, place.x), to: of[n], last: place.x, step: Math.abs(place.x - now.last) });
      else if (n < of.length - 1 || !now) found.push({ at: place, left: place.x, right: place.x, from: of[n], to: of[n], last: place.x, step: place.h / 2 });
    });
    // The letter a line ends with is as wide as the one before it, near enough: the next one stands on the line after.
    return found.map(({ at, left, right, from, to, step }, n): WordLine => ({
      page: at.page, pageWidth: at.pageWidth, box: [left, at.y, right - left + (n < found.length - 1 ? step : 0), at.h], from, to: found[n + 1]?.from ?? to,
    }));
  });
  return lines.map((one) => one ?? parted.shift()!);
}

/** The links in a paragraph's words, from where to where. */
export function linksIn(paragraph: Paragraph | undefined, { path, story }: Pick<Spot, "path" | "story">): (Words & { address: string })[] {
  const found: (Words & { address: string })[] = [];
  let at = 0;
  for (const { len, props } of paragraph?.runs ?? []) {
    const last = found.at(-1);
    if (props?.link && last?.to === at && last.address === props.link) last.to += len;
    else if (props?.link) found.push({ path, story, from: at, to: at + len, text: paragraph?.text ?? "", address: props.link });
    at += len;
  }
  return found;
}
