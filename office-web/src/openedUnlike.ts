// What of the workbook open here its engine doesn't take as the file has it,
// as the package's opened-unlike.js names it — what a save leaves out, what
// doesn't work here and stays in the file —, said over the sheet in the
// person's language till they close it. The engine's own line of it, in
// English with the file's internal numbers, is closed as the file opens.
import { useSyncExternalStore } from "react";
import { joinSentences, listed } from "@leafen/shared-web/sentenceGap";
import { spokenBundle, t, type MessageKey } from "./i18n";

/** Named by the package; one of these screens' words doesn't have is said as `other`. A package before it says nothing. */
export type Unlike = { gone: string[]; kept: string[] };

const names: Record<string, MessageKey> = {
  slicers: "unlike.slicers", timelines: "unlike.timelines", model: "unlike.model", formatting: "unlike.formatting", pivots: "unlike.pivots", macros: "unlike.macros",
  controls: "unlike.controls", headerPictures: "unlike.headerPictures", links: "unlike.links", sheets: "unlike.sheets", charts: "unlike.charts", objects: "unlike.objects",
  formulas: "unlike.formulas", values: "unlike.values",
};

let here: Unlike | null = null;
const heard = new Set<() => void>();
const follow = (tell: () => void) => {
  heard.add(tell);
  return () => void heard.delete(tell);
};

/** Told by the engine as it opens a file, and with null as it starts on one or the person closes the line. */
export function tellUnlike(now: Unlike | null | void): void {
  here = now && now.gone.length + now.kept.length > 0 ? now : null;
  for (const tell of heard) tell();
}

const together = (things: string[]) => listed([...new Set(things.map((thing) => t(names[thing] ?? "unlike.other")))], spokenBundle() || "en");

/** The line, or "" where there is nothing to say. */
function said({ gone, kept }: Unlike): string {
  const named = gone.some((thing) => names[thing]);
  return joinSentences([
    gone.length > 0 && (named ? t("unlike.gone", { things: together(gone) }) : t("unlike.some")),
    kept.length > 0 && t("unlike.kept", { things: together(kept) }),
  ]);
}

export const useUnlike = (): string => {
  const now = useSyncExternalStore(follow, () => here);
  return now ? said(now) : "";
};
