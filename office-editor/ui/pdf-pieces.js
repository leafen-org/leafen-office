// The text of the spreadsheet's PDF as its operators set it, a piece in one face after another: which face each letter
// goes in, how wide it comes out and what shows it — for a cell's text set anew (pdf-set.js) and for a string of the
// engine's changed where it stands (pdf-fonts.js) — and, for letters no face handed has, the collection of their language.
import { isShaped, shownShaped } from "./pdf-shaping.js";

/** The collections a run may move to: the resource name, which runs, and the font's objects. */
export const collections = [
  {
    name: "LeafenKorea1",
    holds: (unit) => (unit >= 0x1100 && unit <= 0x11ff) || (unit >= 0x3130 && unit <= 0x318f)
      || (unit >= 0x3200 && unit <= 0x321e) || (unit >= 0x3260 && unit <= 0x327f)
      || (unit >= 0xa960 && unit <= 0xa97f) || (unit >= 0xac00 && unit <= 0xd7ff)
      || (unit >= 0xffa0 && unit <= 0xffdc) || unit === 0xffe6,
    font: { base: "HYGoThic-Medium", map: "UniKS-UTF16-H", ordering: "Korea1", supplement: 2 },
  },
  {
    name: "LeafenJapan1",
    holds: (unit) => (unit >= 0x3040 && unit <= 0x30ff) || (unit >= 0x31f0 && unit <= 0x31ff) || (unit >= 0xff66 && unit <= 0xff9f),
    font: { base: "KozGoPr6N-Medium", map: "UniJIS-UTF16-H", ordering: "Japan1", supplement: 6 },
  },
];

/**
 * The kanji of Japan's standard set (JIS X 0208) that neither the simplified
 * Chinese one (GB 2312) nor the embedded Noto Sans KR has: a run's letter of
 * these the fonts lack is set in Adobe-Japan1, not left in the Chinese
 * collection, which a viewer draws only the simplified set of.
 */
const japaneseKanji = new Set([
  "丗両丼乕乢亊仏仭伜併価侫侭俤俥倶倹偐偽働僣儖冐冦冨冩冴処凧凪凾刄刋刔剏剣剤剰剱剳劔労劵劼勗勧匳卆単厰収叺呉咾哘哢唖唸啅啌啝営嗹噐",
  "噛嚊嚔嚠嚢囎囓囘囲圀圏圦圧圷圸坿垉垪垰垳埀埓埖埣堽塁塰塲増墸墹壊壌壗壥壱壷壼変夘奨妛姶娚娯婬嫐嬢嬬嬶宍寉寳対専尓尭屓屶岶岻岼峅峇",
  "峺崋崚嵒嵜嵳嵶嶌嶐嶬巌巣帋帯帰幗幤幵庁廃廰廸廼弉弌弍弐弖弸彁彜徃従徴忰怐怱怺恷悩惣愡愽慥慯憇懍懐懴戉戝戯戸戻払扠抂抜択拝拠挙挧挿",
  "捜掫掲掵掻揺摂摎摶撃撹擶擽攅攜斈斎旙旛昿暁暃暦暼曵曽朏朖朷朸朿杁杙杢杣杤枅枠枡枦枩枴枹柆柎柤柧柮栂栫桍桙桜桝桟梍梹梺梼棆棔棡棯椈",
  "椌椚椛椡椢椣椥椦椨椪楜楴楾榁榊榠様槙槝槞槫樌樢樮樶橸檪檸櫁櫑櫺欅欝欟歓歳歴殕殱殻毎毟汢汳沺浄涙涜淕渇渉渋渓渕渮湶満溂溌滝潅澀澑瀬",
  "焔焼熕燗燵爼犠犲狆狛猟猯獏獣珎珱璢瓧瓰瓱瓸甅甼畄畆畉畍畩畭畳畷疂疉痩痾癪皰皷皹眤瞶砕砠砿硲硴碆碕碪碯碵磆礇礦秡稲稾穃穏穐穣窰竃竍",
  "竏竒竓竕竚竡竰笂笶筰筴筺箆箘箟篏篭篶簍簑簓簔簗簣籏籖籘籵粂粋粐粛粡粫粭糀糂糎糒糘紿絋絎絏絽綉継綛綟綯緑緒緕緤緲縁縄縅縒縦縺繊繋繍",
  "繝繦繧繻繿纃纉纎纐纒罧羃羣羮翆聟聢聨聴聹肬脳腟膓膕膤臈臉臓舉舎舗舩舮艝艢苙茖茘荅荘荵莇莵菎菷萓萠萢萪葎葢葮葹蒄蓙蔵蕀蕚蕷薈薐薬藾",
  "蘓蘰蚫蛍蛯蝋蝪蝿蟐蟶蠎蠏蠧衂衵袙袮袰袵袿裃裄裲褝褞襃襌襷覊覦覧詒説読諌諚諢謡譛譲讙谺豼貎貭貮賍賎賺赱跿蹐躄躰軅軈軛軣軽輊輌輙轌轜",
  "辧辷辺込迚迯逓逧逹遅遖邉郤郷酔酘酳醂醗醤醸釈釖釛釟釡釶釼鈎鈩鈬鉈鉚鉱銭鋩鋭鋳録錵錺錻鍄鍖鍠鎮鎹鏐鏥鐇鐚鐡鑁鑓鑚钁閂閇閖閙閧閲闘陏",
  "陥陦険隠隲雑雫霊霤靤靫靱靹鞆鞐鞜鞳韈頚頬頴頽顏顛颪飃飩飲餅餝餡餤餾馼駆駲騒験騨驫骭髄髞髢髪髱髷鮖鮠鮴鯀鯏鯑鯒鯡鯣鯰鯱鯲鯵鰄鰆鰉鰔",
  "鰛鰡鰰鱆鱈鱚鱶鳫鳬鳰鴎鴪鴫鴬鴾鴿鵆鵈鵐鵙鵜鵤鵺鶇鶏鶫鶲鶺鷆鷏鷭鷯鹸麁麕麭麹麺麼黒黙鼕鼡齏齢齣",
].join(""));

