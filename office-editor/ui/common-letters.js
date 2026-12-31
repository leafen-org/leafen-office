// The letters most used of Korean, Japanese and Chinese. A face of ours that draws them is kept twice: whole, and with
// these alone of its thousands (common/ beside it, made by build-common-fonts.mjs of what this file says), a third of it or
// less. A file with none but these is drawn with the second, and opens that much sooner where nothing was read before; the
// others come after, or with it where the file has some (font-files.js).

/** The letters a character set's two-byte codes spell from `first` to `last`. */
export const charactersOf = (set, first, last, seconds = [[0xA1, 0xFE]]) => {
  const bytes = [];
  for (let one = first; one <= last; one += 1) for (const [from, to] of seconds) for (let two = from; two <= to; two += 1) bytes.push(one, two);
  return new Set(new TextDecoder(set).decode(new Uint8Array(bytes)));
};

/**
 * The syllables most others are written after. A syllable is put together with the next one's first consonant till that
 * one's vowel comes — 학생 is 핛 on its way —, and those so shown are seldom among the 2,350 Korean is written with: one in
 * ten typed was left out of a face with these alone. What comes of these, one in ten thousand is.
 */
const before = [
  "가각간갈개객갤거건걸게겐겨격견결겹계고곡골곱과곽관괄괜교구국군굴권귀규균그근글급기긴길깁까깐깔깨꺼껍께꼬꼭꼴꽉꾸꾼꿀꿔뀌뀐뀔끄끈끌끼나난날납내낸낼냅냐너넌널네넥녀년노녹논놀누눅눈눌눠뉘뉜뉴느는늘니닌닐다닥단달답대댄댑더던덜데덱델도독돈돌돼되된될됩두둑둔둘둡둬뒤듈드득든들듭디딕따딸때떠떤떨떼뗀또똑뛰뛴뜨뜬뜰띄띠라락란랍래랙랜랩략러런럴럽레렉렌려력련렬렵례로록론롤롭뢰료루룬룹뤄류",
  "률르른를릅리릭린릴립마막만말매맥맨맵머먹먼멀메멘며면모몰묘무문물뭐뮬므미민밀바반발배백버번벌법베벤벨벼벽변별보복본볼봐부북분불뷰브블비빈빌빠빡빨빼뺀뺄뼈뽑뿌뿐쁜사산살삽새색샌서선설세섹센셀션셜셸소속손솔쇄쇠쇼수순술쉬쉰쉴쉽슈스슨슬습시식신실십싸싼써쓰쓴쓸씁씨씩아악알압애액앤앱야약어억언얼에엑엔여역연열예오온올옵와완왜외왼요우운울워원월웨웹위윈유윤율으은을의이익인일입자작잔잘잡",
  "재잭잰잴저적전절접제젝젠져조족존좁좌주죽준줄줘쥐쥔즈즉즐지직진질집짜짝째쪼쪽찍차착찬찰채책처천철첩체쳐초최추축춘출춰취츠측치칙친칠칩카칸캐캔캘캡커컨컬케켜켠켤코콘콜쿠쿼퀴큐크큰클키킨킬타탁탄탈태택탭터턱턴털테텍텐토톱퇴투툴튀튜트특튼틀티틱틴팁파판팔팝패팩퍼페펜펴편펼폐포폭폰폴표푸푼풀퓨프픈플피픽핀필하학한할합해핵핸허헤혀현협호혼홀홉화확환활회획효후훅휘휠휴흐흔흘흰히힌힐힙",
].join("");
/** A syllable's last consonants, by their place among them: those one can begin the next syllable as, and by the one there is, those it is written together with another as. */
const alone = [1, 2, 4, 7, 8, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27], together = { 1: [3], 4: [5, 6], 8: [9, 10, 11, 12, 13, 14, 15], 17: [18] };
const onTheWay = [...before].flatMap((syllable) => {
  const code = syllable.charCodeAt(0), last = (code - 0xAC00) % 28;
  return (last ? together[last] : alone).map((one) => String.fromCharCode(code - last + one));
});

/** By language: Korean's 2,350 syllables and its signs, those on the way to them, and the five vowels of them stop at. */
const sets = {
  ko: () => [...charactersOf("euc-kr", 0xA1, 0xC8), ...onTheWay, ..."뢔쌰쎼쓔쬬"],
  // Of the first two levels of JIS, with the letters of names Windows has beside them, and the four of the schools' list JIS writes otherwise.
  ja: () => [...charactersOf("shift_jis", 0x81, 0xFC, [[0x40, 0x7E], [0x80, 0xFC]]), ..."𠮟塡剝頰"],
  hans: () => charactersOf("gb2312", 0xA1, 0xF7),
  // The first of Big5's two levels.
  hant: () => charactersOf("big5", 0xA1, 0xC6, [[0x40, 0x7E], [0xA1, 0xFE]]),
};
const made = {};
/** Those of a language. */
export const common = (lang) => (made[lang] ??= new Set(sets[lang]()));

/** What a face has some letters of alone, where it is kept so: Chinese characters and the signs in circles and squares, and a Korean one Hangul. All others of its own it has. */
const some = /[\u2E80-\u2FFF\u3100-\u9FFF\uF900-\uFAFF\u{1F100}-\u{1F2FF}\u{20000}-\u{323AF}]/u, hangul = /[\u1100-\u11FF\uA960-\uA97F\uAC00-\uD7FF]/u;

/** Whether a letter is one a language's faces have though they are kept with the most used alone. */
export const isCommon = (lang, letter) => (!some.test(letter) && !(lang === "ko" && hangul.test(letter))) || common(lang).has(letter);

/** Where a face is kept with these letters alone, by its file. */
export const commonFile = (file) => file.replace("/", "/common/");
