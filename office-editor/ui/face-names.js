// A face under more names than its maker's: how the word processor and the presentations are told of the fonts it
// stands for whose names they don't know (fonts.js `near`). An engine takes a font by the families it says it is, so the
// face is handed as a collection of itself: its tables once, and for each name a list of them with another `name`. Its
// own name stays the first, and what a printed file calls it stays its maker's; only the page has it so.

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const whole = (length) => Math.ceil(length / 4) * 4;

/** A font's `name` table with these, [what they are, the words]: 1 its family, 2 its style, 4 both, 6 its name in a printed file. */
export function nameTable(said) {
  const head = 6 + said.length * 12, table = new Uint8Array(head + said.reduce((sum, [, { length }]) => sum + length * 2, 0)), view = viewOf(table);
  view.setUint16(2, said.length);
  view.setUint16(4, head);
  let at = 0;
  for (const [n, [id, words]] of said.entries()) {
    [3, 1, 0x409, id, words.length * 2, at].forEach((number, one) => view.setUint16(6 + n * 12 + one * 2, number));
    for (const letter of words) at = (view.setUint16(head + at, letter.charCodeAt(0)), at + 2);
  }
  return table;
}

/** What a font's `name` table has under a number, in English as Windows reads it. */
function saidIn(table, id) {
  const view = viewOf(table), words = view.getUint16(4);
  for (let n = 0, at = 6; n < view.getUint16(2); n += 1, at += 12) {
    if (view.getUint16(at) !== 3 || view.getUint16(at + 4) !== 0x409 || view.getUint16(at + 6) !== id) continue;
    const from = words + view.getUint16(at + 10);
    return new TextDecoder("utf-16be").decode(table.subarray(from, from + view.getUint16(at + 8)));
  }
  return "";
}

/** A font's bytes as a collection of it by its own name and by each of `families`. */
export function underNames(font, families) {
  const own = viewOf(font), tables = own.getUint16(4), list = font.subarray(0, 12 + tables * 16);
  const row = 12 + 16 * Array.from({ length: tables }, (_, n) => String.fromCharCode(...font.subarray(12 + n * 16, 16 + n * 16))).indexOf("name");
  const from = own.getUint32(row + 8), had = font.subarray(from, from + own.getUint32(row + 12)), style = saidIn(had, 2) || "Regular", printed = saidIn(had, 6);
  const names = families.map((family) => nameTable([[1, family], [2, style], [4, `${family} ${style}`], [6, printed]]));
  const faces = families.length + 1, head = 12 + faces * 4, lists = head + whole(list.length) * faces;
  const body = lists + names.reduce((sum, { length }) => sum + whole(length), 0);
  const made = new Uint8Array(body + font.length), view = viewOf(made);
  made.set([0x74, 0x74, 0x63, 0x66]); // ttcf
  view.setUint32(4, 0x00010000);
  view.setUint32(8, faces);
  made.set(font, body);
  for (let face = 0, at = lists; face < faces; face += 1) {
    const place = head + whole(list.length) * face;
    view.setUint32(12 + face * 4, place);
    made.set(list, place);
    for (let n = 0; n < tables; n += 1) view.setUint32(place + 20 + n * 16, own.getUint32(20 + n * 16) + body);
    if (!face) continue;
    const name = names[face - 1];
    made.set(name, at);
    view.setUint32(place + row + 8, at);
    view.setUint32(place + row + 12, name.length);
    at += whole(name.length);
  }
  return made;
}

/** A font's bytes as one of another family and style: its tables as they are, but that its name's is one of these, put after them. */
export function renamed(font, family, style) {
  const tables = viewOf(font).getUint16(4), table = nameTable([[1, family], [2, style], [4, `${family} ${style}`], [6, `${family.replace(/ /gu, "")}-${style}`]]);
  const row = 12 + 16 * Array.from({ length: tables }, (_, n) => String.fromCharCode(...font.subarray(12 + n * 16, 16 + n * 16))).indexOf("name");
  const made = new Uint8Array(whole(font.length) + table.length), view = viewOf(made);
  made.set(font);
  made.set(table, whole(font.length));
  view.setUint32(row + 8, whole(font.length));
  view.setUint32(row + 12, table.length);
  return made;
}