const japan1 = collections.find((collection) => collection.name === "LeafenJapan1");

/** How far an italic run's letters lean: the tangent of the standard oblique faces' 12°. */
export const SLANT = 0.2126;

export const decimal = (value) => String(Number(value.toFixed(3)));

/** A fill colour's operator as the stroke colour of the same, or null for one this doesn't read. */
export function strokeOf(word, operands) {
  const stroke = { rg: "RG", g: "G", k: "K" }[word], count = { rg: 3, g: 1, k: 4 }[word];
  return stroke && operands.length >= count ? `${operands.slice(-count).map((operand) => operand.word).join(" ")} ${stroke}` : null;
}

/** The operators around letters drawn bold in a face that isn't: outlined in their colour (`stroke`), a thirtieth of the size wide. */
export const boldened = (stroke, size) => [`${stroke} ${decimal(size / 30)} w 2 Tr\n`, "\n0 Tr"];

/** The letters of the scripts one font draws alike, Latin, Greek and Cyrillic, and the marks they take. */
const alike = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Inherited}]/u;

/**
 * Letters in pieces of one face each and pieces no face has, in order: each
 * piece's letters, and for one a face has the face, its `way` and their
 * glyphs, or as the face shapes them (`shaped`, pdf-shaping.js) where it
 * shapes them and they're Devanagari or Thai. `ways` are the faces in the
 * order a letter looks for itself in them, each `{ face }`, and where the
 * face is for some letters alone `only`, which says of one whether it is; one
 * no other has goes to it all the same. A letter goes to the first face that
 * has it, but a word of Latin, Greek or Cyrillic letters to the first face
 * that has them all.
 */
