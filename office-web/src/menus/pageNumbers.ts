// The page numbers a document's four tiles put in (wordPages.ts): at the head or the foot of its pages, on all of them
// or from the second on. The engine puts a number in the header the page with the caret shows, and once "different first
// page" is on, the first page shows one of its own: asked in that order with the caret on the first page, as it is where
// writing begins, the number came on that page alone. So the first page's own is off while the number is put in, and what
// each page shows is looked at after.
import { aside, END, together, type Call, type Control } from "../engineCalls";
import { quietly, type Do } from "./types";

type Side = "header" | "footer";
type Shown = Record<"default" | "first" | "even", number | null>;
type Section = { props: { titlePage?: boolean; headers: Shown; footers: Shown } };
type Part = { id: number; text?: string; fields?: { code: string; result?: string }[] };
type Page = { section: number } & Partial<Record<Side, number | null>>;
type Pos = { story: { part: number }; path: number[]; off: number };
type Story = { part?: number } | "body";

const isNumber = (code = "") => /^\s*PAGE\b/iu.test(code);
/** A field stands in its paragraph as one letter, three bytes long as the engine counts. */
const fieldLength = 3;

/** What there is of headers and footers: the document's sections, the parts themselves, and those each page shows. */
async function headsOf(engine: Control) {
  const [told, layout] = (await together(engine, [["document.inspect"], ["document.layout"]])) as [{ sections: Section[]; parts?: Part[] }, { pages: Page[]; caret?: { page: number } | null }];
  const partOf = (id: number | null | undefined) => told.parts?.find((part) => part.id === id);
  return {
    pages: layout.pages, caretPage: layout.caret?.page ?? 0, first: told.sections[0].props,
    /** Whether a section's first page has headers of its own. */
    ownFirst: (section: number) => Boolean(told.sections[section]?.props.titlePage),
    numbered: (id: number | null | undefined) => Boolean(partOf(id)?.fields?.some(({ code }) => isNumber(code))),
    /** Whether a part has words, and not only the page's number. */
    worded: (id: number | null | undefined) => {
      const { text = "", fields = [] } = partOf(id) ?? {};
      return fields.filter(({ code }) => isNumber(code)).reduce((words, { result = "" }) => words.replace(result, ""), text).trim() !== "";
    },
  };
}

/** Takes the page's number out of a header or footer, with the paragraph it is all of under another: its other words stay. */
async function withoutNumber(control: Control, engine: Control, part: number): Promise<void> {
  const story = { part };
  const [[, , told] = []] = await aside(engine, [[["caret.set", { pos: { story, path: [0], off: 0 } }], ["select.all"], ["fields.selected"]]]);
  const found = ((told ?? []) as { pos: Pos; instr?: string }[]).filter(({ instr }) => isNumber(instr)).map(({ pos }) => pos);
  const reads = (await together(engine, found.map(({ path }): Call => ["document.paragraph", { story, path }]))) as { paragraph?: { text?: string } }[];
  // The last first: one taken out moves those after it.
  await aside(control, found.map((pos, n): Call[] => {
    const { path: [at, ...within], off } = pos, all = new TextEncoder().encode(reads[n]?.paragraph?.text ?? "").length === fieldLength;
    const from = all && at > 0 && !within.length ? { story, path: [at - 1], off: END } : pos;
    return [["select.range", { anchor: from, focus: { ...pos, off: off + fieldLength } }], ["text.delete"]];
  }).reverse());
}

/** Puts the page's number at the head or foot of the pages, at the right: on all, or from the second on. */
export const numbered = (side: Side, second: boolean): Do => async (doing) => {
  const control: Control = { execute: doing.run, still: doing.still }, engine: Control = { execute: quietly(doing), still: doing.still };
  const put: Call = ["insert.pageNumber", { position: side === "header" ? "top" : "bottom", align: "right" }], turn: Call = ["layout.differentFirstPage"];
  const was = await headsOf(engine), { titlePage = false, headers, footers } = was.first, here = { header: headers, footer: footers }[side];
  // The first page's own stays off its number, or keeps the words it has.
  const own = second || (titlePage && (was.worded(headers.first) || was.worded(footers.first)));
  const without = !was.numbered(here.default), off = titlePage && (without || !own);
  const first = [...(off ? [turn] : []), ...(without ? [put] : []), ...(own && (off || !titlePage) ? [turn] : [])];
  const { focus } = (await engine.execute("document.selection")) as { focus: { story: Story } };
  // From the caret where that is on an odd page of the first section, whose header is the one for all.
  const at = was.pages[was.caretPage], there = focus.story === "body" && at?.section === 0 && (was.caretPage % 2 === 0 || (here.default !== null && at[side] === here.default));
  if (first.length) await (there ? together(control, first) : aside(control, [[["edit.goto", { page: 1 }], ...first]]));
  if (second && was.numbered(here.first)) await withoutNumber(control, engine, here.first!);
  // Those of the other pages that are others, a later section's or the even pages', each by the first page that shows it.
  for (let last = -1, more = true; more; ) {
    const now = await headsOf(engine);
    const next = now.pages.findIndex((page, n) => {
      const opens = page.section !== now.pages[n - 1]?.section && now.ownFirst(page.section);
      return !(second && (n === 0 || opens)) && !now.numbered(page[side]);
    });
    // Where the engine puts none in, it is asked no more.
    more = next > last;
    if (more) await aside(control, [[["edit.goto", { page: next + 1 }], put]]);
    last = next;
  }
  // Someone writing in a header no page shows any more goes on in the page.
  const part = focus.story === "body" ? undefined : focus.story.part, now = await headsOf(engine);
  const shows = ({ pages }: typeof was) => pages.some((page) => page.header === part || page.footer === part);
  if (part !== undefined && shows(was) && !shows(now)) await doing.run("edit.goto", { page: was.caretPage + 1 });
};
