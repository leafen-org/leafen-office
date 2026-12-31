// Which cell each block of text on the spreadsheet's PDF pages is of (pdf-blocks.js), and what the workbook says of it:
// its font, how it is aligned and broken into rows, its number. The engine clips each cell's text to the cell, at three
// quarters of a point to a pixel and the print's scale, so a block is found by its place: the engine says which columns
// and rows a page prints, its workbook as JSON how wide and high each is, and the page's own clip where they begin.
const PIXEL = 0.75, NEAR = 0.06;

/** Text with its white space taken out, as a cell's text and what the engine drew of it are compared: a row's end takes a space. */
const bare = (text) => text.replace(/\s+/gu, "");
const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u;

const columnNumber = (letters) => [...letters.toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** The JSON of a base64 answer of the engine's, of a large workbook tens of megabytes: read byte by byte, not through a function for each. */
function parsed({ base64 }) {
  const text = atob(base64), bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) bytes[at] = text.charCodeAt(at);
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * What the engine says of the PDF of `count` pages it made as `asked` (file.print): the sheet, columns and rows each
 * prints, its workbook, and how its region writes a number's point; null where its pages aren't these. Asked by its
 * reading calls alone, which leave the workbook as it is.
 */
export async function readBook(control, count, asked) {
  let pages = null;
  for (const given of asked ? [asked] : [{}, { sheets: "all" }]) {
    const preview = await control.request("file.printPreview", given);
    if (preview?.pages === count && preview.pageList?.length === count) (pages ??= preview.pageList);
  }
  if (!pages) return null;
  const [json, region] = [parsed(await control.request("file.saveBytes", { format: "json" })), await control.execute("app.region", {}).catch(() => null)];
  const printed = new Set(pages.map((page) => page.sheet)), sheets = new Map();
  json.sheets?.forEach((sheet, index) => {
    if (printed.has(sheet.name)) sheets.set(sheet.name, sheetOf(json, sheet, index));
  });
  return { pages, sheets, point: region?.decimal ?? "." };
}

/** A sheet of the workbook: how many pixels each column and row takes, the rows and columns printed on every page, its merged cells and those with something in them, by row. */
function sheetOf(json, sheet, index) {
  const sizes = (lines, usual) => (at) => (lines?.[at] ? (lines[at].hidden ? 0 : lines[at].size) : usual);
  const rich = new Map((json.rich_strings ?? []).flatMap(({ runs, cells }) => cells.filter(([own]) => own === index).map(([, { row, col }]) => [`${row}:${col}`, runs])));
  const rows = new Map();
  for (const band of Object.values(sheet.cells?.bands ?? {})) {
    for (const [row, line] of Object.entries(band?.rows ?? {})) {
      const cells = Object.entries(line ?? {}).filter(([, { value }]) => value && value.t !== "Empty" && value.v !== "")
        .map(([column, { value, style }]) => ({ row: Number(row), column: Number(column), value, style: json.styles.styles[style], runs: rich.get(`${row}:${column}`) ?? null }));
      if (cells.length) rows.set(Number(row), cells);
    }
  }
  // A merged cell's words are its first one's.
  const merged = [];
  for (const { start, end } of sheet.merges ?? []) {
    const cells = rows.get(start.row), at = cells?.findIndex(({ column }) => column === start.col) ?? -1;
    if (at >= 0) merged.push({ ...cells.splice(at, 1)[0], end });
  }
  return {
    wide: sizes(sheet.cols, sheet.default_col_width), high: sizes(sheet.rows, sheet.default_row_height), rows, merged,
    // Laid out from the right, or its formulas shown in place of what they give: not as this reads one.
    otherwise: Boolean(sheet.right_to_left || sheet.show_formulas),
    titleRows: sheet.print?.title_rows ?? null, titleColumns: sheet.print?.title_cols ?? null,
  };
}

/** Lines `first` to `last` printed one after another, those of `titles` before them where there are any: each shown one, and where each begins, in pixels. */
function printedLines([first, last], titles, sizeOf) {
  const lines = [], starts = [0];
  const add = (from, to) => {
    for (let at = from; at <= to; at += 1) if (sizeOf(at) > 0) (lines.push(at), starts.push(starts.at(-1) + sizeOf(at)));
  };
  if (titles) add(titles[0], titles[1]);
  add(first, last);
  return { lines, starts, whole: starts.at(-1), at: new Map(lines.map((line, index) => [line, index])) };
}

/** Where a line begins, in pixels from the first printed one, though it is on another page. */
function edgeOf({ lines, starts, at, whole }, sizeOf, line) {
  if (at.has(line)) return starts[at.get(line)];
  let edge = line < lines[0] ? 0 : whole;
  for (let one = line; one < lines[0]; one += 1) edge -= sizeOf(one);
  for (let one = lines.at(-1) + 1; one < line; one += 1) edge += sizeOf(one);
  return edge;
}

/** What `starts` has within NEAR of `place`, by halving; -1 where it has none. */
function found(starts, place, near) {
  let low = 0, high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= place + near) low = middle;
    else high = middle - 1;
  }
  return Math.abs(starts[low] - place) <= near ? low : -1;
}

