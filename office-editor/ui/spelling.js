// The word processor's spelling, which here is of English alone. It takes an English word and what a Korean, Japanese or
// Chinese sentence puts right after it, without a space, for one word, and says each is spelled wrong: "timeout은",
// "iPhone과", in nearly every line of a document in such a language with English in it. Those whose English is right are
// taken for known words, as those the person adds to the dictionary are, for as long as the file is open: the browser
// doesn't keep them (they are the document's words). And once it has gone through a document with words it can't check it
// says that all is checked: the page is told that it isn't (control.refuses, as of what the spreadsheet refuses).

/** The letters an English word has after it without a space. */
const joined = /[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー]+/u;
const latin = /\p{Script=Latin}/u;
/** Words in other letters: more than one together, as a π or a Δ alone is a sign. */
const others = /(?:(?!\p{Script=Latin}|\p{Script=Common}|\p{Script=Inherited})\p{L}){2}/u;
/** A word as compared: naïve with naive, e-mail with email. */
const plain = (word) => word.normalize("NFD").replace(/[\p{M}'’-]/gu, "").toLowerCase();

/** What a word may have more in another of its forms, which the engine offers for one with an ending of two letters. */
const forms = /^(?:e?[sd]|e?rs?|ing|l?y)?$/u;
const formOf = (part, one) => one.startsWith(part) && forms.test(one.slice(part.length)) && !(part.endsWith("s") && one === `${part}s`);

/**
 * Of the engine's `issues` with a document, the words whose English is right, `known` being the dictionary's own words.
 * It is where the engine offers it, or a form of it, as what the word may be, and isn't wrong alone elsewhere. To one
 * with a long ending the engine offers nothing, and nothing says it is wrong.
 */
export function rightWithEndings(issues, known = []) {
  const spelled = issues.filter(({ kind }) => kind === "spelling"), own = new Set(known.map(plain));
  const wrong = new Set(spelled.filter(({ text }) => !joined.test(text)).map(({ text }) => plain(text)));
  const right = (part, offered) => part.length < 2 || own.has(part)
    || (!wrong.has(part) && (!offered.length || offered.some((one) => formOf(part, plain(one)))));
  const words = spelled.filter(({ text, suggestions }) => joined.test(text) && text.split(joined).map(plain).filter(Boolean).every((part) => right(part, suggestions ?? [])));
  return [...new Set(words.map(({ text }) => text))];
}

/** The engine's settings, as it keeps them in the browser, without `words` in its dictionary, which has each in small letters. */
export const withoutWords = (settings, words) => settings.replace(/^dictionary = \[(.*)\]$/mu, (line, listed) =>
  `dictionary = [${(listed.match(/"(?:[^"\\]|\\.)*"|'[^']*'/gu) ?? []).filter((one) => !words.has(one.slice(1, -1).toLowerCase())).join(", ")}]`);

/** The words taken for known, which the browser isn't to keep with the engine's settings. */
const taken = new Set();
function notKept() {
  if (taken.size || !globalThis.Storage) return;
  const { setItem } = Storage.prototype;
  Storage.prototype.setItem = function (key, value) {
    return setItem.call(this, key, String(key).startsWith("wordcraft/config.toml") ? withoutWords(String(value), taken) : value);
  };
}

/** The most the engine tells at once. */
const most = 500;
/** How long after a word is written it is looked at, and how long the keys rest where looking takes the engine long. */
const soon = 150, rest = 5_000, long = 250;

/** Has the engine of `control` take the English words with an ending as they are, from the file's opening (control.fileOpened) and as they are written. */
export function keepEndings(control) {
  let looking = false, again = false, timer = 0, took = 0;
  const later = (wait) => {
    clearTimeout(timer);
    timer = setTimeout(look, took > long ? Math.max(wait, rest) : wait);
  };
  async function look() {
    timer = 0;
    if (looking) return void (again = true);
    looking = true;
    try {
      const began = performance.now();
      const issues = await control.execute("review.issues");
      took = performance.now() - began;
      if (issues.some(({ kind, text }) => kind === "spelling" && joined.test(text))) {
        const words = rightWithEndings(issues, (await control.uiInspect()).ui?.dictionary);
        if (words.length) {
          notKept();
          for (const word of words) taken.add(word.toLowerCase());
          await control.execute("file.options", { addWords: words });
          // There may be more than it told.
          again ||= issues.length >= most;
        }
      }
    } catch {
      // A question it doesn't answer leaves the words as it has them.
    }
    looking = false;
    if (!again) return;
    again = false;
    later(soon);
  }
  control.fileOpened = async () => {
    const { text = "" } = (await control.execute("document.text").catch(() => null)) ?? {};
    if (latin.test(text) && joined.test(text)) later(soon);
  };
  // The letters since the last space: a word of both is looked at as it ends, or as the keys rest in it.
  let written = "";
  const wrote = (words, composing) => {
    written = `${written}${words}`.slice(-200);
    const both = latin.test(written) && joined.test(written), ended = /[^\p{L}\p{M}\p{N}'’-]$/u.test(written);
    if (ended) written = "";
    if (both && !composing) later(soon);
    // Looking takes the engine a while: not among the keys.
    else if (timer && took > long) later(rest);
  };
  window.addEventListener("input", ({ data, isComposing }) => data && wrote(data, isComposing), true);
  window.addEventListener("compositionend", () => wrote("", false), true);
  window.addEventListener("paste", ({ clipboardData }) => wrote(`${clipboardData?.getData("text/plain") ?? ""}\n`, false), true);
  window.addEventListener("keydown", ({ key }) => key === "Enter" && wrote("\n", false), true);
}

/**
 * Has `control` tell of a check that ended where words were left out of it, in letters or a language the engine has no
 * dictionary of: `control.refuses(told)` calls `told("unchecked")`, and answers what stops it.
 */
export function tellUnchecked(control) {
  const heard = new Set();
  let stop = null, ended = false, at = -Infinity;
  const say = async () => {
    if (performance.now() - at < 1_000) return;
    at = performance.now();
    const [read, packs] = await Promise.all([control.execute("document.text"), control.execute("proof.packs")]).catch(() => []);
    const text = read?.text ?? "";
    const none = others.test(text) || (latin.test(text) && packs?.languages?.some(({ proofing }) => proofing === "not_available"));
    if (none) for (const told of [...heard]) told("unchecked");
  };
  const look = ({ proofing }) => {
    const now = proofing?.issue?.done === true;
    if (now && !ended) void say();
    ended = now;
  };
  // The page's own command ends one with nothing of the engine's shown.
  const { execute } = control;
  control.execute = function (command, ...rest) {
    const answer = execute.call(this, command, ...rest);
    if (heard.size && command === "review.spelling") void Promise.resolve(answer).then((found) => found?.done && say(), () => undefined);
    return answer;
  };
  control.refuses = (told) => {
    heard.add(told);
    stop ??= control.shows(look);
    return () => {
      heard.delete(told);
      if (heard.size) return;
      stop?.();
      stop = null;
    };
  };
}
