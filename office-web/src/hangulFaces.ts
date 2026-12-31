// The faces a Hangul file's letters are drawn in where it is read. The editor draws the common Korean fonts a computer
// hasn't in open ones like them, of the Hangul Documents app's package (hwp-viewer/studio-fonts.js, and the studio's own
// list); a page read had none of them, and a file in 나눔명조 read in whatever the computer has for a serif. So a page drawn
// here asks for the ones its letters are in, as they are drawn, and is drawn again as they come: it is seen as soon as
// before. A font the computer has is left to it, as the editor leaves it.
//
// They go by names of their own here, put before the file's: "맑은 고딕" is a font of the screen round the page too.
import { readEngineFile } from "@leafen/shared-web/engineFiles";

/** A face: its file, or "" for a font of the computer's, and what it goes by here. */
type Face = { file: string; family: string; weight: "400" | "700" };
/** By file: the plain one, the bold one if there is one, and the fonts the editor draws with them. */
const files: [plain: string, bold: string, fonts: string[]][] = [
  ["Pretendard-Regular", "Pretendard-Bold", ["맑은 고딕", "Malgun Gothic", "Pretendard"]],
  ["NotoSansKR-Regular", "NotoSansKR-Bold", ["Noto Sans KR", "HY그래픽", "HYGraphic-Medium", "HY그래픽M", "HY중고딕", "한양중고딕"]],
  ["NotoSansKR-Bold", "", ["HY헤드라인M", "HYHeadLine M", "HYHeadLine Medium", "HY견고딕", "HYGothic-Extra", "양재튼튼체B"]],
  ["NotoSansKR-ExtraLight", "", ["돋움", "돋움체", "굴림", "Haansoft Dotum", "Noto Sans KR ExtraLight"]],
  ["NotoSerifKR-Regular", "NotoSerifKR-Bold", ["Noto Serif KR", "바탕", "바탕체", "HY신명조", "Palatino Linotype"]],
  ["NotoSerifKR-Bold", "", ["HY견명조", "HYMyeongJo-Extra"]],
  ["NanumGothic-Regular", "NanumGothic-Bold", ["나눔고딕", "NanumGothic"]],
  ["NanumMyeongjo-Regular", "NanumMyeongjo-Bold", ["나눔명조", "NanumMyeongjo"]],
  ["GowunBatang-Regular", "", ["고운바탕", "궁서", "궁서체", "새궁서"]],
  ["GowunDodum-Regular", "", ["고운돋움"]],
];
const known = new Map(files.flatMap(([plain, bold, fonts]) => fonts.map((font) => [font, { plain, bold }] as const)));
/** Older fonts the editor asks for by another's name. */
const others = new Map(([
  ["HY신명조", ["휴먼명조", "신명 신명조", "신명 태명조", "한양신명조"]], ["HY중고딕", ["신명 중고딕"]], ["돋움", ["휴먼고딕", "휴먼옛체", "태 나무", "고딕"]],
  ["굴림", ["Gulim", "한양그래픽"]], ["궁서", ["한양궁서"]], ["Malgun Gothic", ["Dotum", "한컴 말랑말랑 Regular"]],
] as [string, string[]][]).flatMap(([as, fonts]) => fonts.map((font) => [font, as] as const)));
// Any other font without strokes at its letters' ends it draws as this one, but for these.
const plainest = "Malgun Gothic";
const left = new Set(["함초롬돋움", "한컴돋움", "새돋움", "신명 견고딕", "Tahoma", "KoPub돋움체 Light", "Segoe UI", "Helvetica", "Pretendard Light", "Pretendard Medium", "SimSun", "MS Gothic"]);
/** Those of them that stand in for a font there is no other for, where the file has them. */
const standIns = new Set([plainest, "Noto Sans KR", "Noto Serif KR", "Pretendard"]);
/** The letters of old Hangul, which the engine asks for by this name before any other. */
const oldHangul = "RHWP Old Hangul";

const ruler = document.createElement("canvas").getContext("2d")!;
const measured = new Map<string, boolean>();
/** Whether the computer has a font: letters asked for in it, and in what stands in for it, are as wide only without it. */
function installed(font: string): boolean {
  const had = measured.get(font);
  if (had !== undefined) return had;
  const wide = (families: string) => {
    ruler.font = `72px ${families}`;
    return ruler.measureText("mmmmmmmmmwwwwwwwWMWMWM한글글꼴측정0123456789").width;
  };
  const has = ["monospace", "serif", "sans-serif"].some((other) => wide(`"${font}", ${other}`) !== wide(other));
  measured.set(font, has);
  return has;
}

