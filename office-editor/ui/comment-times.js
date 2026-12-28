// A presentation's comments are in its file twice: as PowerPoint has them now, with their times in Greenwich's, and as
// it had them before, which other programs read yet, with the time the clock showed where they were written and no word
// of where that is. The engine writes one and the same in both, Greenwich's, and a comment just written was read hours
// away from when it was. So as the file is saved the older ones get the time this device's clock shows. One whose time
// says no zone was so in the file opened, and stays.
import { bytesOf } from "./zip-parts.js";

const older = /^ppt\/comments\/comment\d+\.xml$/u;
const two = (number) => String(number).padStart(2, "0");

/** A time of Greenwich's as this device's clock shows it, as the older comments have theirs. */
function here(time) {
  const at = new Date(time);
  if (Number.isNaN(at.getTime())) return time;
  const day = [String(at.getFullYear()).padStart(4, "0"), two(at.getMonth() + 1), two(at.getDate())].join("-");
  return `${day}T${[at.getHours(), at.getMinutes(), at.getSeconds()].map(two).join(":")}.${String(at.getMilliseconds()).padStart(3, "0")}`;
}

/** The older comments' parts of a save, each whose times change, as they are to be. */
export async function commentTimes(now) {
  const changed = [];
  for (const name of Object.keys(now.files).filter((name) => older.test(name))) {
    const xml = new TextDecoder().decode(await bytesOf(now, name));
    const timed = xml.replace(/(<p:cm\b[^>]*\bdt=")([^"]*Z)(")/gu, (_, open, time, close) => `${open}${here(time)}${close}`);
    if (timed !== xml) changed.push([name, timed]);
  }
  return changed;
}
