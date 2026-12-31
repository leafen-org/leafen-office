// A presentation's table that names no style has no lines and no fills but its cells' own, in every program. The
// presentations' engine takes such a table for one of the style "No Style, Table Grid": it drew a black line round each
// cell — in the editor, the slideshow and a PDF — and wrote that style in the file with the next save, whatever was
// changed, so that the lines were there in other programs too. So the engine is handed the file with those tables naming
// the style that has nothing, "No Style, No Grid", and a save has them name none again, as the file had them. Reports
// made by programs are full of them.
import { bytesOf } from "./zip-parts.js";

const nothing = "{2D5ABB26-0587-4C30-8999-92F81FD0307C}";
const namesNothing = /<((?:[\w.-]+:)?)tableStyleId>\s*\{2D5ABB26-0587-4C30-8999-92F81FD0307C\}\s*<\/\1tableStyleId>/iu;
const empty = /(<((?:[\w.-]+:)?)tblPr\b[^>]*)><\/\2tblPr>/u;
/** The parts a table may be on: a slide, and the layout and the master under it. */
const holding = /^ppt\/(?:slides|slideLayouts|slideMasters)\/[^/]+\.xml$/u;
const table = /<([\w.-]+:)?tbl>(?:\s*<\1tblPr\b[^>]*?(?:\/>|>[\s\S]*?<\/\1tblPr>))?/gu;
/** A table's beginning, with its properties, that names a style, or has one of its own written there. */
const named = /<(?:[\w.-]+:)?tableStyle(?:Id)?\b/u;

/** A part with its tables that name no style naming the one that has nothing, or null where there is none. */
export function withNoStyle(xml) {
  const made = xml.replace(table, (whole, prefix = "") => {
    if (named.test(whole)) return whole;
    const style = `<${prefix}tableStyleId>${nothing}</${prefix}tableStyleId>`, close = `</${prefix}tblPr>`;
    if (!whole.includes("tblPr")) return `${whole}<${prefix}tblPr>${style}${close}`;
    if (whole.endsWith("/>")) return `${whole.slice(0, -2)}>${style}${close}`;
    // Only what a later program adds comes after it.
    const at = whole.search(new RegExp(`<${prefix}extLst\\b|</${prefix}tblPr>$`, "u"));
    return whole.slice(0, at) + style + whole.slice(at);
  });
  return made === xml ? null : made;
}

const frame = /<([\w.-]+:)?graphicFrame\b[\s\S]*?<\/\1graphicFrame>/gu;
/** Which table of the presentation it is: its number and its name, which it keeps. */
const which = (whole) => {
  const [, about = ""] = /<(?:[\w.-]+:)?cNvPr\b([^>]*)/u.exec(whole) ?? [];
  return ["id", "name"].map((of) => new RegExp(`\\b${of}="([^"]*)"`, "u").exec(about)?.[1] ?? "").join(" ");
};
/** Those of a part that name no style. */
export const unstyled = (xml) => [...xml.matchAll(frame)]
  .filter(([whole]) => [...whole.matchAll(table)].some(([one]) => !named.test(one))).map(([whole]) => which(whole));

/** A saved part with those of its tables that named no style in the file opened (`had`) naming none, or null where there is none. */
export function withoutStyle(xml, had) {
  const made = xml.replace(frame, (whole) => (had.has(which(whole)) ? whole.replace(namesNothing, "").replace(empty, "$1/>") : whole));
  return made === xml ? null : made;
}

const partsWithTables = async (zip) => {
  const found = await Promise.all(Object.keys(zip.files).filter((name) => holding.test(name)).map(async (name) => [name, new TextDecoder().decode(await bytesOf(zip, name))]));
  return found.filter(([, xml]) => /<(?:[\w.-]+:)?tbl>/u.test(xml));
};
/** The parts of a presentation the engine is to read otherwise, as they are to be. */
export async function withUnstyledTables(zip) {
  return (await partsWithTables(zip)).map(([name, xml]) => [name, withNoStyle(xml)]).filter(([, made]) => made);
}
/** The tables of the file opened that name no style, wherever they are. */
export async function openedUnstyled(original) {
  return new Set((await partsWithTables(original)).flatMap(([, xml]) => unstyled(xml)));
}
/** The parts of a save whose tables name none again, as they are to be. */
export async function keptUnstyled(had, now) {
  if (!had.size) return [];
  return (await partsWithTables(now)).map(([name, xml]) => [name, withoutStyle(xml, had)]).filter(([, made]) => made);
}
