// What of a workbook the spreadsheet engine doesn't take as the file has it.
// The engine says it as the file opens in English lines of its own, with its
// own name and the file's internal numbers in them, the first few of them in
// a message (opening-message.js). Here each line becomes what it is of, by a
// name the page says in the person's language: what a save leaves out of the
// file (`gone`), and what doesn't work here and stays in the file (`kept`).
// A line about nothing the person would miss — another program's own
// calculation setting, the finer look of a data bar — says nothing. One this
// doesn't know is still said, as `other`: the engine's words never are.

/** What an extension the engine leaves out holds, by the number its file has for it; null where nothing of it is missed. */
const extensions = {
  // Slicers, of PivotTables and of tables, and their caches.
  "{A8765BA9-456A-4DAB-B4F3-ACF838C121DE}": "slicers",
  "{3A4CF648-6AED-40F4-86FF-DC5316D8AED3}": "slicers",
  "{BBE1A952-AA13-448E-AADC-164F8A28A991}": "slicers",
  "{46BE6895-7355-4A93-B00E-2C351335B9C9}": "slicers",
  // Timelines, and their caches.
  "{7E03D99C-DC04-49D9-9315-930204A7B6E9}": "timelines",
  "{D0CA8CA8-9F24-4464-BF8E-62219DCF47F9}": "timelines",
  "{FCE2AD5D-F65C-4FA6-A056-5C36A1767C68}": "model",
  "{78C0D931-6437-407D-A8EE-F0AAD7539E65}": "formatting",
  // How LibreOffice reads an address written as text, and which cells' green corners Excel doesn't show.
  "{7626C862-2A13-11E5-B345-FEFF819CDC9F}": null,
  "{01252117-D84E-4E92-8308-4BE1C098FCBB}": null,
};

/** What a line is of, by its words: the first that fits. */
const lines = [
  [/^Imported from|unmodelled content/u, { gone: "other" }],
  [/data ?bar/iu, {}],
  [/conditional format/iu, { gone: "formatting" }],
  [/phonetic runs|printer settings/u, {}],
  [/PivotTable|pivot cache/u, { gone: "pivots" }],
  [/Data Model is kept/u, { kept: "model" }],
  [/Data Model|data connection/u, { gone: "model" }],
  [/macros.*(?:were|are) kept/u, { kept: "macros" }],
  [/macros/u, { gone: "macros" }],
  [/form controls.*are kept/u, { kept: "controls" }],
  [/controls and embedded objects/u, { gone: "controls" }],
  [/header and footer.*are kept/u, { kept: "headerPictures" }],
  [/header and footer/u, { gone: "headerPictures" }],
  [/links to external workbooks were kept/u, { kept: "links" }],
  [/links to external workbooks/u, { gone: "links" }],
  [/^chart sheet|has no part; skipped|^sheet ".*" is an? .* was skipped/u, { gone: "sheets" }],
  [/\bchart\b/u, { gone: "charts" }],
  [/embedded object|grouped shapes|drawing/u, { gone: "objects" }],
  [/formulas?\b|defined names|Python/u, { gone: "formulas" }],
  [/cells|\brows\b|shared strings|hyperlink|is damaged/u, { gone: "values" }],
];

/** The things of an extension line, by the numbers it names. */
const inExtensions = (numbers) => numbers.split(/,\s*/u).flatMap((number) => {
  if (/^GoogleSheetsCustomData/u.test(number)) return [];
  const thing = extensions[number.toUpperCase()];
  return thing === null ? [] : [{ gone: thing ?? "other" }];
});

function inLine(line) {
  const dropped = /Excel extensions? .* dropped \((.*)\)$/u.exec(line);
  if (dropped) return inExtensions(dropped[1]);
  // A sheet's own name may have any of the words in it.
  const said = line.replace(/^((?:chart )?sheet) ".*?"(?=: | )/u, '$1 ""');
  return [lines.find(([words]) => words.test(said))?.[1] ?? { gone: "other" }];
}

/**
 * What the engine's message of a workbook it opened says, each thing once in
 * the order it is said: `gone` and `kept`, both empty where there is nothing
 * to say. The message ends in how many more lines there are past its first
 * few, which say nothing of what they are.
 */
export function openedUnlike(message) {
  const found = { gone: new Set(), kept: new Set() };
  for (const line of String(message ?? "").split("\n").map((one) => one.trim()).filter(Boolean)) {
    for (const { gone, kept } of inLine(line)) {
      if (gone) found.gone.add(gone);
      if (kept) found.kept.add(kept);
    }
  }
  // What can't be named comes after what can.
  if (found.gone.delete("other")) found.gone.add("other");
  return { gone: [...found.gone], kept: [...found.kept] };
}

/** What is said where Leafen's catalogs don't have the words yet (a Leafen older than them): that some of the file may go, and nothing of what. */
export const unlikeWords = {
  en: { some: "This file uses features this editor doesn’t support, so saving may leave some of it out." },
  ko: { some: "이 파일에는 이 편집기가 지원하지 않는 기능이 있어, 저장하면 일부가 빠질 수 있습니다." },
};

/** The most a notice of Leafen's holds; past it the end is cut. */
const noticeMost = 200;

/** What Leafen's notice says of it, in the catalogs' words, or "" for nothing: what a save leaves out first. */
export function unlikeNotice({ gone, kept }, words, locale) {
  const named = (things) => new Intl.ListFormat(locale || "en", { type: "unit", style: "short" })
    .format([...new Set(things.map((thing) => words.things?.[thing] ?? words.things?.other ?? ""))].filter(Boolean));
  const out = !gone.length ? "" : words.gone && gone.some((thing) => thing !== "other") ? words.gone(named(gone)) : words.some;
  const stays = kept.length && words.kept ? words.kept(named(kept)) : "";
  const both = [out, stays].filter(Boolean).join(/[。！？]$/u.test(out) ? "" : " ");
  return both.length > noticeMost && out ? out : both;
}