const bare = (font: string) => font.trim().replace(/^(["'])(.*)\1$/u, "$2");
/** The fonts of a list the file is of, those the engine draws with by names of its own left out. */
const ofFile = (list: string) => list.replace(/&(?:apos|quot);/gu, "'").split(",").map(bare).filter((font) => !font.startsWith("__rhwp"));
/**
 * The same list without a font the engine asks for in place of any with strokes and the editor doesn't: on a computer that
 * has it, as many a Mac does, a file in 함초롬바탕 was read in 나눔명조 and edited in the Mac's own.
 */
const beyond = "Nanum Myeongjo", asked = new RegExp(`,\\s*(?:["']|&\\w+;)?${beyond}(?:["']|&\\w+;)?(?=\\s*,)`, "u");
const asEdited = (list: string) => (ofFile(list).find((font) => font !== oldHangul) === beyond ? list : list.replace(asked, ""));
/** The fonts the editor has for a file: those it names, used or not, and those found as it is drawn. */
type Had = Set<string>;
/**
 * The faces a list of fonts, as the engine writes one, is drawn in here, the plain one first, so that bold letters are
 * there before the bold one is: the first of them that is here, as the editor would have it.
 */
function facesFor(list: string, bold: boolean, had: Had): Face[] {
  // The engine's own names for what it draws with stand before the file's.
  const fonts = ofFile(list);
  const old: Face[] = fonts[0] === oldHangul ? [{ file: "RHWPOldHangul-Regular", family: oldHangul, weight: "400" }] : [];
  const [first, ...rest] = fonts.slice(old.length);
  if (!first || installed(first)) return old;
  const as = known.has(first) ? first : (others.get(first) ?? (rest[0] === plainest && !left.has(first) ? plainest : ""));
  if (as && installed(as)) return [...old, { file: "", family: as, weight: "400" }];
  const stands = (one: string) => standIns.has(one) && had.has(one);
  const font = as || (rest.some(stands) && rest.find((one) => stands(one) || installed(one))) || "";
  const face = known.get(font);
  if (!face || (!as && !stands(font))) return old;
  had.add(font);
  const family = `Leafen ${face.plain}`;
  return [...old, { file: face.plain, family, weight: "400" }, ...(bold && face.bold ? [{ file: face.bold, family, weight: "700" } as const] : [])];
}
const oldFirst = new RegExp(`^(?:\\s*(?:["']|&\\w+;)${oldHangul}(?:["']|&\\w+;)\\s*,)?`, "u");
/** The same list with the face its letters are in before the file's font, and after that of old Hangul, which has letters no other draws whole. */
function lead(faces: Face[], list: string, quote: string): string {
  const face = faces.find(({ family }) => family !== oldHangul);
  return face ? list.replace(oldFirst, (old) => `${old}${quote}${face.family}${quote},`) : list;
}

let folder = "";
/** Where the faces are, by the app's package a Hangul file is read with. */
export const facesAt = (at: string) => void (folder = at);

const bytes = new Map<string, Promise<ArrayBuffer>>();
/** A face's file, once; asked for anew after it failed. */
function fileOf(name: string): Promise<ArrayBuffer> {
  const had = bytes.get(name);
  if (had) return had;
  const coming = readEngineFile(`${folder}${name}.woff2`).then((answer) => {
    if (!answer.ok) throw new Error(`a font didn't come (${answer.status})`);
    return answer.arrayBuffer();
  });
  bytes.set(name, coming);
  void coming.catch(() => bytes.delete(name));
  return coming;
}

const here = new Set<string>();
const coming = new Map<string, Promise<void>>();
/** Has the page draw in a face; done once it can, or can't be had. */
function comes(face: Face): Promise<void> {
  const key = `${face.family} ${face.weight}`;
  const had = coming.get(key);
  if (had) return had;
  const asked = (async () => {
    document.fonts.add(await new FontFace(face.family, (await fileOf(face.file)).slice(0), { weight: face.weight }).load());
    here.add(key);
  })().catch(() => void coming.delete(key));
  coming.set(key, asked);
  return asked;
}

/** Done once every face asked for so far is here, and the pages waiting for it are drawn again: to print what is read. */
let drawnAgain: Promise<unknown> = Promise.resolve();
export async function facesHere(): Promise<void> {
  for (let last: unknown = null; last !== drawnAgain;) await (last = drawnAgain);
}

type Drawn = { renderPageToCanvas: (page: number, canvas: HTMLCanvasElement, scale: number) => void; getDocumentInfo?: () => string };
/** The fonts the editor has of a file read here. */
export function fontsNamed(doc: Drawn): Had {
  const { fontsUsed = [] } = JSON.parse(doc.getDocumentInfo?.() ?? "{}") as { fontsUsed?: string[] };
  return new Set(fontsUsed.filter((font) => font !== plainest && standIns.has(font) && !installed(font)));
}
const own = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font")!;
/** Has a file's pages drawn in them on a canvas: at once in what is here, and again, in the same place, once what isn't has come. */
export function inItsFaces(doc: Drawn): void {
  const draw = doc.renderPageToCanvas.bind(doc), had = fontsNamed(doc);
  doc.renderPageToCanvas = (page, canvas, scale) => {
    const context = canvas.getContext("2d");
    if (!context) return draw(page, canvas, scale);
    const away = new Map<string, Face>(), written = new Map<string, string>();
    const judged = (font: string) => {
      const [, how, list] = /^(.*?[\d.]+px\s+)(.+)$/u.exec(font) ?? [];
      if (!list) return font;
      const faces = facesFor(list, /\b(?:bold|[6-9]00)\b/u.test(how), had);
      for (const face of faces) if (face.file && !here.has(`${face.family} ${face.weight}`)) away.set(`${face.family} ${face.weight}`, face);
      return how + lead(faces, asEdited(list), '"');
    };
    // What the engine sets as it draws, each list judged once.
    Object.defineProperty(context, "font", { ...own, configurable: true, set(font: string) {
      let as = written.get(font);
      if (as === undefined) written.set(font, (as = judged(font)));
      own.set!.call(this, as);
    } });
    draw(page, canvas, scale);
    if (!away.size) return;
    const again = Promise.all([...away.values()].map(comes)).then(() => draw(page, canvas, scale)).catch(() => undefined);
    drawnAgain = Promise.all([drawnAgain, again]);
  };
}

const lists = /<text\b[^>]*?\bfont-family="([^"]*)"[^>]*>/gu;
/** The faces a page's drawing is in: each of its lists of fonts, by how it writes it. */
function facesIn(svg: string, had: Had): Map<string, Face[]> {
  const found = new Map<string, Face[]>(), seen = new Set<string>();
  for (const [text, written] of svg.matchAll(lists)) {
    const bold = /\bfont-weight="(?:bold|[6-9]00)"/u.test(text);
    if (seen.has(`${bold}${written}`)) continue;
    seen.add(`${bold}${written}`);
    const faces = facesFor(written.replaceAll("&apos;", "'").replaceAll("&quot;", '"'), bold, had);
    if (faces.length) found.set(written, [...(found.get(written) ?? []), ...faces]);
  }
  return found;
}

const addresses = new Map<string, Promise<string>>();
/** A face's file as an address that holds it whole. */
function heldIn(name: string): Promise<string> {
  const had = addresses.get(name);
  if (had) return had;
  const made = fileOf(name).then((file) => new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).replace(/^data:[^;]*/u, "data:font/woff2"));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(new Blob([file]));
  }));
  addresses.set(name, made);
  void made.catch(() => addresses.delete(name));
  return made;
}

