// A text box that says nothing of fitting stays the size it was given, however much is written in it: so the format has
// it, and so other programs draw it. The presentations' engine takes one that says nothing for one that goes by its words,
// and with a letter typed in it, a box three times as tall as its words shrank to them, in the file too. So the engine is
// handed the file with it said of each such box. One that does go by its words says so itself, as those the engine makes
// do. A shape that isn't a text box it leaves the size it is, and a placeholder goes by its layout, as the engine has it.
import { bytesOf } from "./zip-parts.js";

/** The parts shapes are in that are written in. */
const holding = /^ppt\/(?:slides|slideLayouts|slideMasters)\/[^/]+\.xml$/u;
const shape = /<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/gu;
const textBox = /<p:cNvSpPr\b[^>]*\btxBox="(?:1|true)"/u;
/** What a shape says of its text as a whole: its attributes, what bends the letters, which comes before what says how they fit, and the rest. */
const body = /<a:bodyPr\b([^>]*?)(?:\/>|>(\s*<a:prstTxWarp\b(?:[^>]*\/>|[\s\S]*?<\/a:prstTxWarp>))?([\s\S]*?)<\/a:bodyPr>)/u;

/** A part with each of its text boxes that says nothing said to stay as it is; null where it has none. */
export function withBoxSizes(xml) {
  const made = xml.replace(shape, (one) => (!textBox.test(one) || one.includes("<p:ph") ? one
    : one.replace(body, (said, attributes, bent = "", rest = "") => (/<a:(?:no|norm|sp)Auto[Ff]it\b/u.test(rest) ? said : `<a:bodyPr${attributes}>${bent}<a:noAutofit/>${rest}</a:bodyPr>`))));
  return made === xml ? null : made;
}

/** The parts of a presentation (its ZIP, open) that its engine is to read otherwise: `made`, those that are already, with the boxes in them too. */
export async function boxSizes(zip, made) {
  const read = async (name) => made.get(name) ?? new TextDecoder().decode(await bytesOf(zip, name));
  const parts = await Promise.all(Object.keys(zip.files).filter((name) => holding.test(name)).map(async (name) => [name, withBoxSizes(await read(name))]));
  return new Map([...made, ...parts.filter(([, sized]) => sized)]);
}
