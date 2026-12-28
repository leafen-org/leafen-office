// The pairs of letters a font sets closer or apart, read of its GPOS table: for its letters put in another font
// (cell-face.js), which are then as wide together as they were.
const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
/** The numbers of two bytes from `at`. */
const numbers = (view, at, count) => Array.from({ length: count }, (_, n) => view.getUint16(at + n * 2));

/** The glyphs a coverage table has, each by its place in it. */
function coverage(view, at) {
  const found = new Map(), ranges = view.getUint16(at) === 2;
  for (let n = 0, row = at + 4; n < view.getUint16(at + 2); n += 1, row += ranges ? 6 : 2) {
    if (!ranges) found.set(view.getUint16(row), n);
    else for (let glyph = view.getUint16(row); glyph <= view.getUint16(row + 2); glyph += 1) found.set(glyph, view.getUint16(row + 4) + glyph - view.getUint16(row));
  }
  return found;
}

/** Each glyph's class, of those not in class 0. */
function classes(view, at) {
  const found = new Map();
  if (view.getUint16(at) === 1) numbers(view, at + 6, view.getUint16(at + 4)).forEach((one, n) => found.set(view.getUint16(at + 2) + n, one));
  else {
    for (let n = 0, row = at + 4; n < view.getUint16(at + 2); n += 1, row += 6) {
      for (let glyph = view.getUint16(row); glyph <= view.getUint16(row + 2); glyph += 1) found.set(glyph, view.getUint16(row + 4));
    }
  }
  return found;
}

/** How many of the numbers a value has: two bytes each, those its format's bits name. */
const size = (format) => [...(format & 0xFF).toString(2)].filter((bit) => bit === "1").length;

/** What a table of pairs says of one glyph after another: how much wider the first is, undefined where it says nothing. */
function pairsIn(view, at) {
  const first = coverage(view, at + view.getUint16(at + 2)), had = view.getUint16(at + 4), other = view.getUint16(at + 6);
  // The advance is after a value's two places, where it has them.
  const advance = had & 4 ? size(had & 3) * 2 : null, width = (size(had) + size(other)) * 2;
  if (view.getUint16(at) === 2) {
    const [one, two] = [8, 10].map((from) => classes(view, at + view.getUint16(at + from))), across = view.getUint16(at + 14);
    return (left, right) => (!first.has(left) ? undefined : advance === null ? 0
      : view.getInt16(at + 16 + ((one.get(left) ?? 0) * across + (two.get(right) ?? 0)) * width + advance));
  }
  const sets = new Map();
  const setOf = (left) => {
    const place = at + view.getUint16(at + 10 + first.get(left) * 2), pairs = new Map();
    for (let n = 0, row = place + 2; n < view.getUint16(place); n += 1, row += 2 + width) pairs.set(view.getUint16(row), advance === null ? 0 : view.getInt16(row + 2 + advance));
    return pairs;
  };
  return (left, right) => {
    if (!first.has(left)) return undefined;
    if (!sets.has(left)) sets.set(left, setOf(left));
    return sets.get(left).get(right);
  };
}

/** The lookups of the kerning of Latin letters, each its tables of pairs. */
function lookups(view) {
  const [scripts, features, list] = [4, 6, 8].map((at) => view.getUint16(at));
  const tag = (at) => String.fromCharCode(...[0, 1, 2, 3].map((n) => view.getUint8(at + n)));
  const rows = Array.from({ length: view.getUint16(scripts) }, (_, n) => scripts + 2 + n * 6);
  const script = rows.find((row) => tag(row) === "latn") ?? rows.find((row) => tag(row) === "DFLT");
  const from = script && scripts + view.getUint16(script + 4), language = from && view.getUint16(from) && from + view.getUint16(from);
  if (!language) return [];
  const kerning = numbers(view, language + 6, view.getUint16(language + 4)).map((one) => features + 2 + one * 6).filter((row) => tag(row) === "kern")
    .map((row) => features + view.getUint16(row + 4)).flatMap((feature) => numbers(view, feature + 4, view.getUint16(feature + 2)));
  return [...new Set(kerning)].sort((a, b) => a - b).map((one) => {
    const lookup = list + view.getUint16(list + 2 + one * 2), kind = view.getUint16(lookup);
    return numbers(view, lookup + 6, view.getUint16(lookup + 4)).map((place) => lookup + place)
      .map((at) => (kind === 9 ? { kind: view.getUint16(at + 2), at: at + view.getUint32(at + 4) } : { kind, at })).filter((table) => table.kind === 2).map(({ at }) => pairsIn(view, at));
  });
}

/** The pairs among `glyphs` that a font's GPOS table (undefined where it has none) sets closer or apart: [left, right, by how much]. */
export function kerningOf(gpos, glyphs) {
  const tables = gpos ? lookups(viewOf(gpos)) : [], found = [];
  if (!tables.length) return found;
  for (const left of glyphs) {
    for (const right of glyphs) {
      let by = 0;
      // Of one lookup the first table that has the pair is heard; each lookup adds its own.
      for (const pairs of tables) for (const said of pairs) {
        const one = said(left, right);
        if (one === undefined) continue;
        by += one;
        break;
      }
      if (by) found.push([left, right, by]);
    }
  }
  return found;
}

/** Pairs as a `kern` table keeps them, in as many parts as their count wants. */
export function kernTable(pairs) {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0] || a[1] - b[1]), most = 10_000, parts = Math.ceil(sorted.length / most);
  const view = new DataView(new ArrayBuffer(4 + parts * 14 + sorted.length * 6));
  view.setUint16(2, parts);
  for (let part = 0, at = 4; part < parts; part += 1) {
    const own = sorted.slice(part * most, (part + 1) * most), power = Math.floor(Math.log2(own.length));
    [0, 14 + own.length * 6, 1, own.length, 6 << power, power, own.length * 6 - (6 << power)].forEach((one, n) => view.setUint16(at + n * 2, one));
    at += 14;
    for (const [left, right, by] of own) (view.setUint16(at, left), view.setUint16(at + 2, right), view.setInt16(at + 4, by), at += 6);
  }
  return new Uint8Array(view.buffer);
}
