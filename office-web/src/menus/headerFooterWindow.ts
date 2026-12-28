// The window of Format › Headers and footers of a Word file: how far the header
// stands from the page's top and the footer from its foot, in the unit the
// person's screen has (lengths.ts), and whether the first page and the even
// pages have their own. The engine says where the caret's section has them and
// whether its first page has its own; whether even pages have theirs is the
// document's setting, read from the file as the engine writes it now.
import { entriesOf, partOf } from "../zip";
import { lengthOf, ownLength, pointsIn } from "./lengths";
import type { Do, Doing } from "./types";

type Section = { header?: number; footer?: number; titlePage?: boolean };

/** Whether the document gives even pages headers and footers of their own: its settings' evenAndOddHeaders, on unless it says false. */
async function evenAndOdd(doing: Doing): Promise<boolean> {
  const bytes = await doing.made?.("leafen-settings.docx", "file.save", { copy: true });
  const entry = bytes && entriesOf(bytes)?.find((one) => one.name === "word/settings.xml");
  if (!bytes || !entry) return false;
  const tag = /<(?:\w+:)?evenAndOddHeaders\b[^>]*>/u.exec(new TextDecoder().decode(await partOf(bytes, entry)))?.[0];
  return Boolean(tag) && !/\bval="(?:false|0|off)"/u.test(tag!);
}

export const headersAndFooters: Do = async (doing) => {
  const [section, even] = await Promise.all([doing.run("layout.section", {}) as Promise<Section | undefined>, evenAndOdd(doing)]);
  const { header = 36, footer = 36, titlePage = false } = section ?? {};
  const unit = ownLength(), inches = unit === "in";
  // As far as 14 centimetres.
  const most = inches ? 5.5 : 14;
  doing.ask({
    title: "format.headersFooters",
    fields: [
      { name: "header", label: inches ? "hf.headerFromInches" : "hf.headerFrom", heading: "hf.margins", kind: "number", decimals: true, value: String(lengthOf(header, unit)), least: 0, most },
      { name: "footer", label: inches ? "hf.footerFromInches" : "hf.footerFrom", kind: "number", decimals: true, value: String(lengthOf(footer, unit)), least: 0, most },
      { name: "first", label: "hf.differentFirst", heading: "hf.layout", kind: "check", value: String(titlePage) },
      { name: "even", label: "hf.differentOddEven", kind: "check", value: String(even) },
    ],
    press: "ask.apply",
    then: async (chosen) => {
      const points = (written: string) => Math.round(Number(written.replace(",", ".")) * pointsIn[unit] * 100) / 100;
      await doing.run("hf.position", { header: points(chosen.header), footer: points(chosen.footer) });
      // The engine's two only turn their setting over: each run where the box says other than the file.
      if ((chosen.first === "true") !== titlePage) await doing.run("layout.differentFirstPage");
      if ((chosen.even === "true") !== even) await doing.run("layout.differentOddEven");
    },
  });
};
