// Whose a file's comments are. A comment has its writer's name in the file and nothing else of them, and two people may
// have one name; a screen that lets nobody take away what another has said must tell them apart. So as a file is saved
// each comment written since it was opened says the account it was written by: in a document as an attribute of the
// comment, in a namespace every other program is told it may pass over, and in a presentation as its author's, which has
// a place for it (`userId`, of the `providerId` that gives it), as a workbook has, among its persons. It is the account's
// number, no address of anyone's. The engines know nothing of any and write the files' comments anew without them, so
// those a file was opened with are put back as well — a workbook's persons as another program had them, too. One that was
// opened with none stays so: who wrote it can't be told any more but by the name (`whoseIs`).
//
// A comment is told by its author's name and the second it was written in, all that an engine keeps of it. A workbook's
// new ones have no time from its engine, and are told by their words till they are saved, which gives them one.
import { partsNow } from "./parts-now.js";
import { bytesOf } from "./zip-parts.js";

const space = "urn:leafen:comments", provider = "Leafen";
const parts = {
  docx: /^word\/comments\.xml$/u, pptx: /^ppt\/(?:authors|comments\/modernComment[^/]*)\.xml$/u, xlsx: /^xl\/(?:persons\/person|threadedComments\/threadedComment)[^/]*\.xml$/u,
};
const authorsPart = "ppt/authors.xml", personsPart = /^xl\/persons\//u;
const comments = { docx: /<w:comment\s[^>]*>/gu, pptx: /<(?:\w+:)?(?:cm|reply)\s[^>]*>/gu, xlsx: /<((?:\w+:)?)threadedComment\s[^>]*?(?:\/>|>[\s\S]*?<\/\1threadedComment>)/gu };
const authors = /<((?:\w+:)?)author\s[^>]*\/>|<((?:\w+:)?)author\s[^>]*>[\s\S]*?<\/\2author>/gu;
/** A person's id as the spreadsheet's engine makes them, by their order. */
const numbered = /^\{0{8}-0000-4000-8002-/u;
const persons = /<(?:\w+:)?person\s[^>]*?(?:\/>|>\s*<\/(?:\w+:)?person>)/gu;

const signs = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (text) => text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/giu, (whole, hex, number, name) =>
  (hex ? String.fromCodePoint(parseInt(hex, 16)) : number ? String.fromCodePoint(Number(number)) : signs[name] ?? whole));
