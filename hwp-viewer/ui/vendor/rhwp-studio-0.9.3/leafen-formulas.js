// A script of rhwp-studio's page in the Hangul Documents app (the build puts it
// there as leafen-formulas.js, after the bridge). rhwp writes a formula's
// letters, digits and signs in Hancom's own formula fonts, by the private code
// points those have them at, and the studio, which has neither font, drew each
// in a Korean text font instead: a box. Here they are drawn with Leafen's
// formula font (formula-font/), Latin Modern Math answering at those code
// points too, which comes the first time a formula is drawn or the formula
// window opens; and a page's drawing that goes to print as a picture, which
// takes no font of the page's, has it put in (window.leafenFormulas). rhwp
// writes so only the letters it is told a font here has, and slants a text
// font's for the rest, a little out of their places: each document is told.
(() => {
  const names = ["HyhwpEQ", "HancomEQN", "RHWP Hancom Legacy Equation", "Latin Modern Math"];
  // The engine's word for a font starting with one of them, whatever it names after it.
  const formula = new RegExp(`^(?:(?:italic|bold) )*[\\d.]+px ['"]?(?:${names.join("|")})\\b`, "iu");
  const written = new RegExp(`font-family="[^"]*\\b(?:${names.join("|")})\\b`, "iu");
  const hancoms = names.slice(0, 2), asked = new RegExp(`px ['"]?(?:${hancoms.join("|")})\\b`, "iu");
  const own = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
  const fetched = window.fetch;
  let coming = null, over = false, carried = "", letters = null, telling = false;
  const told = new WeakSet();
  const file = async (name) => {
    const answer = await window.fetch(`./fonts/${name}`);
    if (!answer.ok) throw new Error(`the formula font didn't come (${answer.status})`);
    return answer.arrayBuffer();
  };
  /** Tells the document there is now which of Hancom's letters the font has; false where it knows. */
  const tell = () => {
    const doc = window.leafenServices?.()?.wasm?.doc;
    if (!doc || !letters || told.has(doc)) return false;
    told.add(doc);
    for (const name of hancoms) doc.registerTextFontGlyphCoverage(name, letters, 0);
    return true;
  };
  // The studio draws its pages again as a font comes.
  const again = () => document.fonts.dispatchEvent(new Event("loadingdone"));
  const come = () => (coming ??= (async () => {
    const [bytes, those] = await Promise.all([file("LeafenFormula.woff2"), file("LeafenFormula-letters.otf")]);
    const loaded = await Promise.all(names.map((name) => new FontFace(name, bytes.slice(0)).load()));
    for (const face of loaded) document.fonts.add(face);
    letters = new Uint8Array(those);
    const written = Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join("");
    carried = `<style>@font-face{font-family:"Leafen Formula";src:url(data:font/woff2;base64,${btoa(written)}) format("woff2")}</style>`;
  })().catch(() => undefined).then(() => {
    over = true;
    tell();
    again();
  }));
  // The studio has its own way with the fonts a canvas is told, put in just before it asks for its engine: this goes before it.
  let taken = false;
  const take = () => {
    if (taken) return;
    taken = true;
    const studio = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
    Object.defineProperty(CanvasRenderingContext2D.prototype, "font", {
      ...studio,
      set(value) {
        if (!formula.test(value) || (over && !carried)) return void studio.set.call(this, value);
        void come();
        // A page is being drawn by the engine, which takes nothing till it is done.
        if (over && !telling && asked.test(value)) {
          telling = true;
          queueMicrotask(() => {
            telling = false;
            if (tell()) again();
          });
        }
        // Nothing is seen of the letters till their font is there, a moment later.
        own.set.call(this, over ? value : value.replace(/[\d.]+px/u, "0px"));
      },
    });
  };
  window.fetch = (input, options) => {
    if (String(input?.url ?? input).split(/[?#]/, 1)[0].endsWith(".wasm")) take();
    return fetched.call(window, input, options);
  };
  const watch = () => new MutationObserver(() => {
    if (!coming && document.querySelector(".eq-dialog")) void come();
  }).observe(document.body, { childList: true });
  if (document.body) watch();
  else document.addEventListener("DOMContentLoaded", watch, { once: true });
  window.leafenFormulas = {
    /** A page's drawing with the font in it, once and by its own name, where it writes a formula. */
    async carried(svg) {
      if (!written.test(svg)) return svg;
      await come();
      if (!carried) return svg;
      const named = new RegExp(names.join("|"), "giu");
      return svg.replace(/font-family="[^"]*"/gu, (family) => family.replace(named, "Leafen Formula")).replace(/<svg\b[^>]*>/u, (start) => start + carried);
    },
  };
})();
