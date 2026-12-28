// Today as a person's language writes it, in each of the ways a date is put on a slide: what a list of them shows is
// what is written. The presentations' engine has a name for each ("datetime1") and in a browser no words for any: a
// date it puts in itself is an empty one.
import { sheetLocale } from "@leafen/shared-web/workbookLocale";
import { spokenBundle } from "../i18n";

const day = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
const ways: Intl.DateTimeFormatOptions[] = [
  day, { dateStyle: "long" }, { dateStyle: "full" }, { dateStyle: "medium" }, { ...day, year: "2-digit" }, { year: "numeric", month: "long" }, { month: "long", day: "numeric" },
  { ...day, hour: "numeric", minute: "2-digit" }, { dateStyle: "long", timeStyle: "short" }, { timeStyle: "short" },
];

export function dayForms(now = new Date()): string[] {
  const own = sheetLocale(spokenBundle() || "en").toString();
  // One the browser can't write would be written in the browser's own language.
  const locale = Intl.DateTimeFormat.supportedLocalesOf(own).length ? own : "en-US";
  const two = (figure: number) => String(figure).padStart(2, "0");
  const plain = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  // The narrow spaces some are written with are no letter of many a font.
  const [first, ...rest] = ways.map((way) => new Intl.DateTimeFormat(locale, way).format(now).replace(/[\u00a0\u202f]/gu, " "));
  return [...new Set([first, plain, ...rest])];
}
