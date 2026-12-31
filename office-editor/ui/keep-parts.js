// What a file holds that the engines don't write back, kept. An engine's
// Save writes some of a file's parts afresh from what it read of them, and
// what it doesn't read goes: the word processor writes the theme and the
// styles anew — the theme's fonts for each script (Hangul's among them), its
// gradient and effect styles, and the styles' links to the theme's fonts and
// colours, which become fixed fonts and colours; the spreadsheet writes the
// theme's gradient and effect styles away, the file's category and the date it
// was made, and formatting on part of a cell's text it couldn't read. So the page has the
// engine save the file once as it opened it, untouched — what the engine
// writes of it — and on each save compares: a part the engine writes now as it
// wrote it then is one the person's changes didn't reach, and goes back as the
// file had it; a property the engine never writes is carried over; a cell
// formatted in part keeps its runs in the engine, with the cell, and one whose
// runs the engine couldn't read, whose text and look it writes as before —
// where it was, or where a row or column put in or a cut and paste took it —,
// gets its formatting back (cell-runs.js); and what a sheet's protection allows
// is as the file had it (sheet-protection.js), and its number formats named by
// their number alone named so again (numbered-formats.js); and a presentation's
// comments say when they were written as each program reads it (comment-times.js) and
// a document's, its and a workbook's by whose account (comment-writers.js), one whose times were universal keeps them (google-times.js),
// its tables that named no style name none (unstyled-tables.js) and new ones are
// made in the style they were (table-styles.js), and a document's where they end
// (comment-ends.js), with none that is on nothing (loose-comments.js), and a document has the styles its text names and the engine
// doesn't write (built-in-styles.js); and none has the engine's own name (own-names.js). What the
// person changed the engine's way stays as the engine wrote it, and what can't be kept is named (`lost`), for
// the page to ask before saving it (keep-original.js). Parts that point at one
// another — a document's paragraphs at the styles' names, the styles at the lists'
// numbers — go back only when what points still finds what it points at. Any
// failure leaves the engine's save as it was, but for the fonts a document's
// fields are only drawn in (field-fonts.js), which go into no file.

import { builtInStyleIds, keptBuiltInStyles } from "./built-in-styles.js";
import { withOwnLanguage } from "./latin-words.js";
import { keepCellRuns, openedRuns } from "./cell-runs.js";
import { commentEnds } from "./comment-ends.js";
import { commentTimes } from "./comment-times.js";
import { commentWriters, whoseAsKnown } from "./comment-writers.js";
import { googleTimes } from "./google-times.js";
import { keptNumberedFormats } from "./numbered-formats.js";
import { looseComments, looseGoneNow } from "./loose-comments.js";
import { inOwnFonts } from "./own-fonts.js";
import { ownNames } from "./own-names.js";
import { keepProtections, openedProtections } from "./sheet-protection.js";
import { keptFirstStyle } from "./table-styles.js";
import { keptUnstyled, openedUnstyled } from "./unstyled-tables.js";
import { bytesOf, written, zipped } from "./zip-parts.js";

export { whoseAsKnown };

const decoder = new TextDecoder();

const same = (a, b) => a !== null && b !== null && a.length === b.length && a.every((byte, at) => byte === b[at]);

/** A part's namespace prefixes by their URI, as its root element declares them. */
function prefixes(xml) {
  const root = /<[\w.-]+(?::[\w.-]+)?\s[^>]*>/u.exec(xml.replace(/^<\?xml[^>]*\?>\s*/u, ""))?.[0] ?? "";
  const found = new Map();
  for (const [, prefix, uri] of root.matchAll(/xmlns:([\w.-]+)="([^"]*)"/gu)) found.set(uri, prefix);
  return found;
}

// --- The theme: a part of its own, written back whole as the file had it.

const themePart = /^(?:word|xl|ppt)\/theme\/theme\d+\.xml$/u;

/**
 * What says a theme is the same one: its name, its twelve colours and its
 * heading and body fonts — the engines write its schemes' own names afresh.
 */
function themeFacts(xml) {
  const name = /<a:theme\b[^>]*\bname="([^"]*)"/u.exec(xml)?.[1] ?? "";
  const scheme = /<a:clrScheme\b[^>]*>([\s\S]*?)<\/a:clrScheme>/u.exec(xml)?.[1] ?? "";
  const colours = [...scheme.matchAll(/<a:(\w+)>\s*<a:(?:srgbClr\b[^>]*\bval|sysClr\b[^>]*\blastClr)="([0-9A-Fa-f]{6})"/gu)]
    .map((match) => `${match[1]}=${match[2].toUpperCase()}`);
  const fonts = ["majorFont", "minorFont"].map((which) => {
    const font = new RegExp(`<a:${which}>([\\s\\S]*?)</a:${which}>`, "u").exec(xml)?.[1] ?? "";
    return ["latin", "ea", "cs"].map((kind) => new RegExp(`<a:${kind}\\b[^>]*\\btypeface="([^"]*)"`, "u").exec(font)?.[1] ?? "").join("|");
  });
  return [name, ...colours, ...fonts].join("\n");
}

