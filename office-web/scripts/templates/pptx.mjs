// A PowerPoint file of 16:9 slides, each of one of the four layouts below
// with the text of its placeholders, and shapes of its own beside them. A
// place for a picture is a placeholder too: a slide with some has a layout of
// its own, the title's with them on it, so a picture put in one takes its
// place and size, and a slide made new from that layout has them as well.
// Places and sizes are in inches of a 13.333 × 7.5 slide.
import { contentTypes, escape, fontsOf, pieces, properties, relations, theme, zip } from "./package.mjs";

const spaces = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const emu = (inches) => Math.round(inches * 914400);
const place = ([x, y, w, h]) => `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
const scheme = { accent: "accent1", accent2: "accent2", dark: "tx2", light: "bg2", white: "bg1", text: "tx1" };
const paint = (colour) => (scheme[colour] ? `<a:solidFill><a:schemeClr val="${scheme[colour]}"/></a:solidFill>` : `<a:solidFill><a:srgbClr val="${colour}"/></a:solidFill>`);

/** A deck's first slide, one of these. */
const opening = (at, colour, words) => [["ctrTitle", 0, at, { size: 44, bold: true, colour, anchor: "b" }], ["subTitle", 1, [at[0], at[1] + at[3] + 0.2, at[2], 1], { size: 20, colour: words ?? colour, plain: true }]];
const covers = {
  tower: { fill: "accent", holds: opening([0.9, 2.3, 7.4, 1.6], "white"), shapes: [["rect", [9.3, 0, 4.033, 7.5], "dark"], ["rect", [8.4, 5.2, 1.8, 2.3], "accent2"], ["rect", [0.9, 3.98, 1.4, 0.05], "white"]] },
  circles: { fill: "light", holds: opening([0.9, 2.3, 7.2, 1.6], "accent", "dark"), shapes: [["ellipse", [8.4, 0.75, 4.3, 4.3], "accent"], ["ellipse", [7.9, 4.2, 2.4, 2.4], "accent2"], ["ellipse", [11.2, 5.2, 1.3, 1.3], "dark"]] },
  side: { fill: "white", holds: opening([5.4, 2.3, 7.2, 1.6], "dark", "7A7A7A"), shapes: [["rect", [0, 0, 4.6, 7.5], "accent"], ["rect", [0, 5.6, 4.6, 1.9], "accent2"], ["rect", [5.4, 3.98, 1.4, 0.05], "accent"]] },
  ground: { fill: "white", holds: opening([0.9, 1.2, 11.5, 1.6], "accent", "dark"), shapes: [["rect", [0, 4.6, 13.333, 2.9], "accent"], ["rect", [0, 4.6, 5.2, 2.9], "dark"], ["rect", [5.2, 4.6, 2.9, 2.9], "accent2"]] },
};

/** The layouts, named in the file's language: the placeholders each has, and what it draws behind them. */
const layoutsOf = (cover, named) => [
  { name: named("제목 슬라이드", "Title Slide"), type: "title", ...covers[cover] },
  { name: named("제목과 내용", "Title and Content"), type: "obj", holds: [["title", 0, [0.8, 0.5, 11.7, 0.9], {}], ["body", 1, [0.8, 1.7, 11.7, 5], {}]], shapes: [["rect", [0, 0.62, 0.16, 0.66], "accent"]] },
  { name: named("구역 제목", "Section Header"), type: "secHead", fill: "light", holds: [["title", 0, [1, 2.6, 11.3, 1.2], { size: 36, colour: "accent", anchor: "b" }], ["body", 1, [1, 3.9, 11.3, 1], { size: 18, plain: true }]], shapes: [["rect", [0, 0, 0.3, 7.5], "accent"]] },
  { name: named("제목만", "Title Only"), type: "titleOnly", holds: [["title", 0, [0.8, 0.5, 11.7, 0.9], {}]], shapes: [["rect", [0, 0.62, 0.16, 0.66], "accent"]] },
];
const layoutNames = { title: 0, content: 1, section: 2, only: 3 };
/** The first number of a layout's places for pictures: a date, a footer and a slide number have 10 to 12. */
const firstPicture = 13;

export function pptx(title, look, slides, language) {
  const layouts = layoutsOf(look.cover, (ko, en) => (language === "ko" ? ko : en));
  // The layout of each slide, by its place: a slide's own where it has places for pictures, named by the slide.
  const layoutOf = slides.map(({ layout: name, pictures, shapes = [] }) => {
    const base = layouts[layoutNames[name]];
    return pictures ? layouts.push({ ...base, name: pictures, type: "", pictures: shapes.filter(([kind]) => kind === "pic") }) - 1 : layoutNames[name];
  });
  const fonts = fontsOf(language);
  const lang = language === "ko" ? 'lang="ko-KR" altLang="en-US"' : 'lang="en-US"';
  const runs = (text, props, fill = "") => pieces(text).map((piece) =>
    `<a:r><a:rPr ${lang}${props}${piece.bold && !props.includes(" b=") ? ' b="1"' : ""} dirty="0">${piece.muted ? paint("7A7A7A") : fill}</a:rPr><a:t>${escape(piece.text)}</a:t></a:r>`).join("");
  const paragraphs = (text, { size, bold, colour, align, bullets } = {}) => (Array.isArray(text) ? text : [text]).map((one) => {
    const pPr = `<a:pPr${align ? ` algn="${align}"` : ""}${bullets ? ' marL="285750" indent="-285750"' : ""}><a:spcAft><a:spcPts val="600"/></a:spcAft>${bullets ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : ""}</a:pPr>`;
    return `<a:p>${pPr}${runs(one, `${size ? ` sz="${size * 100}"` : ""}${bold ? ' b="1"' : ""}`, colour ? paint(colour) : "")}</a:p>`;
  }).join("");
  const shape = (id, [kind, at, fill, text, style = {}]) => {
    const box = kind === "text";
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${box ? "Text" : "Shape"} ${id}"/><p:cNvSpPr${box ? ' txBox="1"' : ""}/><p:nvPr/></p:nvSpPr><p:spPr>${place(at)}<a:prstGeom prst="${box ? "rect" : kind}"><a:avLst>${kind === "roundRect" ? '<a:gd name="adj" fmla="val 5000"/>' : ""}</a:avLst></a:prstGeom>` +
      `${fill ? paint(fill) : "<a:noFill/>"}${style.line ? `<a:ln w="12700">${paint(style.line)}</a:ln>` : "<a:ln><a:noFill/></a:ln>"}</p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square" lIns="${box ? 0 : 137160}" tIns="${box ? 0 : 91440}" rIns="${box ? 0 : 137160}" bIns="${box ? 0 : 91440}" anchor="${style.anchor ?? (box ? "t" : "ctr")}"><a:normAutofit/></a:bodyPr><a:lstStyle/>` +
      `${text ? paragraphs(text, style) : `<a:p><a:endParaRPr ${lang} dirty="0"/></a:p>`}</p:txBody></p:sp>`;
  };
  const tree = (inner) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`;
  const background = (fill) => (fill ? `<p:bg><p:bgPr>${paint(fill)}<a:effectLst/></p:bgPr></p:bg>` : "");
  const held = (type, idx, at, { size, bold, colour, anchor, plain } = {}, id, words = type.includes("itle") ? "Title" : "Text") => {
    const level = size || colour || plain ? `<a:lvl1pPr${plain ? ' marL="0" indent="0"' : ""}>${plain ? "<a:buNone/>" : ""}<a:defRPr${size ? ` sz="${size * 100}"` : ""}${bold === undefined ? "" : ` b="${bold ? 1 : 0}"`}>${colour ? paint(colour) : ""}</a:defRPr></a:lvl1pPr>` : "";
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${words} ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr>${place(at)}</p:spPr>` +
      `<p:txBody><a:bodyPr${anchor ? ` anchor="${anchor}"` : ""}><a:normAutofit/></a:bodyPr><a:lstStyle>${level}</a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>${words}</a:t></a:r></a:p></p:txBody></p:sp>`;
  };
  const picturePlace = (id, n, inner, custom = "") => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Picture ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="pic" idx="${firstPicture + n}"${custom}/></p:nvPr></p:nvSpPr>${inner}</p:sp>`;
  // What goes in it is said at its foot: the programs draw their picture's mark in the middle.
  const pictured = ([, at, words], n) => picturePlace(n + 40, n, `<p:spPr>${place(at)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${paint("light")}</p:spPr><p:txBody><a:bodyPr anchor="b"><a:normAutofit/></a:bodyPr>` +
    `<a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="1400">${paint("7A7A7A")}</a:defRPr></a:lvl1pPr></a:lstStyle><a:p>${runs(words, "")}</a:p></p:txBody>`, ' hasCustomPrompt="1"');
  const layout = ({ name, type, fill, holds, shapes, pictures = [] }) => `<p:sldLayout ${spaces}${type ? ` type="${type}"` : ""} preserve="1"${type ? "" : ' userDrawn="1"'}><p:cSld name="${name}">${background(fill)}` +
    `${tree(shapes.map((one, at) => shape(at + 20, one)).join("") + holds.map(([kind, idx, at, style], n) => held(kind, idx, at, style, n + 2)).join("") + pictures.map(pictured).join(""))}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const level = (n, size, left) => `<a:lvl${n}pPr marL="${left}" indent="-228600" algn="l" defTabSz="914400" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="110000"/></a:lnSpc><a:spcBef><a:spcPts val="${n === 1 ? 900 : 400}"/></a:spcBef>` +
    `<a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/><a:defRPr sz="${size}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${n}pPr>`;
  const master = `<p:sldMaster ${spaces}><p:cSld>${background("white")}${tree(held("title", 0, [0.8, 0.5, 11.7, 0.9], {}, 2) + held("body", 1, [0.8, 1.7, 11.7, 5], {}, 3))}</p:cSld>` +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    `<p:sldLayoutIdLst>${layouts.map((_, at) => `<p:sldLayoutId id="${2147483649 + at}" r:id="rId${at + 1}"/>`).join("")}</p:sldLayoutIdLst>` +
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="95000"/></a:lnSpc><a:buNone/><a:defRPr sz="2800" b="1">' +
    '<a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle>' +
    `<p:bodyStyle>${level(1, 2000, 228600)}${level(2, 1800, 685800)}${level(3, 1600, 1143000)}</p:bodyStyle><p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:otherStyle></p:txStyles></p:sldMaster>`;
  const slide = ({ title: head, body, shapes = [], fill }, n) => {
    const { holds } = layouts[layoutOf[n]];
    let pictures = 0;
    const given = [head, body];
    const filled = holds.map(([kind, idx], at) => given[at] === undefined ? "" :
      `<p:sp><p:nvSpPr><p:cNvPr id="${at + 2}" name="${at ? "Text" : "Title"} ${at + 1}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${kind}"${idx ? ` idx="${idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr/>` +
      `<p:txBody><a:bodyPr/><a:lstStyle/>${(Array.isArray(given[at]) ? given[at] : [given[at]]).map((one) =>
        one.startsWith("- ") ? `<a:p><a:pPr lvl="1"/>${runs(one.slice(2), "")}</a:p>` : `<a:p>${runs(one, "")}</a:p>`).join("")}</p:txBody></p:sp>`).join("");
    return `<p:sld ${spaces}><p:cSld>${background(fill)}${tree(shapes.map((one, at) => (one[0] === "pic" ? picturePlace(at + 20, pictures++, "<p:spPr/>") : shape(at + 20, one))).join("") + filled)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  };
  const numbered = (list, name) => list.map((_, at) => name(at + 1));
  return zip({
    "[Content_Types].xml": contentTypes({
      "ppt/presentation.xml": "officedocument.presentationml.presentation.main", "ppt/theme/theme1.xml": "officedocument.theme", "ppt/slideMasters/slideMaster1.xml": "officedocument.presentationml.slideMaster",
      ...Object.fromEntries(numbered(layouts, (n) => [`ppt/slideLayouts/slideLayout${n}.xml`, "officedocument.presentationml.slideLayout"])),
      ...Object.fromEntries(numbered(slides, (n) => [`ppt/slides/slide${n}.xml`, "officedocument.presentationml.slide"])),
    }),
    ...properties(title, "ppt/presentation.xml"),
    "ppt/presentation.xml": `<p:presentation ${spaces} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${numbered(slides, (n) => `<p:sldId id="${255 + n}" r:id="rId${n + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": relations({ rId1: ["slideMaster", "slideMasters/slideMaster1.xml"], rId2: ["theme", "theme/theme1.xml"],
      ...Object.fromEntries(numbered(slides, (n) => [`rId${n + 2}`, ["slide", `slides/slide${n}.xml`]])) }),
    "ppt/theme/theme1.xml": theme(look, fonts),
    "ppt/slideMasters/slideMaster1.xml": master,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": relations({ ...Object.fromEntries(numbered(layouts, (n) => [`rId${n}`, ["slideLayout", `../slideLayouts/slideLayout${n}.xml`]])), [`rId${Math.max(9, layouts.length + 1)}`]: ["theme", "../theme/theme1.xml"] }),
    ...Object.fromEntries(layouts.flatMap((one, at) => [
      [`ppt/slideLayouts/slideLayout${at + 1}.xml`, layout(one)], [`ppt/slideLayouts/_rels/slideLayout${at + 1}.xml.rels`, relations({ rId1: ["slideMaster", "../slideMasters/slideMaster1.xml"] })]])),
    ...Object.fromEntries(slides.flatMap((one, at) => [
      [`ppt/slides/slide${at + 1}.xml`, slide(one, at)], [`ppt/slides/_rels/slide${at + 1}.xml.rels`, relations({ rId1: ["slideLayout", `../slideLayouts/slideLayout${layoutOf[at] + 1}.xml`] })]])),
  });
}
