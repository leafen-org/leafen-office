// The units a length is asked in, and the one a person's screen has: inches where it speaks the English of the United
// States, centimetres everywhere else. The engines hold them all in points.
import { sheetLocale } from "@leafen/shared-web/workbookLocale";
import { spokenBundle } from "../i18n";

export type Length = "in" | "cm" | "pt" | "px";

/** Points to one of each. */
export const pointsIn: Record<Length, number> = { in: 72, cm: 72 / 2.54, pt: 1, px: 0.75 };

export function ownLength(): Length {
  const { language, region } = sheetLocale(spokenBundle() || "en");
  return language === "en" && region === "US" ? "in" : "cm";
}

/** Points as a figure of a unit, with no more after its mark than a window shows. */
export const lengthOf = (points: number, unit: Length, figures = 2): number => Number((points / pointsIn[unit]).toFixed(figures));
