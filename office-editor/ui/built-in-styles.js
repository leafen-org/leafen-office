// The word processor writes some of what a person puts in a document by the name of a style alone, as every program
// has that style built in: a link's words are a "Hyperlink", a new table a "TableGrid", a footnote's number a
// "FootnoteReference". It writes the name whether the file has the style or not, and a style the file hasn't is nothing:
// the link was plain words here, the table had no lines and the footnote's number was a digit after the word in any other
// program. Files written elsewhere have none until such a thing is in them, or have it under another id — a word
// processor in another language numbers its styles ("a3") and says only by the style's name which it is, and there a
// heading, put on by the built-in id, was refused. So the engine is handed the file with those styles in it, as they are
// where a file is first given one, or as the file's own of that name; and what is saved has those its text uses, and no
// other: a file without one stays without, and text that would point at the file's own by the built-in id points at it by
// the file's. A style the engine is found to write so is one more line of `builtIn`.
import { bytesOf } from "./zip-parts.js";

const lined = ["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join("");
/** How a paragraph stands: its lines single, with room before and after it in twentieths of a point. */
const single = (after = 0) => `<w:spacing w:after="${after}" w:line="240" w:lineRule="auto"/>`;
/** Listed among the styles once the document has one. */
const met = '<w:uiPriority w:val="99"/><w:unhideWhenUsed/>';
const raised = () => `${met}<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>`;
const note = () => `${met}<w:pPr>${single()}</w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>`;
const margin = () => `${met}<w:pPr><w:tabs><w:tab w:val="center" w:pos="4680"/><w:tab w:val="right" w:pos="9360"/></w:tabs>${single()}</w:pPr>`;
const heading = (level, before, after, letters) => ({ kind: "paragraph", name: `heading ${level}`, then: true, looks: () => `<w:uiPriority w:val="9"/><w:qFormat/>`
  + `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr>${letters}</w:rPr>` });
const sized = (size, colour) => `<w:color w:val="${colour}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`;
const leaning = "<w:i/><w:iCs/>", dark = "0F4761", grey = "595959";
/**
 * Each by the id the engine writes: its kind, its name in every language's files, whether the file's plain paragraph comes
 * after one (`then`), and how it looks, as the engine has it in a document of its own. One without looks the engine puts
 * in the file by itself, but where the file has it under another id. What one may be based on comes after it.
 */
const builtIn = {
  Hyperlink: { kind: "character", name: "Hyperlink", looks: ({ link }) => `${met}<w:rPr><w:color w:val="${link}" w:themeColor="hyperlink"/><w:u w:val="single"/></w:rPr>` },
  TableGrid: { kind: "table", name: "Table Grid", looks: () => `<w:uiPriority w:val="39"/><w:pPr>${single()}</w:pPr><w:tblPr><w:tblBorders>${lined}</w:tblBorders></w:tblPr>` },
  FootnoteReference: { kind: "character", name: "footnote reference", looks: raised },
  FootnoteText: { kind: "paragraph", name: "footnote text", looks: note },
  EndnoteReference: { kind: "character", name: "endnote reference", looks: raised },
  EndnoteText: { kind: "paragraph", name: "endnote text", looks: note },
  CommentReference: { kind: "character", name: "annotation reference", looks: () => `${met}<w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>` },
  Caption: { kind: "paragraph", name: "caption", then: true, looks: () =>
    `<w:uiPriority w:val="35"/><w:unhideWhenUsed/><w:qFormat/><w:pPr>${single(200)}</w:pPr><w:rPr>${leaning}${sized(18, "0E2841")}</w:rPr>` },
  Header: { kind: "paragraph", name: "header", looks: margin },
  Footer: { kind: "paragraph", name: "footer", looks: margin },
  PlaceholderText: { kind: "character", name: "Placeholder Text" },
  TOCHeading: { kind: "paragraph", name: "TOC Heading" },
  Title: { kind: "paragraph", name: "Title", then: true, looks: () =>
    `<w:uiPriority w:val="10"/><w:qFormat/><w:pPr>${single(80)}<w:contextualSpacing/></w:pPr><w:rPr><w:spacing w:val="-10"/><w:kern w:val="28"/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr>` },
  Subtitle: { kind: "paragraph", name: "Subtitle", then: true, looks: () =>
    `<w:uiPriority w:val="11"/><w:qFormat/><w:rPr><w:color w:val="${grey}"/><w:spacing w:val="15"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>` },
  Heading1: heading(1, 360, 80, sized(40, dark)),
  Heading2: heading(2, 160, 80, sized(32, dark)),
  Heading3: heading(3, 160, 80, sized(28, dark)),
  Heading4: heading(4, 80, 40, `${leaning}${sized(24, dark)}`),
  Heading5: heading(5, 80, 40, sized(24, dark)),
  Heading6: heading(6, 40, 0, `${leaning}${sized(24, grey)}`),
};
export const builtInStyleIds = new Set(Object.keys(builtIn));
/** A link's colour where the file has no theme to say it: a new document's, and that of the theme the engine then writes. */
const plainLink = "467886";

const stylesPart = "word/styles.xml";
/** The parts whose text points at styles, and whose lists do. */
const pointing = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments|numbering)\.xml$/u;
/** Where text points at a style, and where another style does. */
const fromText = /(<w:(?:pStyle|rStyle|tblStyle)\b[^>]*\bw:val=")([^"]*)(")/gu, fromStyles = /(<w:(?:basedOn|next|link)\b[^>]*\bw:val=")([^"]*)(")/gu;
const decoder = new TextDecoder();
const read = async (zip, name) => {
  const bytes = await bytesOf(zip, name);
  return bytes ? decoder.decode(bytes) : "";
};

/** A styles part's styles: each one's id, kind, name, whether it is its kind's first, and its words. */
const stylesOf = (xml) => [...xml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/gu)].map(([whole, said, within]) => ({
  whole, id: /\bw:styleId="([^"]*)"/u.exec(said)?.[1] ?? "", kind: /\bw:type="([^"]*)"/u.exec(said)?.[1] ?? "paragraph",
  first: /\bw:default="(?:1|true|on)"/u.test(said), name: /<w:name\b[^>]*\bw:val="([^"]*)"/u.exec(within)?.[1] ?? "",
  next: /<w:next\b[^>]*\bw:val="([^"]*)"/u.exec(within)?.[1] ?? "",
}));
/** The style a file has a built-in one as, where its id isn't the one the engine writes. */
const ownOf = (styles, id) => styles.find((style) => style.id !== id && style.kind === builtIn[id].kind && style.name.toLowerCase() === builtIn[id].name.toLowerCase());

