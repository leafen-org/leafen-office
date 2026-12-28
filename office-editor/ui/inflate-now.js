// A ZIP's part unpacked at this very moment, for a page being left (own-fonts.js): the browser's own unpacker answers
// later, when nothing of the page runs any more. DEFLATE as RFC 1951 has it.

const lengthBase = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const lengthMore = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const farBase = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const farMore = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const orderOfLengths = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const longest = 15;

/** What each run of `longest` bits begins with: a code's value and, in the last four bits, its length. */
function table(lengths) {
  const found = new Uint16Array(1 << longest);
  let code = 0;
  for (let length = 1; length <= longest; length++, code <<= 1) {
    for (let value = 0; value < lengths.length; value++) {
      if (lengths[value] !== length) continue;
      let turned = 0;
      for (let bit = 0; bit < length; bit++) turned |= ((code >> bit) & 1) << (length - 1 - bit);
      for (let at = turned; at < found.length; at += 1 << length) found[at] = (value << 4) | length;
      code++;
    }
  }
  return found;
}
let usual = null;

/** The `size` bytes that `packed` holds, or null where it isn't as it should be. */
export function inflated(packed, size) {
  const out = new Uint8Array(size);
  let at = 0, held = 0, holds = 0, put = 0;
  const need = (count) => {
    for (; holds < count; holds += 8) held |= (packed[at++] ?? 0) << holds;
  };
  const bits = (count) => {
    need(count);
    const value = held & ((1 << count) - 1);
    held >>>= count;
    holds -= count;
    return value;
  };
  const next = (codes) => {
    need(longest);
    const found = codes[held & ((1 << longest) - 1)], length = found & 15;
    held >>>= length;
    holds -= length;
    return length ? found >> 4 : -1;
  };
  for (let last = 0; !last; ) {
    last = bits(1);
    const kind = bits(2);
    if (kind === 3 || at > packed.length + 4) return null;
    if (!kind) {
      at -= holds >> 3;
      held = holds = 0;
      const length = packed[at] | (packed[at + 1] << 8);
      at += 4;
      if (at + length > packed.length || put + length > size) return null;
      out.set(packed.subarray(at, at + length), put);
      at += length;
      put += length;
      continue;
    }
    let codes = usual ??= [table([...Array(288).keys()].map((n) => (n < 144 ? 8 : n < 256 ? 9 : n < 280 ? 7 : 8))), table(Array(30).fill(5))];
    if (kind === 2) {
      const [many, far, few] = [bits(5) + 257, bits(5) + 1, bits(4) + 4], first = Array(19).fill(0), lengths = [];
      for (let n = 0; n < few; n++) first[orderOfLengths[n]] = bits(3);
      for (const short = table(first); lengths.length < many + far; ) {
        const value = next(short);
        if (value < 0) return null;
        if (value < 16) lengths.push(value);
        else {
          const [again, times] = value === 16 ? [lengths.at(-1) ?? 0, 3 + bits(2)] : [0, value === 17 ? 3 + bits(3) : 11 + bits(7)];
          for (let n = 0; n < times; n++) lengths.push(again);
        }
      }
      codes = [table(lengths.slice(0, many)), table(lengths.slice(many, many + far))];
    }
    for (;;) {
      const value = next(codes[0]);
      if (value < 0 || at > packed.length + 4) return null;
      if (value === 256) break;
      if (value < 256) {
        out[put++] = value;
        continue;
      }
      const length = lengthBase[value - 257] + bits(lengthMore[value - 257] ?? 0), way = next(codes[1]);
      const far = way < 0 ? 0 : farBase[way] + bits(farMore[way] ?? 0);
      if (!far || far > put || !(put + length <= size)) return null;
      for (const end = put + length; put < end; put++) out[put] = out[put - far];
    }
  }
  return put === size ? out : null;
}
