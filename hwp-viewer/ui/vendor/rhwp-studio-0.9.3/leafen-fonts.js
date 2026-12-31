// A script of rhwp-studio's page (the build puts it there as leafen-fonts.js, after the bridge): the faces its letters are
// drawn with.
//
// The studio has one file for each font's name, the plain one, and takes the ones a file names as it opens it. So bold
// words were the plain letters drawn over by the browser, thinner than the same words read or printed; and a font chosen
// in a file that had none of it was drawn in the computer's own till the file was opened again. The bold files lie beside
// the plain ones: here each comes the first time letters are drawn bold in its font, and the plain one of a font chosen
// later the first time it is drawn, and the studio draws its pages again with them. A file with no bold words asks for no more
// than it did, and a font the computer has is left to it, as the studio leaves it.
(() => {
  if (window.parent === window) return;
  // The studio's own list, by file: the plain one, the bold one if there is one, and the fonts drawn with them.
  const files = [
    ["Pretendard-Regular", "Pretendard-Bold", ["맑은 고딕", "Malgun Gothic", "Pretendard"]],
    ["NotoSansKR-Regular", "NotoSansKR-Bold", ["Noto Sans KR", "HY그래픽", "HYGraphic-Medium", "HY그래픽M", "HY중고딕", "한양중고딕"]],
    ["NotoSerifKR-Regular", "NotoSerifKR-Bold", ["Noto Serif KR", "바탕", "바탕체", "HY신명조", "Palatino Linotype"]],
    ["NanumGothic-Regular", "NanumGothic-Bold", ["나눔고딕", "NanumGothic"]],
    ["NanumMyeongjo-Regular", "NanumMyeongjo-Bold", ["나눔명조"]],
    ["NotoSansKR-ExtraLight", "", ["돋움", "돋움체", "굴림", "새굴림", "Haansoft Dotum"]],
    ["GowunBatang-Regular", "", ["궁서", "궁서체", "새궁서", "고운바탕"]],
    ["GowunDodum-Regular", "", ["고운돋움"]],
  ];
  const known = new Map(files.flatMap(([plain, bold, names]) => names.map((name) => [name, { plain, bold }])));
  const own = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
  const bare = (family) => family.trim().replace(/^(["'])(.*)\1$/u, "$2");
  const here = (name) => [...document.fonts].some((face) => bare(face.family) === name && face.status === "loaded");

  // Whether the computer has a font: letters asked for in it, and in what stands in for it, are as wide only without it.
  const measured = new Map();
  let ruler = null;
  const installed = (name) => {
    if (measured.has(name)) return measured.get(name);
    ruler ??= document.createElement("canvas").getContext("2d");
    const wide = (families) => {
      own.set.call(ruler, `72px ${families}`);
      return ruler.measureText("mmmmmmmmmwwwwwwwWMWMWM한글글꼴측정0123456789").width;
    };
    const has = ["monospace", "serif", "sans-serif"].some((other) => wide(`"${name}", ${other}`) !== wide(other));
    measured.set(name, has);
    return has;
  };

  const asked = new Set();
  const came = [];
  let coming = 0;
  const come = (name, file, weight) => {
    const face = `${name} ${weight}`;
    if (!file || asked.has(face)) return;
    asked.add(face);
    coming += 1;
    void (async () => {
      const answer = await window.fetch(`./fonts/${file}.woff2`);
      if (!answer.ok) throw new Error(`a font didn't come (${answer.status})`);
      came.push(await new FontFace(name, await answer.arrayBuffer(), { weight }).load());
    })().catch(() => undefined).then(() => {
      // Those asked for together are put in together, so the pages are drawn again once.
      if ((coming -= 1) || !came.length) return;
      for (const one of came.splice(0)) document.fonts.add(one);
      // The studio draws its pages again as a font comes.
      document.fonts.dispatchEvent(new Event("loadingdone"));
    });
  };

  const seen = new Set();
  const see = (font) => {
    const [, how, families] = /^(.*?)[\d.]+px\s+(.+)$/u.exec(font) ?? [];
    if (!families) return;
    const bold = /\b(?:bold|[6-9]00)\b/u.test(how);
    // The engine's own names for what it draws with stand before the file's.
    const names = families.split(",").map(bare).filter((name) => !name.startsWith("__rhwp"));
    const key = `${bold} ${names.join()}`;
    if (seen.has(key)) return;
    seen.add(key);
    for (const [at, name] of names.entries()) {
      const file = known.get(name);
      if (!here(name)) {
        if (installed(name)) return;
        // The font the letters are in, chosen since the file was opened; what only stands in for one isn't asked for.
        if (at || !file) continue;
        come(name, file.plain, "400");
      }
      if (bold && file) come(name, file.bold, "700");
      return;
    }
  };
  // The studio puts its own way with a canvas's fonts over this one: what comes here is what the letters are drawn with.
  Object.defineProperty(CanvasRenderingContext2D.prototype, "font", {
    ...own,
    set(value) {
      if (!seen.has(value)) {
        seen.add(value);
        see(String(value));
      }
      own.set.call(this, value);
    },
  });
})();