/** The first of each kind, by its name: LibreOffice doesn't mark it. */
const firsts = { paragraph: "normal", character: "default paragraph font", table: "normal table" };
/** The style as the file is given it: based on the file's first of its kind. */
function made(id, styles, theme) {
  const { kind, name, then, looks } = builtIn[id];
  const ofKind = styles.filter((style) => style.kind === kind);
  const base = (ofKind.find((style) => style.first) ?? ofKind.find((style) => style.name.toLowerCase() === firsts[kind]))?.id;
  const link = /<a:hlink>\s*<a:(?:srgbClr\b[^>]*\bval|sysClr\b[^>]*\blastClr)="([0-9A-Fa-f]{6})"/u.exec(theme)?.[1] ?? plainLink;
  const from = base ? `<w:basedOn w:val="${base}"/>${then ? `<w:next w:val="${base}"/>` : ""}` : "";
  return `<w:style w:type="${kind}" w:styleId="${id}"><w:name w:val="${name}"/>${from}${looks({ link })}</w:style>`;
}
/**
 * What stands for the file's own while the engine has it: the same, by a name of its own, as no two styles have one, and
 * with the paragraph that comes after the file's own (`next`) after it.
 */
const standing = (id, { id: own, next }) => `<w:style w:type="${builtIn[id].kind}" w:customStyle="1" w:styleId="${id}"><w:name w:val="${builtIn[id].name} (${own})"/>`
  + `<w:basedOn w:val="${own}"/>${next ? `<w:next w:val="${next}"/>` : ""}<w:semiHidden/></w:style>`;
