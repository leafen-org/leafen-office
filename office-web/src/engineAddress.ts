// The engines read the screen's language and theme from the page's address as they start, and the spreadsheet the
// person's name, which its package puts there (engine-fit.js nameInAddress). It has them only that long: with them on, the
// page wasn't at the address its tab in the Leafen app has, nor at the one a link to the file names, and such a link
// pressed had the file asked to be left and read again instead of its tab come forward.
//
// The page's own address is kept meanwhile, and put back once no engine is starting any more: a file opened anew as it
// opens starts a second beside the first. A page read again before then is at the engine's address, and is put back at
// its own first of all. That is kept for the tab, not in the browser's history: a page read again right as its address
// changes has the new one, and nothing of what was said with it.
const keptAs = `leafen:office:own-address:${window.location.pathname}`;
const put = (rest: string) => window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest}`);

/** Keeps the page's own address for the tab, or with null lets go of it; the one kept, null for none. */
function kept(own?: string | null): string | null {
  try {
    if (own != null) sessionStorage.setItem(keptAs, own);
    const had = sessionStorage.getItem(keptAs);
    if (own === null && had !== null) sessionStorage.removeItem(keptAs);
    return had;
  } catch {
    return own ?? null;
  }
}

/** An address without an engine's words, where it has them: no address of an editor's own has a word called so. */
function withoutEngines(): string | null {
  const { search, hash } = window.location, words = new URLSearchParams(search);
  if (!(words.has("lang") && words.has("theme"))) return null;
  for (const engines of ["lang", "theme", "author"]) words.delete(engines);
  return `${words.size ? `?${words}` : ""}${hash}`;
}
if (/\/d\/[^/]+\/edit$/u.test(window.location.pathname)) {
  // One left so by an earlier version, or copied from there, has nothing kept of it.
  const own = kept(null), rest = withoutEngines();
  if (rest !== null) put(own ?? rest);
}

/** The page's own address while engines are starting in it, and how many are. */
let own = "", starting = 0;

/** Puts them on the page's address; answers what takes them off again, the page's own address as it was. */
export function forEngine(lang: string, theme: string): () => void {
  if (!starting) kept((own = `${window.location.search}${window.location.hash}`));
  starting += 1;
  put(`?${new URLSearchParams({ lang, theme })}`);
  return () => {
    starting -= 1;
    if (starting) return;
    put(own);
    kept(null);
  };
}