const named = (svg: string, found: Map<string, Face[]>) =>
  svg.replace(/\bfont-family="([^"]*)"/gu, (_, written: string) => `font-family="${lead(found.get(written) ?? [], asEdited(written), "'")}"`);
const eachOf = (found: Map<string, Face[]>) => new Map([...found.values()].flat().filter(({ file }) => file).map((face) => [`${face.family} ${face.weight}`, face]));

/** A page's drawing to be put in another page, `into`, which has its faces from here once this is done; `had` are the fonts the editor has. */
export async function drawnInto(into: Window & typeof globalThis, svg: string, had: Had): Promise<string> {
  const found = facesIn(svg, had);
  const there = [...into.document.fonts].map(({ family, weight }) => `${bare(family)} ${weight}`);
  await Promise.all([...eachOf(found)].map(async ([key, { file, family, weight }]) => {
    if (there.includes(key)) return;
    into.document.fonts.add(await new into.FontFace(family, (await fileOf(file)).slice(0), { weight }).load());
  })).catch(() => undefined);
  return named(svg, found);
}

/** A page's drawing with its faces in it, to be taken as a picture, which has none of the page's; as it was where none come. */
export async function withFaces(svg: string, had: Had = new Set()): Promise<string> {
  const found = facesIn(svg, had);
  const all = eachOf(found);
  const rules = await Promise.all([...all.values()].map(({ file, family, weight }) =>
    heldIn(file).then((address) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(${address}) format("woff2")}`, () => "")));
  if (!rules.some(Boolean)) return named(svg, new Map());
  return named(svg, found).replace(/<svg\b[^>]*>/u, (start) => `${start}<style>${rules.join("")}</style>`);
}
