// The Hangul studio scrolled to where the person had read on in the pages drawn while it came, which stand where its own do
// (hangulPlace.ts): the page says how far they are scrolled as the studio takes their place (hangulSeen.ts), and hears once
// it is scrolled so, or goes no further. Its pages are laid out as it opens the file: till then there is no room to.
(() => {
  if (window.parent === window) return;
  /** How many drawings that is waited for. */
  const most = 30;
  const frame = () => new Promise((done) => {
    requestAnimationFrame(done);
    setTimeout(done, 100);
  });
  window.addEventListener("message", async (event) => {
    const scrolled = event.source === window.parent ? event.data?.leafenSeen : null;
    if (!scrolled) return;
    event.stopImmediatePropagation();
    const { left, top } = scrolled;
    for (let times = 0; times < most; times += 1) {
      const pages = document.querySelector("#scroll-container");
      pages?.scrollTo(left, top);
      await frame();
      if (pages && Math.abs(pages.scrollTop - top) < 1 && Math.abs(pages.scrollLeft - left) < 1) break;
    }
    window.parent.postMessage({ leafenSeen: "there" }, "*");
  }, true);
})();
