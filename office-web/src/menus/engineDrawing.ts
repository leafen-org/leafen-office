// What an engine has drawn, read off its canvas: what it doesn't tell of is known by that alone — what of a chart is
// where (chartPressed/part.ts), where a sheet's tab is (tabName/tabAt.ts).
export type Rect = [x: number, y: number, width: number, height: number];

/** How long a drawing is waited for. */
const longest = 800;

/** What the canvas has at a place of it, within `left` to `bottom`, taken as it is drawn: what it has drawn is there to be read in that frame alone, after the engine's work in it. Null where nothing was drawn in time. */
export async function drawnAt(canvas: HTMLCanvasElement, [x, y, width, height]: Rect, [left, top, right, bottom]: Rect = [0, 0, canvas.width, canvas.height]): Promise<ImageData | null> {
  const paper = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true });
  const [from, above, to, under] = [Math.max(x, left), Math.max(y, top), Math.min(x + width, right), Math.min(y + height, bottom)];
  if (!paper || to <= from || under <= above) return null;
  const taken = () => new Promise<ImageData>((done) => {
    const watch = new ResizeObserver(() => {
      watch.disconnect();
      paper.drawImage(canvas, from, above, to - from, under - above, from - x, above - y, to - from, under - above);
      done(paper.getImageData(0, 0, width, height));
    });
    watch.observe(canvas);
  });
  let over = false;
  const waited = new Promise<null>((done) => setTimeout(() => ((over = true), done(null)), longest));
  const [column, row] = [Math.floor((from + to) / 2 - x), Math.floor((above + under) / 2 - y)];
  const tried = async () => {
    for (;;) {
      const image = await taken();
      if (over || image.data[(row * width + column) * 4 + 3]) return image;
    }
  };
  return Promise.race([tried(), waited]);
}
