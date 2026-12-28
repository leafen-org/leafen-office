// A compound file (MS-CFB), which an HWP 5 is: a file of streams in folders,
// kept in sectors a table chains together. What a stream holds, and the file
// with some of its streams written anew: every other one as it was, and
// nothing left between them of what they held before.

/** What a table says of a sector that is no chain's next: none in use, a chain's last, one of the table's own, one of those that say where the table is. */
const NONE = 0xffffffff, LAST = 0xfffffffe, TABLE = 0xfffffffd, PLACES = 0xfffffffc;
/** A stream under this long is kept in 64-byte parts of the root's own, by a table of its own. */
const LEAST = 4096, SMALL = 64;
/** How many of the table's sectors the file's head names itself. */
const NAMED = 109;
const STREAM = 2;

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** An entry of the file's directory: a stream, a folder or the root. */
type Entry = { name: string; kind: number; before: number; after: number; within: number; first: number; size: number };

const entryAt = (directory: Uint8Array, at: number): Entry => {
  const view = new DataView(directory.buffer, directory.byteOffset + at * 128, 128);
  const word = (place: number) => view.getUint32(place, true);
  const name = String.fromCharCode(...Array.from({ length: Math.max(0, Math.min(32, view.getUint16(0x40, true) / 2) - 1) }, (_, n) => view.getUint16(n * 2, true)));
  return { name, kind: view.getUint8(0x42), before: word(0x44), after: word(0x48), within: word(0x4c), first: word(0x74), size: word(0x78) };
};

export type CompoundFile = {
  /** What the folder of this name has in it, or the root for "", by their names. */
  names: (folder?: string) => string[];
  /** What a stream holds, by its name and its folder's; null for none. */
  read: (name: string, folder?: string) => Uint8Array | null;
  /** The file with the root's streams `made` names holding these bytes instead. A stream it hasn't isn't put in. */
  with: (made: Map<string, Uint8Array>) => Uint8Array;
};

/** A compound file, read; it throws for bytes that aren't one, or not a whole one. */
export function compoundFile(bytes: Uint8Array): CompoundFile {
  const view = viewOf(bytes), word = (at: number) => view.getUint32(at, true);
  if (word(0) !== 0xe011cfd0 || word(4) !== 0xe11ab1a1) throw new Error("not a compound file");
  const sector = 1 << view.getUint16(0x1e, true), each = sector / 4;
  const place = (number: number) => {
    if ((number + 1) * sector >= bytes.length) throw new Error("a sector that isn't in the file");
    return (number + 1) * sector;
  };
  const tables: number[] = [];
  for (let at = 0; at < NAMED; at += 1) if (word(0x4c + at * 4) < PLACES) tables.push(word(0x4c + at * 4));
  for (let more = word(0x44), left = bytes.length / sector; more < PLACES && left > 0; left -= 1) {
    const from = place(more);
    for (let at = 0; at < each - 1; at += 1) if (word(from + at * 4) < PLACES) tables.push(word(from + at * 4));
    more = word(from + sector - 4);
  }
  const next = (number: number) => word(place(tables[Math.floor(number / each)] ?? NONE) + (number % each) * 4);
  /** The sectors a chain is of, from its first. */
  const chain = (first: number, following: (number: number) => number, most: number) => {
    const all: number[] = [];
    for (let number = first; number < PLACES; number = following(number)) if (all.push(number) > most) throw new Error("a chain without an end");
    return all;
  };
  const gathered = (parts: Uint8Array[], size: number) => {
    const out = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      if (at >= size) break;
      out.set(part.subarray(0, size - at), at);
      at += part.length;
    }
    if (at < size) throw new Error("a stream that is cut short");
    return out;
  };
  const sectors = (first: number) => chain(first, next, bytes.length / sector).map((number) => bytes.subarray(place(number), place(number) + sector));
  const whole = (first: number) => {
    const parts = sectors(first);
    return gathered(parts, parts.reduce((sum, part) => sum + part.length, 0));
  };
  const directory = whole(word(0x30));
  const entries = Array.from({ length: directory.length / 128 }, (_, at) => entryAt(directory, at));
  const root = entries[0];
  const small = root.size ? gathered(sectors(root.first), root.size) : new Uint8Array(0);
  const smallTable = viewOf(whole(word(0x3c)));
  const heldBy = ({ first, size }: Entry) => (size >= LEAST ? gathered(sectors(first), size)
    : gathered(size ? chain(first, (number) => smallTable.getUint32(number * 4, true), small.length / SMALL + 1).map((number) => small.subarray(number * SMALL, (number + 1) * SMALL)) : [], size));
  /** What stands in a folder: its entries lie in a tree, each with those before it and after it. */
  const inside = (folder: Entry) => {
    const found: Entry[] = [], ahead = [folder.within];
    while (ahead.length) {
      const entry = entries[ahead.pop()!];
      if (!entry || found.length > entries.length) continue;
      found.push(entry);
      ahead.push(entry.before, entry.after);
    }
    return found;
  };
  return {
    names: (folder = "") => {
      const within = folder ? inside(root).find(({ name }) => name === folder) : root;
      return within ? inside(within).map(({ name }) => name) : [];
    },
    read: (name, folder = "") => {
      const within = folder ? inside(root).find((entry) => entry.name === folder) : root;
      const entry = within && inside(within).find((one) => one.kind === STREAM && one.name === name);
      return entry ? heldBy(entry) : null;
    },
    with: (made) => {
      const top = new Set(inside(root));
      const streams = entries.map((entry) => (entry.kind !== STREAM ? null : (top.has(entry) && made.get(entry.name)) || heldBy(entry)));
      return laidOut(bytes, sector, directory, streams);
    },
  };
}