const within = (xml, added) => (added ? xml.replace(/<\/w:styles>(?![\s\S]*<\/w:styles>)/u, () => `${added}</w:styles>`) : xml);
/** Whether a part names Word's elements as every program does, by `w:`. */
const usual = (xml) => /<w:styles\b/u.test(xml) && xml.includes("</w:styles>");
const themeOf = async (zip) => {
  const name = Object.keys(zip.files).find((one) => /^word\/theme\/theme\d+\.xml$/u.test(one));
  return name ? read(zip, name) : "";
};

/** The styles part the engine is to read, with each built-in style the file hasn't; null where it has them all. */
export async function withBuiltInStyles(zip) {
  const xml = await read(zip, stylesPart);
  if (!usual(xml)) return null;
  const styles = stylesOf(xml), without = Object.keys(builtIn).filter((id) => !styles.some((style) => style.id === id));
  if (!without.length) return null;
  const theme = await themeOf(zip);
  return within(xml, without.map((id) => {
    const own = ownOf(styles, id);
    return own ? standing(id, own) : builtIn[id].looks ? made(id, styles, theme) : "";
  }).join(""));
}

/**
 * The parts of a save that change so that of the built-in styles the file hadn't (`original`) it has those its text
 * uses, and those the person has made look otherwise than the engine wrote them of the file `untouched`: `parts` are
 * those changed for it so far, by their names, each as it is to be written.
 */
export async function keptBuiltInStyles(original, untouched, now, parts) {
  const had = stylesOf(await read(original, stylesPart));
  const without = Object.keys(builtIn).filter((id) => !had.some((style) => style.id === id));
  const changed = new Map();
  if (!without.length) return changed;
  // Each read once and at once: beside a long document the page's turns, which a part is unpacked by, are far between.
  const names = [stylesPart, ...Object.keys(now.files).filter((name) => pointing.test(name))];
  const texts = new Map(await Promise.all(names.map(async (name) => {
    const kept = parts.get(name);
    return [name, kept === undefined ? await read(now, name) : typeof kept === "string" ? kept : decoder.decode(kept)];
  })));
  const was = texts.get(stylesPart);
  if (!usual(was)) return changed;
  const there = stylesOf(was), theme = await themeOf(now);
  const own = new Map(without.flatMap((id) => ownOf(there, id) ? [[id, ownOf(there, id).id]] : []));
  /** The words with each pointer at a built-in id at the file's own of it, and the ids it points at. */
  const pointed = (xml, pointers) => {
    const at = new Set();
    let moved = false;
    const words = xml.replace(pointers, (all, open, id, close) => {
      at.add(id);
      if (!own.has(id)) return all;
      moved = true;
      return `${open}${own.get(id)}${close}`;
    });
    return { at, words: moved ? words : xml };
  };
  // A long document's text is gone through once, whatever number of styles it is asked for.
  const used = new Set();
  for (const name of names.slice(1)) {
    const { at, words } = pointed(texts.get(name), fromText);
    for (const id of at) used.add(id);
    if (words !== texts.get(name)) changed.set(name, words);
  }
  const given = new Set(stylesOf(await read(untouched, stylesPart)).map(({ whole }) => whole));
  let styles = was;
  for (const id of without) {
    const its = there.find((style) => style.id === id), others = its ? styles.replace(its.whole, "") : styles;
    if (own.has(id)) styles = others;
    // One that only another is based on stays with it: a contents' heading, on the first heading.
    else if (given.has(its?.whole) && !used.has(id) && !pointed(others, fromStyles).at.has(id)) styles = others;
    else if (!its && used.has(id) && builtIn[id].looks) styles = within(styles, made(id, there, theme));
  }
  styles = pointed(styles, fromStyles).words;
  if (styles !== was) changed.set(stylesPart, styles);
  return changed;
}