/** How a cell's text stands in it: as its alignment says, or for one that says none by what it is. */
function kindOf({ style: { align }, value }) {
  if (align.h === "General") return value.t === "Number" ? "right" : value.t === "Text" ? "left" : "center";
  return { Right: "right", Center: "center", CenterContinuous: "center", Distributed: "center" }[align.h] ?? "left";
}

/**
 * The cells of a page's blocks (pdf-blocks.js textBlocks): of each block found its cell, with its box on the page
 * ([left, bottom, right, top], in points), the page's scale and how wide the cell is in pixels. A page whose sheet doesn't
 * fit the clip it is printed in, or whose cells hold other words than are drawn there, has none.
 */
export function cellsOf({ blocks, areas }, printed, sheet) {
  const cells = new Map(), columns = /^([A-Z]+):([A-Z]+)$/iu.exec(printed?.columns ?? ""), rows = /^(\d+):(\d+)$/u.exec(printed?.rows ?? "");
  if (!sheet || sheet.otherwise || !columns || !rows || !areas.length) return cells;
  const [left, bottom, right, top] = [0, 1, 2, 3].map((side) => areas.reduce((most, area) => (side < 2 ? Math.min(most, area[side]) : Math.max(most, area[side])), side < 2 ? Infinity : -Infinity));
  const across = [columnNumber(columns[1]), columnNumber(columns[2])], down = [Number(rows[1]) - 1, Number(rows[2]) - 1];
  // With the titles before them where the page is past them, and without.
  const ways = (span, titles, sizeOf) => [...(titles && titles[1] < span[0] ? [titles] : []), null].map((own) => printedLines(span, own, sizeOf));
  let fit = null;
  for (const x of ways(across, sheet.titleColumns, sheet.wide)) {
    for (const y of ways(down, sheet.titleRows, sheet.high)) {
      const scale = (right - left) / (x.whole * PIXEL);
      if (!fit && x.whole && y.whole && Math.abs(y.whole * PIXEL * scale - (top - bottom)) < 0.2 + 0.002 * (top - bottom)) fit = { x, y, unit: PIXEL * scale, scale };
    }
  }
  if (!fit) return cells;
  const { x, y, unit, scale } = fit;
  // Merged cells, which may begin or end on another page: each where it would be, by where what shows of it here starts.
  const spread = new Map();
  for (const cell of sheet.merged) {
    const [first, last] = [edgeOf(x, sheet.wide, cell.column), edgeOf(x, sheet.wide, cell.end.col + 1)], [head, foot] = [edgeOf(y, sheet.high, cell.row), edgeOf(y, sheet.high, cell.end.row + 1)];
    if (last <= 0 || first >= x.whole || foot <= 0 || head >= y.whole) continue;
    const box = [left + first * unit, top - foot * unit, left + last * unit, top - head * unit];
    const shown = [Math.max(box[0], left), Math.max(box[1], bottom), Math.min(box[2], right), Math.min(box[3], top)], key = Math.round(shown[0]);
    if (!spread.has(key)) spread.set(key, []);
    spread.get(key).push({ cell: { ...cell, box, width: last - first }, shown });
  }
  let others = 0;
  for (const block of blocks) {
    const at = Math.round(block.clip[0]), whole = [at - 1, at, at + 1].flatMap((key) => spread.get(key) ?? [])
      .filter(({ shown }) => shown.every((edge, side) => Math.abs(edge - block.clip[side]) <= NEAR)).map(({ cell }) => cell), own = [...whole];
    const row = y.lines[found(y.starts, (top - block.clip[3]) / unit, NEAR / unit)];
    for (const cell of whole.length ? [] : sheet.rows.get(row) ?? []) {
      const first = x.at.get(cell.column), under = y.at.get(row);
      if (first === undefined) continue;
      const box = [left + x.starts[first] * unit, top - y.starts[under + 1] * unit, left + x.starts[first + 1] * unit, block.clip[3]];
      const inside = box[0] >= block.clip[0] - NEAR && box[2] <= block.clip[2] + NEAR;
      // One centred across the empty cells after it stands in the middle of them all.
      if (cell.style.align.h === "CenterContinuous") [box[0], box[2]] = [block.clip[0], block.clip[2]];
      if (inside) own.push({ ...cell, box, width: x.starts[first + 1] - x.starts[first] });
    }
    const text = block.objects.flatMap(({ strings }) => strings.map((string) => string.text)).join("");
    if (own.length !== 1 || rightToLeft.test(text)) continue;
    const cell = { ...own[0], scale, kind: kindOf(own[0]) }, format = cell.style.num_fmt;
    if (cell.value.t === "Text" && cell.style.align.h !== "Fill" && (format === "General" || format === "@") && bare(cell.value.v) !== bare(text)) {
      others += 1;
      continue;
    }
    cells.set(block, cell);
  }
  return others > 2 + cells.size / 10 ? new Map() : cells;
}
