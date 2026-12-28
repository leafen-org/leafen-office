// The engines write their own names into a file: as the program that made it, in its properties, and as the name of a
// theme nobody has named, with its colours, its fonts and its effects, and of the master it is on. A person who looks
// at the file in another program would read a name they have never met there. So as the file is saved each of them
// gives way to Leafen's, the name the files made new and from the templates have (templates/blank.pptx). Every other
// name — a theme's own, a layout's, a program's where the engine left it — stays as it is.
import { bytesOf } from "./zip-parts.js";

const theirs = "(?:Word|Grid|Deck)?Craft";
/** Where each part has one, by its name: the text before it, and after it. */
const places = [
  [/^docProps\/app\.xml$/u, new RegExp(`(<Application>)${theirs}(</Application>)`, "gu")],
  [/^(?:word|xl|ppt)\/theme\/theme\d+\.xml$/u, new RegExp(`(<a:(?:theme|clrScheme|fontScheme|fmtScheme)\\b[^>]*\\bname=")${theirs}(")`, "gu")],
  [/^ppt\/slideMasters\/slideMaster\d+\.xml$/u, new RegExp(`(<p:cSld\\b[^>]*\\bname=")${theirs}(")`, "gu")],
];

/** The parts of a save that have an engine's name, as they are to be; those already changed (`parts`) as they are there. */
export async function ownNames(now, parts) {
  const changed = [];
  for (const name of Object.keys(now.files)) {
    const [, place] = places.find(([part]) => part.test(name)) ?? [];
    if (!place) continue;
    const had = parts.get(name) ?? await bytesOf(now, name);
    const xml = typeof had === "string" ? had : new TextDecoder().decode(had);
    const named = xml.replace(place, "$1Leafen$2");
    if (named !== xml) changed.push([name, named]);
  }
  return changed;
}
