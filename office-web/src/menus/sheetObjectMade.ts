// What makes another of a picture or a shape on a sheet: the engine's own command that puts one in, with what the file
// says of the one there is — the picture's bytes, its size, the shape's kind, its colours and its words. What that
// command can't say — a picture cropped or turned, a shape of another kind, words written in several ways — makes
// nothing: a copy that lost some of it without a word would be worse than none.
import { partOf, entriesOf } from "../zip";
import type { Control } from "../engineCalls";
import type { Listed, SheetObject } from "./sheetObjects";

export type Made = { command: string; parameters: Record<string, unknown>; anchorMode?: string };

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
const base64Of = (bytes: Uint8Array) => {
  let said = "";
  for (let at = 0; at < bytes.length; at += 0x8000) said += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(said);
};
/** The file's own measure in a point of the screen, 96 to the inch. */
const perPoint = 9525;
const kindsOf: Record<string, string> = { rect: "rectangle", roundRect: "roundedRectangle", ellipse: "ellipse", triangle: "triangle", line: "line" };
const mimes: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" };

const inside = (one: Element | null | undefined, name: string) => (one ? [...one.children].filter(({ localName }) => localName === name) : []);
const first = (one: Element | null | undefined, ...names: string[]) => names.reduce<Element | undefined>((at, name) => inside(at, name)[0], one ?? undefined);
/** Whether an element has nothing but the children and the attributes named. */
const only = (one: Element, children: string[], attributes: Record<string, string[]>) =>
  [...one.children].every(({ localName }) => children.includes(localName)) && [...one.attributes].every(({ name, value }) => name.startsWith("xmlns") || attributes[name]?.includes(value));

/** The width and height, in points; null for one turned or mirrored. */
function sizeOf(look: Element | undefined): { width: number; height: number } | null {
  const frame = first(look, "xfrm");
  const size = first(frame, "ext");
  if (!frame || !size || frame.attributes.length) return null;
  return { width: Number(size.getAttribute("cx")) / perPoint, height: Number(size.getAttribute("cy")) / perPoint };
}
/** A plain colour, as the engine takes it; null for any other fill. */
function plain(fill: Element | undefined): string | null {
  const colour = first(fill, "solidFill", "srgbClr");
  return colour && !colour.children.length ? `#${colour.getAttribute("val")}` : null;
}

function shapeOf(shape: Element): Made | null {
  const look = first(shape, "spPr");
  const form = first(look, "prstGeom");
  const line = first(look, "ln");
  const size = sizeOf(look);
  const box = first(shape, "nvSpPr", "cNvSpPr")?.getAttribute("txBox") === "1";
  const kind = kindsOf[form?.getAttribute("prst") ?? ""];
  const [fill, drawn] = [plain(look), plain(line)];
  if (!look || !form || !line || !size || !kind || !fill || !drawn || first(form, "avLst")?.children.length || inside(shape, "style").length) return null;
  if (!only(look, ["xfrm", "prstGeom", "solidFill", "ln"], {}) || !only(line, ["solidFill", "tailEnd"], { w: ["9525"] })) return null;
  const end = first(line, "tailEnd");
  if (end && (kind !== "line" || !only(end, [], { type: ["triangle"] }))) return null;
  const words = first(shape, "txBody");
  const paragraphs = inside(words, "p");
  const body = first(words, "bodyPr");
  if (body && !only(body, [], { wrap: ["square"], rtlCol: ["0"], anchor: box ? ["t"] : [] })) return null;
  const written = paragraphs.map((paragraph) => {
    const runs = inside(paragraph, "r");
    const simple = only(paragraph, ["r"], {}) && runs.every((run) => inside(run, "rPr").every((how) => only(how, [], { lang: [how.getAttribute("lang") ?? ""], sz: ["1100"] })));
    return simple ? runs.map((run) => first(run, "t")?.textContent ?? "").join("") : null;
  });
  if (written.includes(null)) return null;
  const text = written.join("\n");
  return { command: "insert.shape", parameters: { kind: box && kind === "rectangle" ? "textBox" : end ? "arrow" : kind, ...size, ...(text ? { text } : {}), fill, line: drawn } };
}

/** What makes another of an object on the sheet numbered `sheet`; null where nothing does. */
export async function madeOf(control: Control, { kind, id }: SheetObject, sheet: number): Promise<Made | null> {
  if (kind !== "image" && kind !== "shape") return null;
  const [saved, all] = (await Promise.all([control.execute("file.saveBytes", { format: "xlsx" }), control.execute("arrange.selectionPane")])) as [{ base64: string }, Listed[]];
  const anchorMode = all.find((one) => one.id === id && one.kind === kind)?.anchorMode;
  const bytes = bytesOf(saved.base64);
  const entries = entriesOf(bytes) ?? [];
  const read = async (name: string) => {
    const entry = entries.find((one) => one.name === name);
    return entry ? partOf(bytes, entry) : null;
  };
  const xml = async (name: string) => {
    const part = await read(name);
    return part ? new DOMParser().parseFromString(new TextDecoder().decode(part), "application/xml") : null;
  };
  /** Where a part's relation of a kind, or by its name, leads. */
  const leads = async (part: string, wanted: (relation: Element) => boolean) => {
    const [folder, name] = [part.slice(0, part.lastIndexOf("/") + 1), part.slice(part.lastIndexOf("/") + 1)];
    const relation = [...((await xml(`${folder}_rels/${name}.rels`))?.documentElement.children ?? [])].find(wanted);
    const target = relation?.getAttribute("Target");
    return target ? decodeURI(new URL(target, `http://file/${folder}`).pathname.slice(1)) : null;
  };
  const book = await xml("xl/workbook.xml");
  const relation = book?.getElementsByTagNameNS("*", "sheet")[sheet]?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const part = await leads("xl/workbook.xml", (one) => one.getAttribute("Id") === relation);
  const drawing = part && (await leads(part, (one) => /\/drawing$/u.test(one.getAttribute("Type") ?? "")));
  const drawn = drawing ? await xml(drawing) : null;
  // The engine writes an object by its own number and one.
  const one = [...(drawn?.getElementsByTagNameNS("*", kind === "image" ? "pic" : "sp") ?? [])]
    .find((each) => first(each, kind === "image" ? "nvPicPr" : "nvSpPr", "cNvPr")?.getAttribute("id") === String(id + 1));
  if (!drawing || !one) return null;
  if (kind === "shape") {
    const made = shapeOf(one);
    return made && { ...made, ...(anchorMode && anchorMode !== "moveAndSize" ? { anchorMode } : {}) };
  }
  const look = first(one, "spPr");
  const size = sizeOf(look);
  const filled = first(one, "blipFill");
  const picture = first(filled, "blip");
  if (!look || !size || !filled || !picture || picture.children.length || first(filled, "srcRect")?.attributes.length || !only(look, ["xfrm", "prstGeom"], {})) return null;
  const held = picture.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
  const media = await leads(drawing, (each) => each.getAttribute("Id") === held);
  const data = media && (await read(media));
  const mime = mimes[media?.split(".").pop()?.toLowerCase() ?? ""];
  if (!data || !mime) return null;
  const alt = first(one, "nvPicPr", "cNvPr")?.getAttribute("descr");
  return { command: "insert.picture", parameters: { base64: base64Of(data), mime, ...size, ...(alt ? { alt } : {}), ...(anchorMode ? { mode: anchorMode } : {}) } };
}