/** A compound file with this head and directory and these streams, by their places in it: laid out from its start. */
function laidOut(source: Uint8Array, sector: number, directory: Uint8Array, streams: (Uint8Array | null)[]): Uint8Array {
  const each = sector / 4;
  const entries = directory.slice(), said = viewOf(entries);
  const next: number[] = [], parts: [first: number, bytes: Uint8Array][] = [];
  /** Puts bytes in the sectors after the last, or nowhere where there are none: the first of them. */
  const put = (bytes: Uint8Array) => {
    if (!bytes.length) return LAST;
    const first = next.length, count = Math.ceil(bytes.length / sector);
    for (let n = 1; n <= count; n += 1) next.push(n < count ? first + n : LAST);
    parts.push([first, bytes]);
    return first;
  };
  const says = (at: number, first: number, size: number) => (said.setUint32(at * 128 + 0x74, first, true), said.setUint32(at * 128 + 0x78, size, true), said.setUint32(at * 128 + 0x7c, 0, true));
  const small: [first: number, bytes: Uint8Array][] = [], smallNext: number[] = [];
  streams.forEach((bytes, at) => {
    if (!bytes) return;
    if (bytes.length >= LEAST || !bytes.length) return says(at, put(bytes), bytes.length);
    const first = smallNext.length, count = Math.ceil(bytes.length / SMALL);
    for (let n = 1; n <= count; n += 1) smallNext.push(n < count ? first + n : LAST);
    small.push([first, bytes]);
    says(at, first, bytes.length);
  });
  const smalls = new Uint8Array(smallNext.length * SMALL);
  for (const [first, bytes] of small) smalls.set(bytes, first * SMALL);
  says(0, put(smalls), smalls.length);
  const words = (numbers: number[]) => {
    const bytes = new Uint8Array(Math.ceil(numbers.length / each) * sector).fill(0xff), view = viewOf(bytes);
    numbers.forEach((number, at) => view.setUint32(at * 4, number, true));
    return bytes;
  };
  const smallTable = words(smallNext), smallFirst = put(smallTable), listed = put(entries);
  // The table counts its own sectors, and those that say where it is.
  let tables = 0, places = 0;
  for (let all = -1; all !== tables + places;) {
    all = tables + places;
    tables = Math.ceil((next.length + all) / each);
    places = Math.ceil(Math.max(0, tables - NAMED) / (each - 1));
  }
  const table = Array.from({ length: tables }, () => next.push(TABLE) - 1);
  const further = Array.from({ length: places }, () => next.push(PLACES) - 1);
  const out = new Uint8Array((next.length + 1) * sector), view = viewOf(out);
  out.set(source.subarray(0, 512));
  const head = (at: number, number: number) => view.setUint32(at, number, true);
  // The newer form (sectors of 4,096) says how long its directory is, too; the older always 0.
  head(0x28, sector === 512 ? 0 : entries.length / sector);
  head(0x2c, tables);
  head(0x30, listed);
  head(0x3c, smallFirst);
  head(0x40, smallTable.length / sector);
  head(0x44, further[0] ?? LAST);
  head(0x48, places);
  for (let at = 0; at < NAMED; at += 1) head(0x4c + at * 4, table[at] ?? NONE);
  for (const [first, bytes] of parts) out.set(bytes, (first + 1) * sector);
  out.set(words(next), (table[0] + 1) * sector);
  further.forEach((number, at) => {
    const from = NAMED + at * (each - 1);
    out.set(words([...Array.from({ length: each - 1 }, (_, n) => table[from + n] ?? NONE), further[at + 1] ?? LAST]), (number + 1) * sector);
  });
  return out;
}
