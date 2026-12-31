// A rule for what cells take that tells no one who writes something else, as other programs' files have them. The engine
// keeps it so, and has no word for it: every rule its command makes is one that tells. So one that is to be silent comes
// as a copied cell's does. A small workbook that has it on the same cells is opened beside the person's, and the rule
// alone is pasted from it (carriedCells.ts): what its values say of cells stands where it did.
import type { Room } from "../engineRoom";
import { areaOf, pasteRules } from "./carriedCells";
import { operatorsInFile, type Told } from "./sheetValidation";
import { encoded, escaped, zipOf } from "./bookFiles";

type Engine = (command: string, params?: object) => Promise<unknown>;

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packed = "http://schemas.openxmlformats.org/package/2006", types = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const relationships = (type: string, target: string) => `<Relationships xmlns="${packed}/relationships"><Relationship Id="rId1" Type="${office}/${type}" Target="${target}"/></Relationships>`;
/** The most characters the browser takes as a call's own. */
const atOnce = 0x8000;

/** A workbook with one sheet, empty but for the rule on its cells. */
function bookWith(rule: string): string {
  const file = (xml: string) => encoded(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`);
  const bytes = zipOf([
    ["[Content_Types].xml", file(`<Types xmlns="${packed}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${types}.worksheet+xml"/></Types>`)],
    ["_rels/.rels", file(relationships("officeDocument", "xl/workbook.xml"))],
    ["xl/workbook.xml", file(`<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="1" sheetId="1" r:id="rId1"/></sheets></workbook>`)],
    ["xl/_rels/workbook.xml.rels", file(relationships("worksheet", "worksheets/sheet1.xml"))],
    ["xl/worksheets/sheet1.xml", file(`<worksheet xmlns="${main}"><sheetData/><dataValidations count="1">${rule}</dataValidations></worksheet>`)],
  ]);
  let letters = "";
  for (let at = 0; at < bytes.length; at += atOnce) letters += String.fromCharCode(...bytes.subarray(at, at + atOnce));
  return btoa(letters);
}

/** An attribute's words, a line's end in them kept. */
const said = (words: string) => escaped(words).replace(/\r?\n/gu, "&#10;");

/** The rule as a file has it, on `areas`, with nothing said of who writes something else. */
export function ruleWritten({ type, operator, formula1, formula2, ignoreBlank, dropdown, inputTitle, inputMessage, errorStyle, errorTitle, errorMessage }: Told, areas: string[]): string {
  const attributes = {
    type, errorStyle: errorStyle === "stop" ? "" : errorStyle, operator: operator && operator !== "between" ? operatorsInFile[operator] : "",
    allowBlank: ignoreBlank ? "1" : "", showDropDown: dropdown ? "" : "1", showInputMessage: inputTitle || inputMessage ? "1" : "",
    errorTitle, error: errorMessage, promptTitle: inputTitle, prompt: inputMessage, sqref: areas.join(" "),
  };
  // A list's own words stand in quotes, its commas between them.
  const value = (told: string) => escaped(told.startsWith("=") ? told.slice(1) : type === "list" ? `"${told.replaceAll('"', '""')}"` : told);
  const values = [formula1, formula2].map((told, at) => (told === undefined ? "" : `<formula${at + 1}>${value(told)}</formula${at + 1}>`)).join("");
  return `<dataValidation${Object.entries(attributes).map(([name, words]) => (words ? ` ${name}="${said(words)}"` : "")).join("")}>${values}</dataValidation>`;
}

/** The areas of a range as a file names them; null where one is none. */
function areasOf(range: string): string[] | null {
  const areas = range.replaceAll("$", "").toUpperCase().split(",").map((one) => {
    const area = areaOf(one.trim());
    return area && (area.whole ? `${area.from}:${area.to}` : one.trim());
  });
  return areas.every((one) => one !== null) ? (areas as string[]) : null;
}

/** Has the cells take what the rule says, and none told; what is chosen stays so. `under` is the one the workbook beside is opened in (pageEngine.ts), `engine` the one the rest is asked of. */
export async function setSilently(under: Room, engine: Engine, told: Told): Promise<void> {
  const areas = areasOf(told.range);
  // The engine says itself what is wrong with a range it can't read.
  if (!areas) return void (await engine("data.validation", told));
  const { selection, activeCell } = (await engine("document.inspect", {})) as { selection?: string; activeCell?: string };
  await pasteRules(under, bookWith(ruleWritten(told, areas)), areas, (at) => engine("edit.pasteSpecial", { what: "validation", at }));
  if (selection) await engine("selection.set", { range: selection, active: activeCell });
}
