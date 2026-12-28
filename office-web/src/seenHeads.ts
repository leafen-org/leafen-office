// The columns' letters and the rows' numbers of a sheet that is seen as pictures (seen.ts): in the picture they are dark, as
// the drive's preview, dark itself, has them. A sheet read in the office has them as light as its page: here they are drawn so
// over the picture's own, which show again once the page is dark (styles.css).

/** How much of a sheet's pages its heads take, in pixels at its own size. */
export type Heads = { width: number; height: number };

// check-colors: data — the picture's own heads (sheetPages.ts): their ground, lines and ink, and how light each is to be instead.
const GROUND = 52, LINE = 113, INK = 227;
const light = (dark: number) => Math.max(31, Math.min(255, dark <= LINE ? 255 - ((dark - GROUND) / (LINE - GROUND)) * 24 : 231 - ((dark - LINE) / (INK - LINE)) * 200));

/** Draws a page's heads light over it: the numbers beside its rows and, on a sheet's first page, the letters over them. `wide` is the page's width at its own size. */
export function lightHeads(page: HTMLElement, picture: HTMLCanvasElement, wide: number, heads: Heads, first: boolean): void {
  const from = picture.getContext("2d");
  if (!from) return;
  const ratio = picture.width / wide;
  const top = first ? Math.min(picture.height, Math.round(heads.height * ratio)) : 0;
  const parts = [
    ...(first ? [{ name: "letters", y: 0, width: picture.width, height: top }] : []),
    { name: "numbers", y: top, width: Math.min(picture.width, Math.round(heads.width * ratio)), height: picture.height - top },
  ];
  for (const old of page.querySelectorAll(".seen-head")) old.remove();
  for (const { name, y, width, height } of parts) {
    if (width < 1 || height < 1) continue;
    const pixels = from.getImageData(0, y, width, height);
    for (let at = 0; at < pixels.data.length; at += 4) pixels.data[at] = pixels.data[at + 1] = pixels.data[at + 2] = light(pixels.data[at]);
    const band = document.createElement("canvas");
    band.className = `seen-head ${name}`;
    [band.width, band.height] = [width, height];
    band.style.inset = `${(y / picture.height) * 100}% auto auto 0`;
    band.style.width = `${(width / picture.width) * 100}%`;
    band.style.height = `${(height / picture.height) * 100}%`;
    band.getContext("2d")?.putImageData(pixels, 0, 0);
    page.append(band);
  }
}
