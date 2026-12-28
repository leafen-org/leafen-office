// A face of a script that has no Latin letters or numbers of its own (Thai's, Hebrew's, Arabic's), with another's put
// in: one font with all the letters of a field such as "27 ธันวาคม 2026", which the engine draws in one alone
// (field-fonts.js). Both are TrueType. The letters come after the face's own, whose numbers its shaping goes by, at its
// size and without their hints, which are the other font's.
import { nameTable } from "./face-names.js";

const tag = (view, at) => String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, 4));
export function tablesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tables = new Map();
  for (let n = 0, at = 12; n < view.getUint16(4); n += 1, at += 16) tables.set(tag(view, at), bytes.slice(view.getUint32(at + 8), view.getUint32(at + 8) + view.getUint32(at + 12)));
  return tables;
}
const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Each letter a font has and its glyph's number. */
export function lettersOf(cmap) {
  const view = viewOf(cmap), found = new Map();
  for (let n = 0; n < view.getUint16(2); n += 1) {
    const at = view.getUint32(4 + n * 8 + 4), format = view.getUint16(at);
    if (format === 12) {
      for (let group = 0, from = at + 16; group < view.getUint32(at + 12); group += 1, from += 12) {
        for (let code = view.getUint32(from); code <= view.getUint32(from + 4); code += 1) found.set(code, view.getUint32(from + 8) + code - view.getUint32(from));
      }
    } else if (format === 4) {
      const segments = view.getUint16(at + 6), ends = at + 14, starts = ends + segments + 2, deltas = starts + segments, ranges = deltas + segments;
      for (let one = 0; one < segments; one += 2) {
        const range = view.getUint16(ranges + one);
        for (let code = view.getUint16(starts + one); code <= view.getUint16(ends + one) && code < 0xffff; code += 1) {
          const glyph = range ? view.getUint16(ranges + one + range + (code - view.getUint16(starts + one)) * 2) : code;
          if (glyph) found.set(code, (glyph + view.getUint16(deltas + one)) & 0xffff);
        }
      }
    }
  }
  return found;
}

/** A font's glyphs, read: where each is, its outline, the parts of one made of others in their places, and its width. */
export function glyphsOf(tables) {
  const glyf = tables.get("glyf"), loca = viewOf(tables.get("loca")), long = viewOf(tables.get("head")).getInt16(50) === 1;
  const place = (glyph) => (long ? loca.getUint32(glyph * 4) : loca.getUint16(glyph * 2) * 2);
  const hmtx = viewOf(tables.get("hmtx")), widths = viewOf(tables.get("hhea")).getUint16(34);
  const outline = (glyph) => {
    if (place(glyph) === place(glyph + 1)) return [];
    const view = viewOf(glyf.subarray(place(glyph), place(glyph + 1))), contours = view.getInt16(0);
    let at = 10;
    if (contours < 0) {
      const parts = [];
      for (let flags = 0x20; flags & 0x20;) {
        flags = view.getUint16(at);
        const part = outline(view.getUint16(at + 2)), words = flags & 1;
        const [x, y] = !(flags & 2) ? [0, 0] : words ? [view.getInt16(at + 4), view.getInt16(at + 6)] : [view.getInt8(at + 4), view.getInt8(at + 5)];
        at += words ? 8 : 6;
        const scale = () => ((at += 2), view.getInt16(at - 2) / 16384);
        let [a, b, c, d] = [1, 0, 0, 1];
        if (flags & 8) a = d = scale();
        else if (flags & 0x40) [a, d] = [scale(), scale()];
        else if (flags & 0x80) [a, b, c, d] = [scale(), scale(), scale(), scale()];
        parts.push(...part.map((points) => points.map((point) => ({ on: point.on, x: a * point.x + c * point.y + x, y: b * point.x + d * point.y + y }))));
      }
      return parts;
    }
    const ends = Array.from({ length: contours }, (_, n) => view.getUint16(at + n * 2));
    at += contours * 2;
    at += 2 + view.getUint16(at);
    const flags = [];
    while (flags.length <= (ends.at(-1) ?? -1)) {
      const flag = view.getUint8(at++);
      for (let times = flag & 8 ? view.getUint8(at++) + 1 : 1; times > 0; times -= 1) flags.push(flag);
    }
    const along = (short, same) => {
      let now = 0;
      return flags.map((flag) => {
        if (flag & short) now += view.getUint8(at++) * (flag & same ? 1 : -1);
        else if (!(flag & same)) (now += view.getInt16(at)), (at += 2);
        return now;
      });
    };
    const xs = along(2, 16), ys = along(4, 32);
    return ends.map((end, n) => flags.slice(n ? ends[n - 1] + 1 : 0, end + 1).map((flag, m) => {
      const point = (n ? ends[n - 1] + 1 : 0) + m;
      return { on: flag & 1, x: xs[point], y: ys[point] };
    }));
  };
  return { place, outline, width: (glyph) => hmtx.getUint16(Math.min(glyph, widths - 1) * 4), side: (glyph) => (glyph < widths ? hmtx.getInt16(glyph * 4 + 2) : hmtx.getInt16(widths * 4 + (glyph - widths) * 2)) };
}

