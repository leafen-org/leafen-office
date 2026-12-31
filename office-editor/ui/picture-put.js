// A picture pasted on a slide, or let go over it, stands in the slide's middle, as large as it is: three quarters of a
// point a pixel, and one larger than the slide as large as fits it. One after another on a slide, each stands a little to
// the right of the one before it and under it, so that both are seen, and never so far that its middle is off the slide.
// The engine leaves a tenth of the slide free around a large one, and puts each exactly over the last. A place of the
// slide's layout isn't filled so, chosen or not: that is for what the menus put in, and for one let go over the place itself.
const points = 0.75, apart = 12;
/** What the engine makes the largest, of the slide across and down: one that is smaller is as large as it is. */
const largest = 0.9;

/** The slide the last one was put on, and those put there one after another: how many steps aside each stands, by its ID. */
let row = { on: null, put: new Map() };

/**
 * Lets go of a place among the `shapes` that is chosen, or has the caret, one for a picture or for anything. The engine puts the next one there,
 * empty or not, and the picture in it — put in a moment before, and still chosen — was lost (office-web/src/menus/intoPlaces.ts,
 * for what its menus put in).
 */
async function letGoOfPlace(control, { shapes: chosen = [], text }, shapes) {
  if (!shapes.some(({ id, placeholder }) => placeholder && (chosen.includes(id) || text?.shape === id))) return;
  if (text) await control.execute("text.exit");
  await control.execute("edit.deselect");
}

/** How large it is on a slide of that size, from the picture itself; as the engine has it where that can't be read. */
async function fitting(file, box, [width, height]) {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return box;
  const [w, h] = [picture.width * points, picture.height * points], part = Math.min(1, width / w, height / h);
  picture.close();
  return { w: w * part, h: h * part };
}

/** Puts a picture on the slide shown, `file` as the engine is given it: one step to undo. */
export async function putPicture(control, { file, base64, name }) {
  const { selection, slides, slideSize } = await control.execute("document.inspect", {});
  const { shapes = [] } = await control.execute("slide.inspect", { index: selection.slide });
  await letGoOfPlace(control, selection, shapes);
  const on = slides[selection.slide]?.id, [width, height] = slideSize;
  if (row.on !== on) row = { on, put: new Map() };
  // After the last that is there still: of one undone, or taken away since, the next doesn't stand aside.
  const { put } = row, next = ([...put].findLast(([one]) => shapes.some(({ id }) => id === one))?.[1] ?? -1) + 1;
  const before = next * apart < Math.min(width, height) / 2 ? next : 0;
  await control.steps.does(async () => {
    const { id } = await control.execute("insert.picture", { data: base64, name }), { box } = await control.execute("shape.inspect", { id });
    // The last of them, one undone before by this ID or not.
    put.delete(id);
    put.set(id, before);
    const large = box.w > width * largest - 1 || box.h > height * largest - 1;
    if (!large && !before) return 1;
    const { w, h } = large ? await fitting(file, box, slideSize) : box;
    await control.execute("shape.setBounds", { ids: [id], x: (width - w) / 2 + before * apart, y: (height - h) / 2 + before * apart, w, h });
    return 2;
  }, { slide: selection.slide });
}
