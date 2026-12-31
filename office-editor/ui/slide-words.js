// The words the presentations' engine has a caret in, of all it tells of a slide.

/** The shape `id` among those of a slide, in whatever group. */
export const shapeOf = (shapes, id) => shapes?.reduce((found, shape) => found ?? (shape.id === id ? shape : shapeOf(shape.children, id)), undefined);

/** The paragraphs of the text that is chosen in (`document.inspect`), each as its letters, by which the engine counts places; of the slide as it is (`slide.inspect`). */
export function wordsIn(slide, { shape, cell, notes }) {
  const one = notes ? null : shapeOf(slide.shapes, shape);
  const written = notes ? slide.notes : cell ? one.table.cells[cell[0]][cell[1]] : one.text;
  return (written ?? "").split("\n").map((line) => [...line]);
}