/** Numbers written one after another, each in as many bytes as said. */
function bytesOf(numbers) {
  const view = new DataView(new ArrayBuffer(numbers.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of numbers) {
    if (size === 1) view.setUint8(at, value);
    else if (size === 2) view.setUint16(at, value & 0xffff);
    else view.setUint32(at, value >>> 0);
    at += size;
  }
  return new Uint8Array(view.buffer);
}
const whole = (pieces, step = 1) => {
  const made = new Uint8Array(pieces.reduce((sum, { length }) => sum + Math.ceil(length / step) * step, 0));
  let at = 0;
  for (const piece of pieces) (made.set(piece, at), (at += Math.ceil(piece.length / step) * step));
  return made;
};

/** An outline as a font keeps one, each point by its two numbers. */
function drawn(contours) {
  const points = contours.flat();
  if (!points.length) return { bytes: new Uint8Array(), side: 0 };
  const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y), side = Math.min(...xs);
  let last = -1;
  const steps = (all) => all.map((one, n) => [2, one - (n ? all[n - 1] : 0)]);
  return { side, bytes: bytesOf([
    [2, contours.length], [2, side], [2, Math.min(...ys)], [2, Math.max(...xs)], [2, Math.max(...ys)], ...contours.map(({ length }) => [2, (last += length)]), [2, 0],
    ...points.map(({ on }) => [1, on ? 1 : 0]), ...steps(xs), ...steps(ys),
  ]) };
}

/** A font's file of these tables, of TrueType outlines or, by its first number, of others. */
export function fontOf(tables, kind = 0x00010000) {
  const listed = [...tables].sort(([one], [two]) => (one < two ? -1 : 1));
  let at = 12 + listed.length * 16;
  const directory = listed.flatMap(([name, { length }]) => {
    const place = at;
    at += Math.ceil(length / 4) * 4;
    return [...[...name].map((letter) => [1, letter.charCodeAt(0)]), [4, 0], [4, place], [4, length]];
  });
  const most = Math.floor(Math.log2(listed.length));
  return whole([bytesOf([[4, kind], [2, listed.length], [2, 16 << most], [2, most], [2, (listed.length - (1 << most)) * 16], ...directory]), ...listed.map(([, bytes]) => whole([bytes], 4))]);
}

export const named = (family, style) => nameTable([[1, family], [2, style], [4, `${family} ${style}`], [6, `${family.replace(/ /gu, "")}-${style}`]]);

/** The letters put in, where the face has none: Latin ones, and the marks written among them. */
const wanted = [[0x20, 0x7e], [0xa0, 0x24f], [0x1e00, 0x1eff], [0x2010, 0x203a], [0x20a0, 0x20bf], [0x2122, 0x2122]];

/** `face` with the letters of `latin` it lacks, as a font of the name `family`. */
export function joinedFont(face, latin, family, bold) {
  const own = tablesOf(face), other = tablesOf(latin), had = lettersOf(own.get("cmap")), letters = lettersOf(other.get("cmap"));
  const glyphs = glyphsOf(own), from = glyphsOf(other), count = viewOf(own.get("maxp")).getUint16(4);
  const scale = viewOf(own.get("head")).getUint16(18) / viewOf(other.get("head")).getUint16(18);
  const added = [], places = Array.from({ length: count + 1 }, (_, glyph) => glyphs.place(glyph));
  let points = 0, contours = 0;
  for (const [first, last] of wanted) {
    for (let code = first; code <= last; code += 1) {
      if (had.has(code) || !letters.has(code)) continue;
      const outline = from.outline(letters.get(code)).map((contour) => contour.map(({ on, x, y }) => ({ on, x: Math.round(x * scale), y: Math.round(y * scale) })));
      points = Math.max(points, outline.flat().length);
      contours = Math.max(contours, outline.length);
      had.set(code, count + added.length);
      added.push({ ...drawn(outline), width: Math.round(from.width(letters.get(code)) * scale) });
    }
  }
  for (const { bytes } of added) places.push(places.at(-1) + Math.ceil(bytes.length / 4) * 4);
  const changed = (name, change) => {
    const bytes = own.get(name).slice();
    change(viewOf(bytes));
    return bytes;
  };
  const maps = [...had].sort(([one], [two]) => one - two);
  const tables = new Map([...own].filter(([name]) => !["DSIG", "hdmx", "VDMX", "LTSH", "kern"].includes(name)));
  tables.set("glyf", whole([own.get("glyf").subarray(0, glyphs.place(count)), ...added.map(({ bytes }) => whole([bytes], 4))]))
    .set("loca", bytesOf(places.map((at) => [4, at])))
    .set("head", changed("head", (view) => view.setInt16(50, 1)))
    .set("maxp", changed("maxp", (view) => {
      view.setUint16(4, count + added.length);
      view.setUint16(6, Math.max(view.getUint16(6), points));
      view.setUint16(8, Math.max(view.getUint16(8), contours));
    }))
    .set("hhea", changed("hhea", (view) => view.setUint16(34, count + added.length)))
    .set("hmtx", bytesOf([...Array.from({ length: count }, (_, glyph) => [[2, glyphs.width(glyph)], [2, glyphs.side(glyph)]]).flat(), ...added.flatMap(({ width, side }) => [[2, width], [2, side]])]))
    .set("cmap", bytesOf([[2, 0], [2, 1], [2, 3], [2, 10], [4, 12], [2, 12], [2, 0], [4, 16 + maps.length * 12], [4, 0], [4, maps.length], ...maps.flatMap(([code, glyph]) => [[4, code], [4, code], [4, glyph]])]))
    .set("name", named(family, bold ? "Bold" : "Regular"))
    .set("post", changed("post", (view) => view.setUint32(0, 0x00030000)).slice(0, 32));
  return fontOf(tables);
}