export function piecesOf(ways, letters) {
  const glyphIn = (way, letter) => way.face.font.glyphOf(letter.codePointAt(0));
  const chosen = letters.map((letter) => {
    let other = null;
    for (const way of ways) {
      const glyph = glyphIn(way, letter);
      if (glyph && (!way.only || way.only(letter.codePointAt(0)))) return { way, glyph };
      if (glyph) other ??= { way, glyph };
    }
    return other;
  });
  for (let start = 0; start < letters.length;) {
    let end = start;
    while (end < letters.length && alike.test(letters[end])) end += 1;
    const word = letters.slice(start, end);
    if (new Set(chosen.slice(start, end).map((one) => one?.way)).size > 1) {
      const whole = ways.find((way) => word.every((letter) => glyphIn(way, letter)));
      if (whole) word.forEach((letter, at) => { chosen[start + at] = { way: whole, glyph: glyphIn(whole, letter) }; });
    }
    start = Math.max(end, start + 1);
  }
  const pieces = [];
  letters.forEach((letter, at) => {
    const { way = null, glyph } = chosen[at] ?? {}, last = pieces.at(-1);
    if (last && last.way === way) {
      last.letters.push(letter);
      if (way) last.glyphs.push(glyph);
    } else pieces.push({ letters: [letter], way, face: way?.face ?? null, glyphs: way ? [glyph] : null });
  });
  for (const piece of pieces) if (piece.face?.shape && piece.letters.some(isShaped)) piece.shaped = piece.face.shape(piece.letters);
  return pieces;
}

/** Where letters no face has go: the collection of their run's language, or Japan1 for a Japanese kanji (`kanji`, with faces only); null for the engine's own font. */
export function placeOf(letters, run, kanji) {
  const held = collections.find((one) => run.some((letter) => one.holds(letter.charCodeAt(0))));
  return held ?? (kanji && letters.every((letter) => japaneseKanji.has(letter)) ? japan1 : null);
}

const hex = (number) => number.toString(16).toUpperCase().padStart(4, "0");

/** How much closer or farther than its own width each glyph of a piece is set to the one before it, in thousandths, where its face has such pairs. */
const kernsOf = ({ face, glyphs }) => (face.kern?.size ? glyphs.map((glyph, at) => (at ? face.kern.get(glyphs[at - 1] * 65536 + glyph) ?? 0 : 0)) : null);

/** How wide a piece comes out, in thousandths of its size: a letter no face has a full em. */
export function widthOf(piece) {
  if (piece.shaped) return piece.shaped.width;
  if (!piece.glyphs) return piece.letters.length * 1000;
  return piece.glyphs.reduce((sum, glyph) => sum + piece.face.font.advance(glyph), 0) + (kernsOf(piece)?.reduce((sum, by) => sum + by, 0) ?? 0);
}

/**
 * The operators that show a piece at `size` (as the file writes it), its font's first, and what it is set in put down in
 * `used`, the collections, or `set`, the faces. `name` is the engine's font for letters no face has, `where` the
 * collection for them (placeOf), and `outline` what draws them bold in a face that isn't (boldened); `plain` letters are
 * set as wide as they are alone.
 */
export function shown(piece, size, { name, where = null, outline = ["", ""], plain = false, used, set }) {
  const { letters, face, glyphs, shaped } = piece;
  if (shaped) {
    // As the face's rules set them: each glyph for the text it stands for, at the width so set.
    for (const { glyph, text } of shaped.glyphs) if (!face.glyphs.get(glyph)) face.glyphs.set(glyph, text);
    set.add(face);
    return `/${face.name} ${size} Tf\n${shownShaped(face, shaped.glyphs, Number(size), letters.join(""), face.isBold ? ["", ""] : outline)}`;
  }
  if (!glyphs) {
    if (where) used.add(where);
    return `/${where ? where.name : name} ${size} Tf\n${outline[0]}<${letters.join("").split("").map((char) => hex(char.charCodeAt(0))).join("")}> Tj${outline[1]}`;
  }
  glyphs.forEach((glyph, at) => {
    if (!face.glyphs.has(glyph)) face.glyphs.set(glyph, letters[at]);
  });
  set.add(face);
  const kerns = plain ? null : kernsOf(piece), cid = (glyph) => hex(face.font.cid(glyph));
  let cids = `<${glyphs.map(cid).join("")}> Tj`;
  if (kerns?.some(Boolean)) cids = `[<${glyphs.map((glyph, at) => (kerns[at] ? `> ${decimal(-kerns[at])} <${cid(glyph)}` : cid(glyph))).join("")}>] TJ`;
  return face.isBold ? `/${face.name} ${size} Tf\n${cids}` : `/${face.name} ${size} Tf\n${outline[0]}${cids}${outline[1]}`;
}