const quoted = (text) => text.replace(/[&<>"]/gu, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]);
/** An attribute of a tag, or "" where it has none. */
export const said = (tag, name) => plain(new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? "");
export const given = (tag, name, value) => (new RegExp(`\\s${name}="`, "u").test(tag)
  ? tag.replace(new RegExp(`(\\s${name}=")[^"]*`, "u"), (_, open) => `${open}${quoted(value)}`) : tag.replace(/\s*\/?>$/u, (end) => ` ${name}="${quoted(value)}"${end.trim()}`));

/** A part's first tag with `prefix` for the names of `space`, which a program that doesn't know it is told it may pass over. */
export function passedOver(root, prefix, space) {
  if (root.includes(`"${space}"`)) return root;
  const passed = said(root, "mc:Ignorable");
  const known = root.includes("xmlns:mc=") ? root : given(root, "xmlns:mc", "http://schemas.openxmlformats.org/markup-compatibility/2006");
  return given(given(known, `xmlns:${prefix}`, space), "mc:Ignorable", passed ? `${passed} ${prefix}` : prefix);
}

/** What a workbook's comment says, by the whole of it. */
const wordsOfThread = (tag) => plain(/<(?:\w+:)?text\b[^>]*>([\s\S]*?)<\/(?:\w+:)?text>/u.exec(tag)?.[1] ?? "");

/** What a comment is told by: its author's name and when it was written, to the second; with no time, its words. */
export const commentKey = (author, date, text = "") => (date ? `${author}|${date.slice(0, 19)}` : `${author}||${text}`);

/**
 * Whose a comment is — "mine", "theirs" or "nobodys", which anyone who edits may take away — by the account the file has of
 * it: of `accounts`, by their keys, "" for one that was in the file with none. That one is told by its author's name:
 * another's where an account here but `me` has it (`named`), so nobody takes away what someone of their own name may have
 * said, and else one's own, or of someone who isn't here, as is one of an account this server hasn't (`strangers`).
 */
export const whoseIs = ({ accounts, me, strangers, named }) => ({ author, date, text }) => {
  const account = accounts.get(commentKey(author, date ?? "", text));
  if (account) return account === me.account ? "mine" : strangers.has(account) ? "nobodys" : "theirs";
  const own = author === me.name;
  // Written since the file was opened, it is the person's who writes in it.
  if (account === undefined) return own ? "mine" : "nobodys";
  return named.has(author) ? "theirs" : own ? "mine" : "nobodys";
};

/** A name as PowerPoint has them; `randomUUID` is there only where the page came by https. */
const guid = () => {
  const [...bytes] = crypto.getRandomValues(new Uint8Array(16));
  const hex = bytes.map((byte, at) => (at === 6 ? (byte & 15) | 64 : at === 8 ? (byte & 63) | 128 : byte).toString(16).padStart(2, "0")).join("").toUpperCase();
  return `{${[hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-")}}`;
};

/** What each comment that begins a thread in a workbook's bytes says, and where, by the part it is in and its cell. */
export function threadsIn(bytes) {
  const all = new Map();
  partsNow(bytes, (name) => parts.xlsx.test(name), (words) => {
    const people = new Map([...words].filter(([name]) => personsPart.test(name)).flatMap(([, xml]) => [...xml.matchAll(persons)].map(([tag]) => [said(tag, "id"), said(tag, "displayName")])));
    for (const [name, xml] of words) {
      for (const [tag] of personsPart.test(name) ? [] : xml.matchAll(comments.xlsx)) {
        const [open] = /^<[^>]*>/u.exec(tag);
        if (!said(open, "parentId")) all.set(`${name}!${said(open, "ref")}`, { author: people.get(said(open, "personId")) ?? "", date: said(open, "dT"), text: wordsOfThread(tag) });
      }
    }
    return new Map();
  });
  return all;
}

/**
 * Whose the comments of a file are, as far as is known: till its own are read, and where what is asked isn't answered,
 * each is another's. `writers` and `unsigned` are its keeper's (commentWriters); `ask` answers, of accounts, `strangers`,
 * those this server hasn't, and of names, `free`, those no one else here has; `told` is given `whoseIs` as more is known.
 */
export async function whoseAsKnown({ writers, unsigned, me, ask, told }) {
  const [accounts, names] = await Promise.all([writers, unsigned]).catch(() => [new Map(), new Set()]);
  const known = (strangers, free) => told(whoseIs({ accounts, me, strangers: new Set(strangers), named: { has: (name) => !free.includes(name) } }));
  known([], []);
  const others = [...new Set(accounts.values())].filter((account) => account && account !== me.account);
  if (!others.length && !names.size) return;
  const { strangers = [], free = [] } = (await ask(others, [...names]).catch(() => null)) ?? {};
  known(strangers, free);
}

const authorsIn = (words) => new Map([...(words.get(authorsPart) ?? "").matchAll(authors)].map(([tag]) =>
  [said(tag, "id"), { tag, name: said(tag, "name"), account: said(tag, "providerId") === provider ? said(tag, "userId") : "" }]));

/**
 * The writers of the comments of one opened file. `person` is who writes in it now, by `name` as the engine writes it
 * and by `account`. `of` promises each comment's account by its key, "" of one with none, and `unsigned` the names those
 * are under; `marked` answers the parts
 * of a save (JSZip's) as they are to be, and `markedNow` a save as the page is left (parts-now.js).
 */
export function commentWriters({ ext, original, person }) {
  const wanted = (name) => Boolean(parts[ext]?.test(name));
  /** The keys of the comments the file was opened with, and the account of each there is one of. */
  let had = null;
  const accounts = new Map();
  /** The names comments with no account are under, as the file was opened. */
  const unsigned = new Set();
  /** The authors a presentation has for the accounts, by their ids, and for whom nothing is told of: a comment kept from the save before may name one the engine's list hasn't. */
  const own = new Map();
  /** Those the engine listed last, by its ids: as the page is left, a comment it wrote since may be beside a list kept from the save before. */
  const engines = new Map();

  const read = (words) => {
    if (ext === "xlsx") return book.read(words);
    const keys = new Set(), known = ext === "pptx" ? authorsIn(words) : null;
    const spaced = ext === "docx" ? new RegExp(`xmlns:(\\w+)="${space}"`, "u").exec(words.get("word/comments.xml") ?? "")?.[1] : null;
    for (const [id, { name, account }] of known ?? []) if (account) own.set(id, { name, account });
    for (const xml of words.values()) {
      for (const [tag] of xml.matchAll(comments[ext])) {
        const author = known?.get(said(tag, "authorId"));
        const key = known ? commentKey(author?.name ?? "", said(tag, "created")) : commentKey(said(tag, "w:author"), said(tag, "w:date"));
        const account = known ? author?.account : spaced && said(tag, `${spaced}:account`);
        keys.add(key);
        if (account && !accounts.has(key)) accounts.set(key, account);
        if (!account) unsigned.add(known ? author?.name ?? "" : said(tag, "w:author"));
      }
    }
    had = keys;
    return told();
  };
  const told = () => new Map([...had].map((key) => [key, accounts.get(key) ?? ""]));
  const wordsOf = async (zip) => new Map(await Promise.all(Object.keys(zip.files).filter(wanted).map(async (name) => [name, new TextDecoder().decode(await bytesOf(zip, name))])));
  const of = Promise.resolve(original).then((zip) => (zip && parts[ext] ? wordsOf(zip) : new Map())).then(read, () => read(new Map()));

  const accountOf = (key, name) => {
    if (!had.has(key) && !accounts.has(key) && person?.account && name === person.name) accounts.set(key, person.account);
    return accounts.get(key) ?? "";
  };

  const document = (words) => new Map([...words].flatMap(([name, xml]) => {
    let any = false;
    const marked = xml.replace(comments.docx, (tag) => {
      const account = accountOf(commentKey(said(tag, "w:author"), said(tag, "w:date")), said(tag, "w:author"));
      any ||= Boolean(account);
      return account ? given(tag, "leafen:account", account) : tag;
    }).replace(/<w:comments\b[^>]*>/u, (root) => (any ? passedOver(root, "leafen", space) : root));
    return marked === xml ? [] : [[name, marked]];
  }));

  const presentation = (words) => {
    const list = words.get(authorsPart);
    if (!list) return new Map();
    const listed = authorsIn(words), changed = new Map(), used = new Set(), left = new Set();
    for (const [id, author] of listed) if (!own.has(id)) engines.set(id, author);
    /** The author one account's comments under a name are of. */
    const authorOf = (name, account) => {
      const [id] = [...own].find(([, one]) => one.name === name && one.account === account) ?? [guid()];
      own.set(id, { name, account });
      return id;
    };
    for (const [name, xml] of words) {
      if (name === authorsPart) continue;
      const marked = xml.replace(comments.pptx, (tag) => {
        const by = said(tag, "authorId"), author = listed.get(by) ?? own.get(by) ?? engines.get(by);
        if (!author) return tag;
        const account = accountOf(commentKey(author.name, said(tag, "created")), author.name), id = account || own.has(by) ? authorOf(author.name, account) : by;
        used.add(id);
        if (id === by) return tag;
        left.add(by);
        return given(tag, "authorId", id);
      });
      if (marked !== xml) changed.set(name, marked);
    }
    // Those the engine's list hasn't, or has with no account, go in it; one that no comment is by any more goes from it.
    const made = [...used].filter((id) => own.has(id) && (listed.get(id)?.account ?? null) !== own.get(id).account);
    const added = made.map((id) => {
      const { name, account } = own.get(id), like = [...listed.values()].find((one) => one.name === name) ?? [...listed.values()][0];
      return Object.entries({ id, name, userId: account, providerId: account ? provider : "None" })
        .reduce((tag, [what, value]) => given(tag, what, value), /^<[^>]*>/u.exec(like.tag)[0].replace(/\s*\/?>$/u, "/>"));
    });
    const anew = list.replace(authors, (tag) => (made.includes(said(tag, "id")) || (left.has(said(tag, "id")) && !used.has(said(tag, "id"))) ? "" : tag))
      .replace(/<\/(?:\w+:)?authorLst>/u, (close) => `${added.join("")}${close}`);
    if (anew !== list) changed.set(authorsPart, anew);
    return changed;
  };

  // A workbook's: its persons by their ids, and whoever another program had for a comment.
  const listed = new Map(), was = new Map(), times = new Map();
  const book = {
    persons: (words) => new Map([...words].filter(([name]) => personsPart.test(name)).flatMap(([, xml]) => [...xml.matchAll(persons)].map(([tag]) =>
      [said(tag, "id"), { name: said(tag, "displayName"), user: said(tag, "userId"), given: said(tag, "providerId") }]))),
    comments: (words) => [...words].filter(([name]) => !personsPart.test(name)),
    read(words) {
      had = new Set();
      const known = book.persons(words);
      // Those the engine numbered itself it numbers anew with every save.
      for (const [id, person] of known) if (!numbered.test(id)) listed.set(id, person);
      for (const [, xml] of book.comments(words)) {
        for (const [tag] of xml.matchAll(comments.xlsx)) {
          const person = known.get(said(tag, "personId")), key = commentKey(person?.name ?? "", said(tag, "dT"), wordsOfThread(tag));
          had.add(key);
          if (person?.given === provider) accounts.set(key, person.user);
          else unsigned.add(person?.name ?? "");
          if (person && person.given !== provider) was.set(key, person);
        }
      }
      return told();
    },
    /** When a comment the engine has no time of was first saved, which it keeps: another of the same words has another. */
    timeOf(key, nth) {
      const all = times.get(key) ?? [];
      times.set(key, all);
      return (all[nth] ??= new Date().toISOString().slice(0, 22));
    },
    marked(words) {
      const now = book.persons(words), changed = new Map(), used = new Map(), seen = new Map();
      for (const [id, person] of now) engines.set(id, person);
      const idOf = (person) => {
        const [id] = [...listed].find(([, one]) => one.name === person.name && one.user === person.user && one.given === person.given) ?? [guid()];
        listed.set(id, person);
        used.set(id, person);
        return id;
      };
      for (const [name, xml] of book.comments(words)) {
        const marked = xml.replace(comments.xlsx, (tag) => {
          const by = said(tag, "personId"), person = now.get(by) ?? listed.get(by) ?? engines.get(by);
          if (!person) return tag;
          const [, open] = /^(<[^>]*>)/u.exec(tag), date = said(open, "dT"), key = commentKey(person.name, date, wordsOfThread(tag));
          const { name: shown } = person, account = accountOf(key, shown);
          const writer = account ? { name: shown, user: account, given: provider } : was.get(key) ?? { name: shown, user: shown, given: "None" };
          const nth = seen.get(key) ?? 0;
          seen.set(key, nth + 1);
          const dated = date || had.has(key) ? open : given(open, "dT", book.timeOf(key, nth));
          return given(dated, "personId", idOf(writer)) + tag.slice(open.length);
        });
        if (marked !== xml) changed.set(name, marked);
      }
      // Whoever is mentioned stays, by the id they are mentioned by.
      const named = new Set(book.comments(words).flatMap(([, xml]) => [...xml.matchAll(/\bmentionpersonId="([^"]*)"/gu)].map(([, id]) => id)));
      for (const [name, xml] of words) {
        if (!personsPart.test(name)) continue;
        const [like] = xml.match(persons) ?? [];
        if (!like) continue;
        const left = xml.replace(persons, (tag) => (named.has(said(tag, "id")) && !used.has(said(tag, "id")) ? tag : ""));
        const made = [...used].map(([id, { name: shown, user, given: by }]) =>
          Object.entries({ displayName: shown, id, userId: user, providerId: by }).reduce((tag, [what, value]) => given(tag, what, value), like));
        const list = left.replace(/<\/(?:\w+:)?personList>/u, (close) => `${made.join("")}${close}`);
        if (list !== xml) changed.set(name, list);
      }
      return changed;
    },
  };

  const anew = (words) => (!had ? new Map() : ext === "docx" ? document(words) : ext === "xlsx" ? book.marked(words) : presentation(words));
  return {
    of,
    unsigned: of.then(() => unsigned),
    marked: async (now) => (parts[ext] ? (await of, anew(await wordsOf(now))) : new Map()),
    markedNow: (bytes) => (parts[ext] ? partsNow(bytes, wanted, anew) : bytes),
  };
}