const relsOf = (name) => name.replace(/([^/]+)$/u, "_rels/$1.rels");

// --- The word processor's styles: back whole while what points at them finds it.

const styleIds = (xml) => new Set([...xml.matchAll(/<w:style\b[^>]*\bw:styleId="([^"]*)"/gu)].map((match) => match[1]));
const numberIds = (xml) => new Set([...xml.matchAll(/<w:num\b[^>]*\bw:numId="(\d+)"/gu)].map((match) => match[1]));
const numberRefs = (xml) => new Set([...xml.matchAll(/<w:numId\b[^>]*\bw:val="(\d+)"/gu)].map((match) => match[1]).filter((id) => id !== "0"));

// --- The file's properties: what the engine never writes is carried over.

const corePart = "docProps/core.xml";

/** A properties part's elements, each by its namespace and name. */
function properties(xml) {
  const names = new Map([...prefixes(xml)].map(([uri, prefix]) => [prefix, uri]));
  const body = /<(?:[\w.-]+:)?coreProperties\b[^>]*>([\s\S]*)<\/(?:[\w.-]+:)?coreProperties>/u.exec(xml)?.[1] ?? "";
  const found = [];
  for (const match of body.matchAll(/<([\w.-]+):([\w.-]+)\b([^>]*?)(?:\/>|>[\s\S]*?<\/\1:\2>)/gu)) {
    // An element may declare its own namespaces, as one program writes each property.
    const own = new Map([...match[3].matchAll(/xmlns:([\w.-]+)="([^"]*)"/gu)].map((declared) => [declared[1], declared[2]]));
    const uri = own.get(match[1]) ?? names.get(match[1]);
    found.push({ key: `{${uri ?? match[1]}}${match[2]}`, uri, own, xml: match[0] });
  }
  return found;
}

function keepProperties(original, before, now) {
  const written = new Set([...properties(before), ...properties(now)].map((element) => element.key));
  const carried = properties(original).filter((element) => !written.has(element.key) && element.uri);
  if (!carried.length) return null;
  let xml = now;
  const uris = new Map([...prefixes(original)].map(([uri, prefix]) => [prefix, uri]));
  const known = prefixes(now);
  const declared = [];
  // A prefix the original's element uses — its own, or an attribute's such
  // as xsi:type — as the saved part names its namespace, declared there
  // where it isn't; one the element declares itself goes with it as it is.
  let own = new Map();
  const as = (prefix) => {
    const uri = own.has(prefix) ? null : uris.get(prefix);
    if (!uri) return prefix;
    if (!known.has(uri)) {
      known.set(uri, prefix);
      declared.push(` xmlns:${prefix}="${uri}"`);
    }
    return known.get(uri);
  };
  const lines = carried.map((element) => {
    own = element.own;
    // The time the file was last changed is now's, never the original's.
    const xml = element.key === "{http://purl.org/dc/terms/}modified"
      ? element.xml.replace(/>[^<]*</u, `>${new Date().toISOString().replace(/\.\d+Z$/u, "Z")}<`) : element.xml;
    return xml
      .replace(/(<\/?)([\w.-]+):/gu, (whole, open, prefix) => `${open}${as(prefix)}:`)
      .replace(/(\s)([\w.-]+):([\w.-]+=)/gu, (whole, space, prefix, rest) => prefix === "xmlns" ? whole : `${space}${as(prefix)}:${rest}`);
  });
  if (declared.length) xml = xml.replace(/<((?:[\w.-]+:)?coreProperties)\b/u, (open) => `${open}${declared.join("")}`);
  return xml.replace(/<\/((?:[\w.-]+:)?coreProperties)>/u, (close) => `${lines.join("")}${close}`);
}

/**
 * The keeper for one opened file: `seen` takes the engine's save of the file
 * untouched; `keep` takes each save after and answers the bytes to save — the
 * engine's own where nothing was kept —, what can't be kept (`lost`: the
 * spreadsheet's cells formatted in part whose text or look the person
 * changed, each where it is now and where it was in the file opened, `was`),
 * the parts kept, and whether it could judge at all (`judged`: not
 * without the untouched save, nor where it failed). `writers` promises whose
 * account each comment of the file is of, and `now` has a save say so with
 * nothing waited for, and have none that is on nothing; `person` is who writes in it, by name and account.
 */
export function keepParts({ ext, original, person }) {
  // `original` is the file's bytes as opened, or the promise of them.
  let had = null, before = null, runs = null, protections = null, unstyled = null;
  const opened = (bytes) => zipped(bytes).catch(() => null);
  const spoken = opened(original);
  const writers = commentWriters({ ext, original: spoken, person }), times = googleTimes(ext === "docx" ? spoken : null);
  return {
    writers: writers.of,
    unsigned: writers.unsigned,
    now: (bytes) => writers.markedNow(ext === "docx" ? times.keptNow(looseGoneNow(bytes)) : bytes),
    seen(bytes) {
      if (before) return;
      had = spoken;
      before = opened(bytes);
    },
    async keep(handed) {
      const lost = [];
      const bytes = ext === "docx" ? await inOwnFonts(handed) : handed;
      try {
        const [original, untouched] = [await had, await before];
        if (!original || !untouched) {
          const now = await zipped(bytes), parts = await writers.marked(now);
          if (ext === "docx") for (const put of [looseComments, times.kept]) for (const [name, xml] of await put(now, parts)) parts.set(name, xml);
          return { bytes: parts.size ? await written(now, parts) : bytes, lost, kept: [...parts.keys()], judged: false };
        }
        const now = await zipped(bytes);
        const parts = await writers.marked(now);
        for (const name of Object.keys(now.files)) {
          if (!themePart.test(name)) continue;
          const [was, then, is] = await Promise.all([bytesOf(original, name), bytesOf(untouched, name), bytesOf(now, name)]);
          if (!was || !same(then, is) || same(was, is)) continue;
          if (themeFacts(decoder.decode(was)) !== themeFacts(decoder.decode(is))) continue;
          const rels = relsOf(name);
          const [wasRels, isRels] = await Promise.all([bytesOf(original, rels), bytesOf(now, rels)]);
          if (wasRels && !same(wasRels, isRels)) continue;
          parts.set(name, was);
        }
        if (ext === "docx") {
          const name = "word/styles.xml";
          const [was, then, is] = await Promise.all([bytesOf(original, name), bytesOf(untouched, name), bytesOf(now, name)]);
          if (was && same(then, is) && !same(was, is)) {
            const wasXml = decoder.decode(was);
            const hadIds = styleIds(wasXml);
            const numbering = decoder.decode(await bytesOf(now, "word/numbering.xml") ?? new Uint8Array());
            const lists = numberIds(numbering);
            // Those the engine was handed beside the file's own are for keptBuiltInStyles to say.
            if ([...styleIds(decoder.decode(is))].every((id) => hadIds.has(id) || builtInStyleIds.has(id)) && [...numberRefs(wasXml)].every((id) => lists.has(id))) {
              parts.set(name, was);
            }
          }
        }
        {
          const [was, then, is] = await Promise.all([bytesOf(original, corePart), bytesOf(untouched, corePart), bytesOf(now, corePart)]);
          const xml = was && then && is ? keepProperties(decoder.decode(was), decoder.decode(then), decoder.decode(is)) : null;
          if (xml) parts.set(corePart, xml);
        }
        if (ext === "xlsx") {
          runs ??= openedRuns(original, untouched);
          protections ??= openedProtections(original, untouched);
          for (const [name, xml] of await keepCellRuns(await runs, now, lost)) parts.set(name, xml);
          for (const [name, xml] of await keepProtections(await protections, now, parts)) parts.set(name, xml);
          for (const [name, xml] of await keptNumberedFormats(original, now, parts)) parts.set(name, xml);
        }
        if (ext === "docx") {
          for (const [name, xml] of await commentEnds(now)) parts.set(name, xml);
          for (const [name, xml] of await looseComments(now, parts)) parts.set(name, xml);
          for (const [name, xml] of await times.kept(now, parts)) parts.set(name, xml);
          for (const [name, xml] of await keptBuiltInStyles(original, untouched, now, parts)) parts.set(name, xml);
          // The language its Latin letters are said to be in, which the engine was handed another of.
          const name = "word/styles.xml", [was, is] = await Promise.all([bytesOf(original, name), parts.get(name) ?? bytesOf(now, name)]);
          const xml = was && is ? withOwnLanguage(decoder.decode(was), typeof is === "string" ? is : decoder.decode(is)) : null;
          if (xml) parts.set(name, xml);
        }
        if (ext === "pptx") {
          unstyled ??= openedUnstyled(original);
          for (const [name, xml] of [...await commentTimes(now), ...await keptUnstyled(await unstyled, now), ...await keptFirstStyle(original, now)]) parts.set(name, xml);
        }
        for (const [name, xml] of await ownNames(now, parts)) parts.set(name, xml);
        if (!parts.size) return { bytes, lost, kept: [], judged: true };
        return { bytes: await written(now, parts), lost, kept: [...parts.keys()], judged: true };
      } catch {
        return { bytes, lost: [], kept: [], judged: false };
      }
    },
  };
}
