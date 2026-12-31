// The cards beside a document's pages, as they look and stand: those of one read (ReadingMargin.tsx) and of one edited
// (EditorMargin.tsx). Each stands at the line it is on, pushed down where the one above is still in the way, and the one
// chosen at its own line whatever is above it.
import { Fragment, type ReactNode } from "react";
import { PersonIcon } from "@leafen/shared-web/icons";
import { sentencePlaces } from "@leafen/shared-web/sentencePlaces";
import { t } from "./i18n";
import "./reading-margin.css";

/** From the page's edge to the cards, between two cards, and past a card at the window's edge. */
export const cardGap = 26;
export const cardsApart = 10;
export const cardEdge = 25;
/** A card's narrowest and widest, as wide as the room past the page leaves between them. */
export const narrowestCard = 282;
export const widestCard = 417;

/** When it was made, as a card says it: its time, and today, yesterday, a day before that, or its date. */
export function madeWhen(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
  const days = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  const said = days <= 0 && days >= -2 ? new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(days, "day") : "";
  const day = said && !/\d/u.test(said) ? said
    : date.toLocaleDateString(language, { month: "short", day: "numeric", ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
  return `${time} ${day}`;
}

const quoted = (words: string) => <i>{t("margin.quoted", { words })}</i>;
/**
 * What one side of a suggestion is of, put in or taken out: its words, and by its name each thing among them that is no word, a note with what is
 * written in it. `slight` one of no more than a space or where a line or a page ends.
 */
export type Side = { words: string; things: { name: string; words?: string }[]; slight?: boolean };
const sideSaid = ({ words, things }: Side): ReactNode => [
  ...(words.trim() || !things.length ? [quoted(words)] : []), ...things.map(({ name, words: within }) => <><i>{name}</i>{within && <> {quoted(within)}</>}</>),
].map((said, at) => <Fragment key={at}>{at > 0 && " "}{said}</Fragment>);

/** What a suggestion puts in, takes out, or replaces with what: whichever sides it has say which, whatever is on them. What is slight beside words of the other side is no more than how they were written over. */
export function suggestedWords(sides: { put?: Side; taken?: Side }): ReactNode {
  const beside = (one?: Side, other?: Side) => (one?.slight && other && !other.slight ? undefined : one);
  const [put, taken] = [beside(sides.put, sides.taken), beside(sides.taken, sides.put)];
  if (put && taken) {
    return <><b>{t("margin.replace")}</b> {sentencePlaces({ old: sideSaid(taken), new: sideSaid(put) }, (at) => t("margin.replaced", at))}</>;
  }
  const side = put ?? taken;
  return <><b>{t(put ? "margin.add" : "margin.delete")}</b> {side && sideSaid(side)}</>;
}

/** Who made what a card is of, and when; `children` what stands at its end. In no span: a document read sets how those look all through its page, the cards too. */
export const CardHead = ({ author, when, children }: { author: string; when: string; children?: ReactNode }) => (
  <div className="margin-card-head">
    <div className="margin-avatar" aria-hidden="true"><PersonIcon size={20} /></div>
    <div className="margin-card-who"><b>{author}</b><time>{when}</time></div>
    {children}
  </div>
);

/** Where each card's top is: at its line in `lines`, below the one before, `apart` between them; one with no height isn't shown and takes no room. `chosen` which is chosen, -1 for none. */
export function cardTops(lines: number[], heights: number[], chosen: number, apart: number): number[] {
  const past = (index: number) => (heights[index] ? heights[index] + apart : 0);
  const tops: number[] = [];
  lines.forEach((line, index) => tops.push(index ? Math.max(line, tops[index - 1] + past(index - 1)) : line));
  if (chosen >= 0 && tops[chosen] > lines[chosen]) {
    tops[chosen] = lines[chosen];
    for (let index = chosen - 1; index >= 0; index -= 1) tops[index] = Math.min(tops[index], tops[index + 1] - past(index));
    for (let index = chosen + 1; index < tops.length; index += 1) tops[index] = Math.max(lines[index], tops[index - 1] + past(index - 1));
  }
  return tops;
}
