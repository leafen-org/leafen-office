// The engines read the screen's language and theme from the page's address as they start. It has them only that long:
// with them on, the page wasn't at the address its tab in the Leafen app has, nor at the one a link to the file names,
// and such a link pressed had the file asked to be left and read again instead of its tab come forward.

/** Puts them on the page's address; answers what takes them off again, the page's own address as it was. */
export function forEngine(lang: string, theme: string): () => void {
  const { search, hash } = window.location;
  const put = (rest: string) => window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest}`);
  const mine = `?${new URLSearchParams({ lang, theme })}`;
  put(mine);
  return () => {
    if (window.location.search === mine) put(`${search}${hash}`);
  };
}
