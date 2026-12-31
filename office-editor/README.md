# Office Editor

The office's Word, Excel and PowerPoint engine package: it opens Word, Excel
and PowerPoint files (docx, xlsx, pptx) in WordCraft, GridCraft and DeckCraft
— the Craft apps' web builds (MIT OR Apache-2.0,
<https://github.com/storytold>) — to read and edit them in the browser, and
saves them back in their own format through Leafen's save. The office's
editors (`office-web`) run its engines, and a page's Word, Excel and
PowerPoint files open in its screen (`ui/index.html`, which speaks the app
SDK's file opening).

It is the office's own, not an app: the executable carries it (`embed.go`)
and the office serves it to everyone with the drive, on every server and in
every build (`leafen-drive/drive/engine_packages.go`), and offers a page's files
of its kinds to open in it after any page plugin installed for them
(`leafen-drive/drive/engine_openers.go`, `internal/app/service_file_openers.go`).
Nobody installs, removes or turns it off. Before 0.10.0 it was a page plugin,
installed at first or from the catalog; an update makes those installs the
office's (`internal/app/office_engines_taken_from_apps.go`).

Paths in `internal/`, `scripts/`, `builtin-apps/` and `leafen-drive/` here start
at the top of Leafen, which this repository lies in as `leafen-office/`, and the
`scripts/` commands run from there; those that name `office-editor/` run from
this repository's top.

## Package

`node office-editor/build-package.mjs [<package.leafenapp>]
[--leafen <leafen binary>]` packs it: this folder's package files with the
ones it takes from elsewhere in Leafen's source, which keeps each once — the
file preview's light view (`internal/app/documentpreview`: `light.js`, its
sheet view, the cell formats it draws and its style — the files named
`light*` — and the engines in `vendor/`) and the Hangul app's Noto
Sans KR WOFF2, which goes in `ui/fonts/`. A release ran it and signed the
package for the official catalog, which no longer offers it to new installs
and carried it to the servers that installed it from there before 0.10.0. The
office takes the same files the same way (`leafen-drive/drive/engine_packages.go`). `node scripts/build-builtin-apps.mjs` keeps the copies in `ui/` of
the shared screen modules (`shared-ui.json`) and of the app SDK.

## How it works

`ui/app.js` reads the file through the app SDK and runs the format's engine
(`ui/craft-host.js`) on its page's own canvas in the Craft apps' page host
mode: `data-host="page"` on the canvas, the engine saying
`<app>:ready`, `<app>:save`, `<app>:dirty` and `<app>:failed` in events on
it, and the page handing it the file with `<app>:open`. That needs no frame
of the engine's own — the Craft apps' framed way (`?host=parent`) never
connects where frames have no origin, as an app's frame in Leafen has none.

- Fonts (`ui/fonts.js`): the word processor and the presentations carry no
  Hangul, Japanese or Chinese for a document's text, few other scripts and
  few of the fonts Office files are written in, so the page reads which a
  file needs before it opens and hands the engine those first: the faces of
  the letters it has (`ui/file-letters.js`: its text, its lists' numbers and
  what else an engine draws of it), of the kinds of the fonts it names. A
  font's name, or a language marked, asks for no script's face by itself
  (1.0.136): Word marks an English document in the Chinese or Japanese its
  writer's computer has, and one a tool made names a Japanese font for all
  of East Asia, and each took 7 to 25 MB of faces nothing was drawn with. Calibri, Cambria, Arial, Times New Roman and Courier
  New are drawn with the faces as wide, letter for letter — Carlito, Caladea
  and Liberation —, which both engines know by name: lines break where they
  do in Office, and the file keeps the fonts' own names. Fonts none here is as
  wide as are drawn in the nearest face, which the engine is handed under
  their names too (`near` in `ui/fonts.js`, `ui/face-names.js`): Georgia,
  Palatino Linotype and the like in Caladea, Garamond in Liberation Serif,
  Verdana, Tahoma, Trebuchet MS, Segoe UI and Aptos in Noto Sans, Consolas in
  Liberation Mono. They were drawn as Calibri, serifs or not. One the person
  sets something in later is handed over at once, a Korean font's face with
  it, and in a spreadsheet too; a PDF or a picture made of the file meanwhile
  waits for it (`fontsHanded`). Hangul and the
  Chinese characters among it are drawn in Noto Sans KR and, for the fonts
  with serifs (바탕, 함초롬바탕, 명조), Noto Serif KR: the engines draw text in
  a font they haven't in the face of the kind its name says (Leafen's patch,
  `craft-patches/`, 1.0.29). That is its Hangul alone: its Latin letters and
  numbers they drew in what stands for any font, so a date in 맑은 고딕 had
  numbers with serifs where the file's default is Cambria. Each Korean face is
  handed under the names of its kind too, the most used and those the file
  names (`koreanNames`, `namesFor`), and draws the whole of a run; numbers in
  one bring it as Hangul does (`inSerif`). In a font whose name says none, as
  Arial, the presentations draw it in Noto Sans KR where they have it, so a
  deck with Hangul has it always, or a word in 바탕 had every title in serifs;
  the word processor in the first font handed to it, so a document gets Noto
  Sans KR
  first where any of its Hangul isn't in serifs. The word
  processor had the Hangul app's WOFF2 copy of Noto Sans KR until 1.0.20,
  which has no Chinese character: they showed as boxes. Japanese is drawn in
  Noto Sans JP, Chinese in Noto Sans SC or TC, by whose characters they are:
  the language the file marks or names a font of, where its set has them all,
  else the first whose set has (`ui/east-asian.js`). Beside Hangul or kana,
  only those the faces of these lack ask for one more; where some of it is set
  in Mincho, Song or Ming, Noto Serif JP, SC or TC too, first where most of
  it is, and the plain face after it either way. The package doesn't carry those three (about
  50 MB): `ui/fetched-fonts.json` lists each file's place among the
  package's, its maker's address at a fixed commit, its size and SHA-256,
  and the server reads it from there the first time a page asks for it,
  keeps it when it is those bytes and serves it as the package's own
  (`leafen-drive/drive/engine_fetched.go`, 1.0.27) — the page never asks
  elsewhere; a server that can't reach it answers that it has none, and
  the plain face draws the text. Each lists the languages whose files want
  it, and a server set up in one of them reads it ahead
  (`ReadFontsAhead`). A file waits for all its fonts, their progress shown,
  unless they stop coming for half a minute; one whose fonts couldn't all
  be had says so in a line (`failed`, 1.0.28). Where a file has more than one of Korean,
  Japanese and Chinese, the one most of its text is in comes first. A file
  with none of them gets the face of its person's screen language, where that
  is one of the three, and nothing otherwise but where it has a sign the
  engine's own faces lack (㎡, wide letters; in slides → and ■ too), which
  Noto Sans KR draws. Beside another's letters, that of the person's language
  is read ahead once the file is open. These faces are megabytes each, of
  thousands of letters few files have, so the ones the package carries are
  kept twice: whole, and in `common/` beside it with the letters most used
  alone (`ui/common-letters.js`: Korean's 2,350 syllables and those a
  syllable is on its way to them, the first two levels of Japan's, China's
  GB 2312, the first level of Taiwan's), a third of it or less. A file with
  none but these is opened with the second — a Korean document reads 2.3 MB
  of fonts where it read 8, a Japanese one 4.7 for 8.3 —, one with others with
  the whole one. Its other letters come with the whole face as one of them is
  written, or found in the file as it is kept (`drawSaved`). An engine is
  handed that beside the first, under the same names, so that no list of fonts
  names another; the first says it is a little heavier than it is (Medium,
  SemiBold), so the engine draws in the whole one from then on, as the nearer
  to the weight a text is set in, and a rare letter is in the face of the
  others beside it. The whole ones are read ahead once the file is open, and
  handed to a presentation, whose slides' small pictures aren't drawn again as
  a face comes, unless the line saves data or is slow. A spreadsheet's cells
  and its print have the whole ones. Where files are chosen, the fonts most
  files in the screen's language need are read ahead (`readAhead`): its
  script's face and the faces as wide as Calibri, Arial and Times New Roman;
  and the engines, the kind's of a home first, one after another and each
  only where the browser hasn't it yet, unless the line saves data or is
  slow (1.0.45).
- A spreadsheet's cells (`cellFaces` in `ui/fonts.js`): its engine draws a cell
  in the one face handed under its font's name, its regular one, and thickens
  and slants it itself; a letter that face hasn't it has the browser draw in
  the computer's own font. Hangul in Arial or Calibri came out bold on a Mac,
  bold or not. So the faces of a workbook that has Hangul, kana or Chinese
  characters, or whose person or fonts are of one of these languages, are
  handed again once it is open: each font's Latin letters, kerned as they were
  (`ui/kerning.js`), put over an East Asian face's own in the page
  (`ui/cell-face.js`), and a Korean font's own face with its lines as near as
  Arial's. Opening doesn't wait for them. The engine keeps one face of a
  family, that nearest to regular: the faces a workbook opens with say they
  are light, and those with East Asian letters take their place. What it draws
  of its own — the formula bar, the sheets' tabs, charts, its windows — is in
  its own faces still, and the computer's.
- Other scripts: the word processor and the presentations also get, as
  TrueType, the Noto face of each other script a file's text has —
  Devanagari, Thai, Arabic (Naskh; Nastaliq where the file is Urdu, Noto
  Sans Arabic first where it names Tahoma, Segoe UI or a Persian sans font
  such as B Yekan), Hebrew, Ethiopic, Bengali, Gujarati, Gurmukhi, Kannada,
  Malayalam, Tamil, Telugu, Sinhala, Khmer and Myanmar — and that of its
  person's screen language, for what they type, and draw those letters in
  them wherever a run names a font without them (Mangal, Nirmala UI, Arial,
  Calibri, none). Thai, Hebrew and Devanagari also get a face with serifs,
  Noto Serif Thai, Hebrew or Devanagari, where the file names a font of that
  kind (Angsana New, David, Kokila…), and Arabic Naskh beside the sans face
  where it names a Naskh font too (Traditional Arabic, B Nazanin…): the
  engines draw each such font in the face of its kind (1.0.29).
- Emoji and signs: a file whose text has emoji also gets Noto Color Emoji,
  which both engines draw in colour as it is (its COLR tables) — skin tones,
  joined ones and flags too —, and one with a sign their own faces lack (➢, ☒,
  ♞; in slides ☐ and the frame of 1️⃣) Noto Sans Symbols 2. A file without
  them asks for neither. The word processor draws one whose plain form is a
  sign (❤️, ☀️) as that sign, and ❤️‍🔥 as the two it is joined of.
- What is written once a file is open (`ui/written-letters.js`): an emoji
  picked, or a word in a script none of the file's faces has, typed or pasted,
  drew as boxes till the file was opened again. The fonts such letters need
  are read and handed over as they are written (`filesWritten`), the regular
  face first and the bold one after it, and once the writing rests those of
  the kind of the font they are set in; the engine then draws them again — the
  presentations, which keep a slide's picture till it changes, by its size
  going off by a hair for one frame. Till they come the letters are blank, not
  boxes: the engine is handed a face of blank letters made in the page, the
  heaviest there is, which it looks for a letter in last
  (`ui/waiting-face.js`); one that can't be had shows as the box it is. The
  presentations and the spreadsheet write down a letter still being put
  together — Korean, Japanese, Chinese — as they take a font, so it is taken
  from them for as long, and given back before the next key
  (`ui/font-handed.js`). The face of the first of Korean, Japanese and Chinese
  the browser is set to is read ahead once a file is open, as is the emoji's as
  its window opens (`control.wordsSoon`).
- Emoji Word wrote (`ui/word-emoji.js`): Word keeps an emoji it put in itself
  twice, in a form of its own and as text, and the font it is in so too. The
  word processor reads the text but not the font, which a save left out of the
  file. It is handed both plainly.
- A new document's lines: a line grows to the tallest font it is drawn in,
  so Hangul typed after Latin letters pushed what is below it down. A document
  made new (`templates/blank.docx`, the document home's templates) says by a
  document variable, `LeafenLineHeightFromRunFont`, that its lines go by the
  fonts its text names, which the word processor (0028 of `craft-patches/`) and
  the light view read. A file without it, or one another program saved without
  it, is laid out as before, its text and look the same.
- Saving: the engine's Save, Ctrl+S and the bar's Save hand the file over,
  and it goes back through Leafen's save in its own format (a save over a
  newer version offers overwrite, save as a copy or open the latest). The
  bar says what Leafen has (`ui/saving.js`): an engine counts its document
  saved the moment it hands it over. Ctrl+S is the bar's Save too, and not the
  engine's: with a comment being written the word processor let its card go at
  the key and saved nothing (`ui/writing-done.js`). An export to PDF prints (the engines'
  Print hands one over too); other exports and copies download through
  Leafen (`downloadFile`, at the person's press), and a Leafen without
  downloads for apps says where to get the file. The word processor's and
  the spreadsheet's Print (and the spreadsheet's Ctrl+P) load the PDF they
  make in a hidden frame of the page to print it, which the app's frame
  can't: the page takes that PDF and Leafen prints it (`ui/craft-host.js`).
  The spreadsheet's PDF is set in the standard fonts, not embedded, and
  measured by them: Helvetica is a tenth wider than the face Calibri is drawn
  in, so a column fitted to its words on the screen had its last letters cut
  off, a number lost digits it has room for, and a cell on several rows had
  more of them. Before Leafen prints it, each cell's text is set anew in the
  faces it is drawn in on the screen (`ui/font-files.js` `cellsDrawnIn`), the
  part of each the text draws embedded, at its own widths and as closely
  kerned. The engine clips each cell's text to the cell, so a block of text is
  found its cell by its place: the print preview says which columns and rows a
  page prints, and the workbook as JSON how wide and high they are and what
  each cell's font, alignment and format are (`ui/pdf-blocks.js`,
  `ui/pdf-book.js`). By the rules the engine draws the screen by, tried
  against it on the screen, a number in the General format has the digits its
  cell has room for and a text is broken into the same rows
  (`ui/sheet-words.js`); it stands at its cell's start, middle or end again,
  what an accounting format fills its cell with between, its underline and
  strikethrough along it (`ui/pdf-set.js`, `ui/pdf-kit.js`). A bold or italic
  cell is set in the bold and italic faces, which are a little wider than the
  plain one the screen thickens and slants, and made narrower where they have
  no room. A letter those faces lack goes in the first of these that has it:
  Noto Sans KR, Noto Sans, Noto Sans Thai and Noto Sans Devanagari.
  Text of no cell — a chart's, a page's head and foot, the row and column
  headings — and that of a sheet this can't place (one laid out from the
  right) stays where the engine put it, in the Liberation face as wide as its
  standard font. The engine sets every letter those fonts lack in one more, of
  the Chinese collection (Adobe-GB1), full-width: it has no Hangul and lacks
  the kanji and traditional characters outside the simplified set, so those
  printed blank, and Cyrillic and Greek came out an em apart, Thai and
  Devanagari not at all. Such a letter outside a cell goes in the first of
  the four fonts above that has it — a word of Latin, Greek or Cyrillic in the
  first that has all of it — each line kept where its alignment puts it, its
  underline and strikethrough moved and shortened with its text
  (`ui/cff-font.js`, `ui/pdf-embed.js`, `ui/pdf-lines.js`). The letters are
  set one after another as each font draws them alone, but Devanagari and
  Thai, whose letters join, reorder and stack, as the font's own rules shape
  them: Devanagari's joined consonants, its vowel sign written before the
  consonant and the reph above the next, Thai's tone marks raised above a
  vowel above — each glyph where HarfBuzz (harfbuzzjs, loaded only for a
  print with such letters) puts it, and the words they stand for kept in
  their order for a viewer that copies or searches them (`ui/pdf-shaping.js`).
  A letter
  none has is set in the Korean collection (Adobe-Korea1) if its run has
  Hangul, else the Japanese one (Adobe-Japan1) if it has kana or is a
  Japanese kanji outside the simplified set, else it stays in the Chinese
  one — all in an update appended to the PDF (`ui/pdf-fonts.js`,
  `ui/pdf-pieces.js`). The fonts are read as a sheet first needs them; those
  with TrueType outlines are embedded with the same outlines as CFF has them
  (`ui/latin-face.js`). The engine sets the letters its standard fonts lack in
  one face, a bold or italic cell's too, though it sets the cell's other
  letters in the standard fonts' bold and oblique faces: a run takes the style
  the standard-font letters beside it show, or, with none (a word of Hangul
  alone), its cell's (`ui/pdf-cells.js`). A bold run is set in the fonts' bold
  faces, read the first time a print has one, its letters they lack filled and
  outlined; an italic one with no italic face leans 12°, as the oblique faces
  do. The spreadsheet counts what is being typed into
  a cell only once the cell is entered, and its Save does nothing until
  then, so the page holds it as not saved and enters the cell before saving
  (`ui/cell-editing.js`). A save the page makes by itself ends no cell: it is
  made under one opened and not typed in yet, which stays open with its caret
  (`ui/open-cell.js`), and waits for one that is typed in. Keys go to what shows: the editor once it shows,
  else the light view they scroll, also when the frame gets the focus back,
  as after the question about a newer version. Leafen tells the page as it
  gives its frame the focus (`ui/frame-keys.js`), which a browser tells a
  frame of another process only as the first key comes, so that the first
  letter typed is in the file. Before anything in the window
  is typed or pressed, Escape closes it (`ui/closing-key.js`). The spreadsheet
  makes its letters ready anew once a cell gives the workbook a look it had
  none of (a first date, share or bold cell), and looks at no key in the
  drawing it does so in; it is handed the next key once it has drawn all it
  still had to (`ui/late-keys.js`). The presentations take what is written in
  the notes only as their pane is left, and say nothing of it till then: it is
  told as a change as it is written, and put in before whatever saves, shows or
  prints the file, the caret and what was chosen where they were
  (`ui/notes-kept.js`). Each such putting in is a step of the engine's, and a
  file is kept on the device several times a second as it is typed in: what is
  written till a rest is one step to undo all the same (`ui/one-step.js`). The
  field in their pane is as tall as its words, and
  under it nothing takes a press: one there is given at the field's foot
  (`ui/notes-pane.js`).
- Safari on a Mac, and the Mac app with it, tells of no letter being put
  together in Korean: each key writes its letter over the one before it, in the
  engine's hidden box. The engines empty that box as a cell begins to be typed
  in, as Shift goes down and as the notes are put in the file, and the letter
  came apart (나라 as ㄴㅏ라, 있다 as 이ㅆ다): it stays in the box, and the engine
  takes the one it wrote back once another is written over it
  (`ui/letter-kept.js`).
- A field of the engines' own takes Ctrl+U, K, H and W as a terminal does, and
  takes words away by them: what was in a slide's notes before the caret, an
  entry not yet in its cell. They go to the engine only where no such field is
  written in (`ui/pane-keys.js`).
- The spreadsheet passes over ⌘B, ⌘I, ⌘U and ⌘⇧X while a cell is being written
  in, and knows ⌘⇧X on a Mac alone. The keys do what the toolbar's buttons do:
  the cell being written in, or those chosen, have the look, and a protected
  sheet's refusal is told. The engine gives a look to a whole cell, and has no
  way to give one to the letters typed next alone (`ui/cell-looks.js`).
  With a chart, a picture or a shape chosen over the cells, the engine goes on
  taking the keys that are for cells for the one chosen before, behind it or
  out of sight: ⌘B made it bold, ⌘9 hid its row, and a letter began to write
  over it. There a look goes to the cell with a chart chosen, which is let go
  of for the cell to be seen, and to nothing with a picture or a shape; what
  else a key does to cells it doesn't, and says so, and a letter goes nowhere.
  Once another cell is chosen, by a name, by finding or by a key, or the
  formula bar is pressed, it is let go of, and what is typed goes there; the
  engine keeps it chosen, and would have it seen so (`ui/over-cells.js`). The
  office's toolbar and menus go by the same. After a press that may be on one,
  or a double press, which opens what it is on, what is typed waits till the
  engine has drawn whose it is: the cell behind had it, over what it held.
- What is written in a cell is entered by a press on another cell alone. By any
  other the engine left it open and took the keys from it, and what was typed
  next went nowhere: by the letters of the columns, the numbers of the rows and
  the button for a new sheet it is entered too, and by a bar or an empty place
  it is written on. The right button does what the left does there first, and
  then brings the menu of what is chosen by then; in a formula that takes a cell
  next it puts the cell in, and brings none (`ui/pressed-while-writing.js`).
- After a press on what isn't a document's words (a picture's or a table's
  handle, a column's line, the scroll bar, a comment's card) the engine's
  canvas has the browser's keys and reads no words: the document is given them
  back, what is chosen left as it is, unless one of the engine's windows, a
  comment being written or a field of the page's has them
  (`ui/keys-after-press.js`).
- The bars a file is scrolled by are drawn on the engine's canvas, which took
  the keys as they were pressed: a comment in the page's own card, the words
  looked for or the file's name ended there, and what was typed on was written
  in the file. Whatever of the page's has the keys keeps them (`ui/bars.js`).
- The word processor's own boxes, a comment's card and the list of them all,
  have the keys only while they are drawn, and till anything else is pressed:
  what was typed on after the document was scrolled was dropped, or written
  over the words commented on. The box is pressed where its caret was, and
  brought back into view with the next key, once the scrolling is over; what is
  typed meanwhile waits (`ui/written-beside.js`). The last card of many close
  together is put under the view's foot, where nobody sees what is typed: the
  first key brings it in sight. Words typed right before a
  letter put together out of several keys are drawn first: a drawing with both
  in it drops them from such a box (`ui/late-keys.js`).
- A press on the body of a document's page goes into the body, whatever note,
  header or footer is being written: the engine looks for the place pressed in
  what the caret is in alone, so the caret is put in the body first
  (`ui/body-press.js`). The Enter that ends the name on a sheet's tab, or in
  the box beside the formula bar, is not the cells' too (`ui/name-fields.js`).
- A note, a header and a footer are drawn on a document's pages as they are
  printed, and in no other of its views, where the engine puts the caret in
  them all the same: the print layout is turned on as one is begun, and as it is
  turned off the caret goes to the body first (`ui/drawn-notes.js`).
- A formula begun on one sheet with a cell of another pressed for it goes on in
  the formula bar, which alone has the keys on every sheet: it is entered or
  given up there, and its own sheet is shown again
  (`ui/formula-over-sheets.js`).
- The engines count a double press by their own clock as they hear of it. Where
  the page was busy, they are shown the time the browser says each press was
  made at (`ui/presses-as-made.js`).
- The end of a press waits where the engine is asked what was pressed, and the
  mouse's moves went to it meanwhile: with the button down still, to it, it chose
  all that the mouse came past, a slide's whole notes, or took a shape along. A
  move made with the button up waits for the end of the press now, and the press
  goes before its end (`ui/moves-in-order.js`, `ui/press-on-words.js`).
- The browser tells of a finger as a pointer and as a touch, and the engines
  count the two for a double press where both come in one drawing: on a slide
  what was typed after one press took the place of a word, and two presses chose
  a document's paragraph and seldom opened a cell. They hear of a finger as the
  touch alone, and draw it before it is let go of (`ui/finger-once.js`); a
  finger's press on a shape's words puts the caret there as the mouse's does
  (`ui/press-on-words.js`).
- A finger that went over a document or a presentation was taken for the mouse
  with its button down: it chose the words it came past, took a picture along or
  gave the slides another order, and scrolled nothing. The engines have a
  finger's press only once it is known for one, and one that goes on turns the
  wheel where that scrolls: a document's pages, a slide larger than its view,
  the slides in their list or in rows, their notes. What is chosen goes with the
  finger still, and one that rests on a word chooses it. Two fingers zoom as far
  as they go apart (`ui/finger-scrolls.js`); a spreadsheet's engine does all of
  this itself.
- The engines turn by the wheel what is under the mouse where they last heard it
  move, and in a file just opened never did: they are told where it is first,
  and after a press of the page's own (`ui/presses-as-made.js`).
- The word processor brings the caret back into its view with nearly every
  command, one that only asks something too, and the office asks as a document
  is written in and saved: where the caret is out of view, a question is given
  between two scrolls drawn in one go, so that a person reads on where they
  scrolled to (`ui/view-kept.js`). What the page presses in the view itself, as
  the card a comment is written on in, it presses between two such questions
  and never in the middle of one.
- On a Mac the word processor and the presentations take ⌘ and an arrow for
  Ctrl and an arrow, and ⌥⇧ and an arrow for a heading's level: each is given
  to them as the key they do what a Mac does by (`ui/mac-arrows.js`). ⌥ and Alt
  themselves they aren't told of (`ui/alt-keys.js`).
- An engine does what a shortcut says and leaves it to the browser all the
  same, which goes back a page by ⌘[ and gives the keys to the address by ⌘L.
  The browser is kept from those of each engine's list (`ui/own-keys.js`;
  `ui/engine-keys.js`, made of the command table by
  `office-web/scripts/engine-keys.mjs`), by the rule the office's menus go by
  (`shared-web/src/editorsKeys.js`): not from copying and pasting, which
  it does only as the keys are pressed, nor from its whole screen.
- What a sheet's protection allows goes back as the file had it
  (`ui/sheet-protection.js`): the spreadsheet's engine writes objects, links
  and scenarios shut, whatever the file said of them.
- The word processor's web build (0.22.0) asks its own clipboard for what a
  paste brings and has nothing in it, and the presentations' (0.20.0) pastes
  twice, its own last copy and what the browser brings: the words and HTML of
  the browser's paste event go to the engine's paste command instead, once
  (`ui/pasting.js`), but for a paste into one of its boxes. None of the three
  web builds puts in a picture pasted — a screenshot, an image copied on a
  page —: the same file has the engine's Insert › Picture put it in, over the
  cells in a spreadsheet. Words that bring a picture of themselves along, as
  office apps copy them, stay words.
- A picture let go over the page is put in as one pasted is: the word
  processor put it in place of the picture put in before it, and the
  spreadsheet opened it as a workbook of its own, in front of the file's. And
  a photo goes in upright whichever way it comes, the engines' own ribbon
  among them: they take its pixels and not the mark its camera leaves of which
  way up it was held (`ui/pasting.js`, `shared-web/src/uprightPicture.js`).
- A paragraph pressed three times is chosen with its end, and the word
  processor and the presentations write over that too: the next paragraph was
  drawn up to what was typed. What is typed, put together, pasted or put in by
  a menu over one chosen so, a line or a column break among them, leaves its
  end (`ui/chosen-by-press.js`); a page's break ends it itself. Deleted, cut
  and copied it goes whole, and one pasted whole takes its place whole. So
  does the space after a word pressed twice, which the word processor chooses
  with it. A shortcut of Ctrl and Alt is none of these: only AltGr, which a
  computer may tell so, writes a letter (`ui/alt-gr.js`).
- What comes while a paste, a copy or a cut is on its way waits for it, and is
  given in its order (`ui/keys-held.js`): presses as many in a row as the
  person made (`ui/presses.js`), and what is typed after them once all else
  that is done of them is. As the page is left all of it is given at once, and
  what something had asked the engine first is done unasked: the engine
  answers nothing more by then, not even with a picture made for it. The
  browser's keys stay in the box the engine reads typing from all the while:
  between two places that take words it had them on its canvas and back, which
  parted a syllable being put together (`ui/box-keeps.js`).
- In the presentations the first press on a shape's words, a cell's or those of
  a shape in a group only chose it, and what was typed took the place of all of
  them. It puts the caret where it was pressed, as in a text box; beside the
  words and on the edge the shape is chosen, and dragged it is moved
  (`ui/press-on-words.js`).
- Words chosen in a document or in a presentation's text are dragged elsewhere
  in it: the engines took the press on them for one more press, and chose what
  was dragged over. A press where they stand, and no other, is kept from them
  while the button is down (`ui/dragged-words.js`). Not moved, it is theirs as it
  is let go of, and nothing is asked of them first: having asked, they chose the
  words again after the press, and the next letter took their place. Moved, a
  caret of the page's own shows where the words would go, and the engines' cut
  and paste move them (`ui/moved-words.js`): one step to undo and to do again
  (`ui/one-step.js`), and nothing of it is on the clipboard
  (`ui/copied-before.js`).
- The presentations' engine takes each Korean syllable for a word. Pressed
  twice, a word with Korean in it is chosen whole, with its ending and its
  numbers, and the keys that go, choose and delete by the word go by it
  (`ui/korean-words.js`).
- With nothing left to undo or to do again the spreadsheet drew an English line
  naming its command over the sheet, and the presentations in the row under the
  slide. The engine is asked first, and isn't handed the key where there is
  nothing; what is typed next waits, and an undo in a cell being written or in
  a box of the engine's own is the engine's still (`ui/undo-keys.js`).
- What the spreadsheet refuses by itself (a letter in a protected sheet, a part
  of an array, a name that is none) it says in a window of its own, in English.
  The window closes as its OK would close it, and why is told by a name, which
  each screen says in the person's language; a line without a name stays in the
  engine's window (`ui/engine-refuses.js`).
- The word processor checks the spelling of English alone, and goes by the
  language a file says its Latin letters are in, which files of languages in
  other letters say is theirs: no English word among the Korean, the Russian or
  the Arabic was checked. It is handed the file with English said of them, and
  a save says what the file said (`ui/latin-words.js`). An English word with a
  Korean, Japanese or Chinese ending it took for one wrong word: those whose
  English is right are taken for known while the file is open, and the browser
  keeps none of them; one with an ending of more than a letter isn't told from
  a wrong one, and is let be. A check that ends with words left out of it says
  so (`ui/spelling.js`).
- What the spreadsheet handles differently in a file (an Excel extension it
  drops, such as LibreOffice's calculation setting, or a data bar it draws
  plainer) it says in a message that takes every key and in a bar above the
  sheet, in its own words. Both close as the file opens (the engine closes
  them when asked; a message it can't close takes an Enter once the editor has
  the focus), here and in the drive's office screens, so the first keys go
  into the sheet (`ui/opening-message.js`), and what they are of is said in
  the person's language: what a save leaves out, and what stays in the file
  and doesn't work here (`ui/opened-unlike.js`). What no one would miss isn't
  told of; a line it doesn't know is, as one that may lose something.
- What the engines don't write back is kept (`ui/keep-parts.js`): an
  engine's Save writes some parts afresh from what it read of them — the
  word processor the theme (its fonts for each script, its gradient and
  effect styles) and the styles' links to the theme's fonts and colours,
  which become fixed ones; the spreadsheet the theme's gradient and effect
  styles and the file's category and the date it was made (formatting on
  part of a cell's text it keeps with the cell, draws and prints, by the patch
  `craft-patches/gridcraft/0005-…`). So once the engine has the file open, the page has
  it save the file untouched, which goes nowhere, and on each save
  compares: a theme, or the word processor's styles, written as then goes
  back as the file had it, while what points at the styles still finds it;
  a property the engine never writes is carried over (the date it was last
  changed made now's); a cell formatted in part is the engine's to keep,
  as it keeps the runs with the cell — wherever it goes, apart from every
  other cell of the same text — and a format given to the whole cell
  reaches its runs, as in Excel; one whose runs the engine couldn't read,
  which it writes plain, gets its formatting back where its text and look
  are written as then, followed to where a row or column put in or taken
  out, a cut and paste, a sort or a sheet's new name took it, and no other
  cell takes it for holding the same text (`ui/cell-runs.js`,
  `ui/moved-cells.js`). The file as it was and
  the untouched save are read once; a save reads only itself, the browser
  packing and unpacking its parts, which are put together in one step
  (`ui/zip-parts.js`), so a big workbook's saves don't hold up the page, nor
  wait for one that is busy. The drive's office screens
  (`office-web`) keep their saves the same way.
- What the spreadsheet still drops — formatting on part of a cell's text
  where the person changed that cell's text — the page asks about first, naming
  the cells, and again whenever another such cell is changed after a save
  (`ui/keep-original.js`), keeping the original by default, the changes going
  in a copy right below it (`saveFile` with `copy`), or over the original as
  chosen, whose file as it was stays in the version history. A Leafen that
  can't keep a save as a copy (`context.file.canSaveCopy`) offers saving over
  it or not saving, not saving first. Where the untouched save couldn't be
  had, it asks on the first save of any workbook with such formatting, as
  before. The word processor and the presentations keep such formatting.
- The light view: someone who may change the page sees the file with
  Leafen's file preview's light view (`internal/app/documentpreview`, put in
  the package as above) while the engine loads under it; once the
  engine has the file open and the person rests (no key or button held, no
  scrolling, no words chosen), it takes the view's place with what was read
  still in view — the paragraph, the sheet and its cells, the slide
  (`ui/handover.js`), and the keys go where the person had pressed in it
  (`ui/pressed-place.js`): the cell, the place in the paragraph, the object of
  the slide. The drive's office screens, whose light view stands where the
  editor will, scroll the editor to what is read, line for line and row for
  row, its caret and chosen cell left be (`ui/read-place.js`). Words picked
  meanwhile, some of a paragraph's or of several, and a sheet's cells dragged
  over are picked in the editor too, and Delete, a letter, a shortcut and a cut
  are done to them alone; where the editor can't have them so, to nothing.
  What they typed meanwhile goes in there first, each word where it
  was typed (`ui/typed-ahead.js`, by `ui/keptKeys.js` and `ui/editorTakes.js`,
  the office's own, kept in `shared-web/src`); where the place isn't to be found it waits, and the bar
  says so, till the editor is pressed. It counts as unsaved from its first
  letter, so that closing asks. What is typed before the frame itself is there
  Leafen's window keeps, and hands over with the keys (`ui/frame-keys.js`). A
  new or empty document, with nothing to show, waits for the engine instead. A phone, someone who may not change the page, a
  browser with neither WebGPU nor WebGL2 and a file the engine couldn't open
  read with the light view alone; a wider touch screen and a narrow window
  read first, with the editor a press away. A sheet in the light view zooms
  from the bar above it, as Leafen's preview does from its head
  (`ui/sheet-zoom.js`); the editor has its own zoom. A document's and a
  deck's text in the light view is drawn in the faces the engines draw it
  with (`light-fonts.js`, by `fonts.js`'s `facesNamed`): Carlito for Calibri
  and the other faces as wide as Office's, and each East Asian font's face of
  its kind and country, its East Asian letters ahead of the Latin font named
  beside it and its Latin ones as the engines draw them, in Carlito or its
  own, fetched as the text drawn wants them — so its lines break where
  the editor's do, and the engine takes its place without moving them
  (1.0.47). The drive's preview, which reads with this package, draws so
  too, and so does the pages' file preview frame, which hasn't the package
  beside it: the page that frames it names where the package's files are for
  the person (1.0.50). Where a page knows the kind of file before it has come,
  the light view's modules and what draws that kind are asked for at once and
  ahead of what else the page asks for (`light-ready.js`, 1.0.50). What draws
  the kind is asked for before the modules, a sheet's view only for a sheet,
  and a deck's first slide is drawn first, the slides after it as they come
  into view (1.0.64).
- One of each control over a page's file (`ui/engine-title.js`): the engine's
  title row — the file's name, a switch to save by itself, its own start
  screen, Save, Share and the way to its makers — is cut away, as the window in
  Leafen around it names the file, downloads it and has the one Save; undo and
  redo stand in the bar over the engine. While the engine shows its File
  screen, one of its windows or a slideshow, all of it is shown.
- A font chosen in a document opened over a page (`ui/font-list.js`): the word
  processor lists its fonts by a thread, which a browser gives it none of, so
  its ribbon's font box and the one of its Font window say for good that the
  fonts are loading. The bar over the engine has a list of the fonts the
  office offers, which shows the one the text is in and puts the one chosen on
  it. The office's own page has its toolbar and a Font window of its own.
- What an engine shows (`ui/engine-shows.js`, `control.shows`): no engine
  tells of its File screen, its windows or a slideshow, and each question to
  one has it draw itself over, two to five times. So whoever has to know — the
  title row above, the office's own page — is told by one place, which asks
  after what may change it (a key, a press, a command, the page come back to,
  another size) and never by a timer that goes on: a file left open is not
  drawn, but for what the engine draws by itself (the word processor its
  caret, and a comment's card in sight all the time).
- Inside Leafen (`ui/outside.js`): the engines' buttons to their makers'
  community, site and source go nowhere, a link in the document opens in a
  new tab once the person agrees, and the engines' Open — which would put
  another file in place of the page's — closes with a word on where files
  open. The engines start in the person's language and Leafen's theme where
  they take them: the word processor and the spreadsheet the language
  through their own commands (`fitLanguage`), the presentations the
  dark theme through theirs (they have no catalogs: the page hands their
  empty notes field the original's words in Korean, 발표자 노트를 추가하려면
  클릭하세요., and leaves their own in English). The word
  processor records new comments and tracked changes under the person's
  display name and its initials (`context.file.author`; the drive's office
  screens hand the same name), and the spreadsheet the comments and replies
  the person writes under that name, which it reads from the page's address
  only as it starts — the name is put there before it starts and taken out
  once it has; the presentations, which keep it in their own preferences and
  take it by no command, have it written there as they start, under the page's
  own cover (`ui/comment-names.js`). A presentation's file has each comment
  twice, and the older of the two, which other programs read, says when it was
  written by this device's clock (`ui/comment-times.js`). A file says the
  account each comment was written by, its number and nothing else of it
  (`ui/comment-writers.js`), and what someone said is theirs to take away: the
  engines' own lists of the comments let anyone, so what was done there to
  another's is put back (`ui/their-comments.js`). In a document
  the word processor counts the marks a comment begins and ends at as letters
   nobody sees: a key that goes by letters is put past them first, and what is
   taken out or written over from before a comment's words on into them, or from
   them on, leaves the comment on the rest of them (`ui/comment-marks.js`, which
   has what goes from `ui/marked-letters.js`), undone as one
   (`ui/steps-together.js`); and a comment left with one of its two all the same
   is saved with both (`ui/comment-ends.js`). One whose words are all taken out
   stays with the engine, for them to be put back, and goes into no file, with
   the answers to it (`ui/loose-comments.js`). Nor does the picture of the first
   page a file may have, which the engine would take along as it was before the
   changes (`ui/first-page-picture.js`). It writes a link,
   a new table, a note, a caption, a header's words and a heading by the name
   of a style alone; the engine is handed a file with those styles, and a save
   has the ones its text uses, or points at the file's own of that name, as a
   word processor in another language numbers its styles
   (`ui/built-in-styles.js`). A presentation's table that names no style has
   no lines; its engine takes it for one of the style "Table Grid", so it is
   handed the file with those tables naming the style that has nothing, and a
   save has them name none again (`ui/unstyled-tables.js`). The engines name
  themselves in a file, as the program that made it and as a theme nobody
  has named; a save has Leafen's name there (`ui/own-names.js`). What
  the spreadsheet's own windows would write over what someone else said on a
  cell goes under it as a reply (`ui/said-on-cells.js`). The word
  processor's Zotero tab is hidden — its commands reach the Zotero desktop
  app, which the frame can't —, and so is its tabs' Share button, which opens
  the engine's own export where the page shares the file, the presentations'
  own presenter window stays shut as a slideshow starts, and a document the engines' File › New (or
  one of its templates) opens beside the page's file closes as it opens,
  with a word on making new documents from Leafen's Library → Documents
  (`ui/engine-fit.js`).

## Engines

`ui/vendor` holds the engines built from their releases' tags, and Noto Sans
KR, put there by
`node office-editor/build-craft.mjs <work folder>`, which builds
each as its release did (`trunk build --release` with the release's version,
date and commit, and the craft-i18n and craft-fonts commits it took) but with
serde_json 1.0.157 in place of the 1.0.154 their lockfiles pin, which has
known vulnerabilities, and Leafen's patches applied on the tag
(`craft-patches/`, whose README lists each, why, and whether it was offered
to storytold; each build keeps those it was built with in `leafen-changes/`);
the About window's credits are the tag's, as the
release's refreshed list isn't kept. The other fonts were taken from their
release archives as they are (each archive's SHA-256 in
`scripts/vendored-libraries.json`), but for those in a `common/`, which
`node office-editor/build-common-fonts.mjs <python with fontTools>` makes of
the whole ones beside them — those of the scripts beside Latin,
Noto Sans Thai and Noto Sans Devanagari as their releases publish them on
`notofonts/notofonts.github.io` (commit
`a8831931a4448acfd28a3a2f21b128146e83a3a4`, each file's version the
release's):

| Folder | From | Kept |
| --- | --- | --- |
| `wordcraft-web-0.22.0` | WordCraft's tag `v0.22.0` (commit `e059dd7ec2d5477a367195d7789ad085a39a8368`), with craft-i18n `02f5956811881daad9ea25c87501671b1e140a97` and craft-fonts `b076417b5880bd4154bd22f00695b1d28c6bea83`, with the patches in `craft-patches/wordcraft/`, on craft-i18n those in `craft-patches/craft-i18n/` and on craft-libs those in `craft-patches/craft-libs/`, listed in `craft-patches/README.md` | the glue module and its snippet as built, the WebAssembly zstd-compressed, `LICENSE-APACHE`, `LICENSE-MIT`, `NOTICE`, `ATTRIBUTION.md` and the licenses of the fonts it carries (`licenses/`), and the patches (`leafen-changes/`) |
| `gridcraft-web-0.20.0` | GridCraft's tag `v0.20.0` (commit `fc9fd456b70041e7beced6d295085b83349c3ea3`), with the patches in `craft-patches/gridcraft/` (0001 to 0015, listed there) | the glue module and its snippet as built, the WebAssembly zstd-compressed, `LICENSE-APACHE`, `LICENSE-MIT`, `NOTICE` and `ATTRIBUTION.md`, and the patches (`leafen-changes/`) |
| `deckcraft-web-0.20.0` | DeckCraft's tag `v0.20.0` (commit `99f845c691382f9d6e38d224cd19b617ac49096d`), with the patches in `craft-patches/deckcraft/` (0001 to 0008, listed there) | the same, and the patches (`leafen-changes/`) |
| `noto-sans-kr-2.004` | Noto Sans KR Regular and Bold from `notofonts/noto-cjk` at `Sans2.004` (SIL OFL 1.1) | the two OpenType files zstd-compressed, with the license, for the Hangul and Chinese characters of documents and presentations, of a spreadsheet's cells and of its print; and both with their most used letters alone (`common/`), which say Medium and SemiBold; the license, reserving no name, lets them go by the family's |
| `noto-serif-kr-2.003` | Noto Serif KR Regular and Bold from `notofonts/noto-cjk` at `Serif2.003` (SIL OFL 1.1) | the same, `common/` too, for files written mostly in a Korean face with serifs |
| `carlito-1.104` | Carlito from `google/fonts`' `ofl/carlito` at commit `605c9f29dd57` (SIL OFL 1.1, Reserved Font Name Carlito) | its four TrueType files as published, only zstd-compressed, with `OFL.txt` as the license, for Calibri |
| `caladea-1.001` | Caladea from `google/fonts`' `ofl/caladea` at commit `13c010f76605` (SIL OFL 1.1) | the same, for Cambria, and for Georgia and the fonts like it |
| `liberation-2.1.5` | Liberation Sans, Serif and Mono from `liberationfonts/liberation-fonts`' release 2.1.5 (SIL OFL 1.1, Reserved Font Name Liberation) | their twelve TrueType files as published, only zstd-compressed, with the release's `LICENSE`, for Arial, Times New Roman and Courier New, and for Garamond and Consolas |
| `noto-sans-2.015` | Noto Sans Regular and Bold from `notofonts/latin-greek-cyrillic`'s release `NotoSans-v2.015` (SIL OFL 1.1) | the two static unhinted OpenType files of the release archive zstd-compressed, with its license, for Verdana, Tahoma and the fonts like them and for the spreadsheet's print |
| `noto-sans-thai-2.002` | Noto Sans Thai Regular and Bold from `notofonts/thai`'s release `NotoSansThai-v2.002` (SIL OFL 1.1) | the same, and the static unhinted TrueType files zstd-compressed for the word processor's Thai |
| `noto-sans-devanagari-2.007` | Noto Sans Devanagari Regular and Bold from `notofonts/devanagari`'s release `NotoSansDevanagari-v2.007` (SIL OFL 1.1) | the same, and the static unhinted TrueType files zstd-compressed for the word processor's Devanagari |
| `noto-sans-jp-2.004` | Noto Sans JP Regular and Bold from `notofonts/noto-cjk` at `Sans2.004` (SIL OFL 1.1) | the two OpenType files zstd-compressed, with the license, and `common/`, for Japanese |
| `noto-sans-sc-2.004` | Noto Sans SC Regular and Bold, the same | the same, for Chinese |
| `noto-sans-tc-2.004` | Noto Sans TC Regular and Bold, the same | the same, for Taiwan's, Hong Kong's and Macao's Chinese |
| `noto-naskh-arabic-2.021` | Noto Naskh Arabic Regular and Bold, release `NotoNaskhArabic-v2.021` of `notofonts/arabic` (SIL OFL 1.1) | the static unhinted TrueType files zstd-compressed, with the release's `OFL.txt`, for Arabic |
| `noto-sans-arabic-2.013` | Noto Sans Arabic, release `NotoSansArabic-v2.013` of `notofonts/arabic` | the same, for Arabic a file sets in Tahoma or Segoe UI |
| `noto-nastaliq-urdu-4.000` | Noto Nastaliq Urdu, release `NotoNastaliqUrdu-v4.000` of `notofonts/nastaliq` | the same, for Urdu |
| `noto-sans-hebrew-3.001` | Noto Sans Hebrew, release `NotoSansHebrew-v3.001` of `notofonts/hebrew` | the same, for Hebrew |
| `noto-serif-hebrew-2.004` | Noto Serif Hebrew, release `NotoSerifHebrew-v2.004` of `notofonts/hebrew` | the same, for Hebrew a file sets in David, Frank Ruehl or Narkisim |
| `noto-serif-thai-2.002` | Noto Serif Thai, release `NotoSerifThai-v2.002` of `notofonts/thai` | the same, for Thai a file sets in Angsana New and the other Thai fonts with serifs |
| `noto-serif-devanagari-2.006` | Noto Serif Devanagari, release `NotoSerifDevanagari-v2.006` of `notofonts/devanagari` | the same, for Devanagari a file sets in Kokila or Aparajita |
| `noto-sans-ethiopic-2.102` | Noto Sans Ethiopic, release `NotoSansEthiopic-v2.102` of `notofonts/ethiopic` | the same, for Amharic and the other Ethiopic writing |
| `noto-sans-bengali-3.011` | Noto Sans Bengali, release `NotoSansBengali-v3.011` of `notofonts/bengali` | the same, for Bengali |
| `noto-sans-gujarati-2.106` | Noto Sans Gujarati, release `NotoSansGujarati-v2.106` of `notofonts/gujarati` | the same, for Gujarati |
| `noto-sans-gurmukhi-2.004` | Noto Sans Gurmukhi, release `NotoSansGurmukhi-v2.004` of `notofonts/gurmukhi` | the same, for Punjabi |
| `noto-sans-kannada-2.006` | Noto Sans Kannada, release `NotoSansKannada-v2.006` of `notofonts/kannada` | the same, for Kannada |
| `noto-sans-malayalam-2.104` | Noto Sans Malayalam, release `NotoSansMalayalam-v2.104` of `notofonts/malayalam` | the same, for Malayalam |
| `noto-sans-tamil-2.004` | Noto Sans Tamil, release `NotoSansTamil-v2.004` of `notofonts/tamil` | the same, for Tamil |
| `noto-sans-telugu-2.005` | Noto Sans Telugu, release `NotoSansTelugu-v2.005` of `notofonts/telugu` | the same, for Telugu |
| `noto-sans-sinhala-3.000` | Noto Sans Sinhala, release `NotoSansSinhala-v3.000` of `notofonts/sinhala` | the same, for Sinhala |
| `noto-sans-khmer-2.004` | Noto Sans Khmer, release `NotoSansKhmer-v2.004` of `notofonts/khmer` | the same, for Khmer |
| `noto-sans-myanmar-2.107` | Noto Sans Myanmar, release `NotoSansMyanmar-v2.107` of `notofonts/myanmar` | the same, for Burmese |
| `noto-color-emoji-2.057` | Noto Color Emoji from `googlefonts/noto-emoji` at `v2026-09-24-unicode18_0`, 2D v2.057 (SIL OFL 1.1) | its `Noto-COLRv1.ttf` as published, only zstd-compressed, with that folder's license, for emoji |
| `noto-sans-symbols-2-2.008` | Noto Sans Symbols 2, release `NotoSansSymbols2-v2.008` of `notofonts/symbols` (SIL OFL 1.1) | the static unhinted TrueType file zstd-compressed, with the release's `OFL.txt`, for signs |
| `harfbuzzjs-1.6.4` | harfbuzzjs 1.6.4 from npm (HarfBuzz 15.0.0 built for WebAssembly, MIT) | `index.mjs` and `harfbuzz.js` as published, `harfbuzz.wasm` zstd-compressed, and its `LICENSE`, for shaping the spreadsheet print's Devanagari and Thai |

The WebAssembly is kept zstd-compressed, a fifth of its size (WordCraft's
127.6 MB is 28.2 MB, where gzip made it 44.4 MB; the other two 38.8 MB,
10.1 and 9.8 MB, where gzip made them 14.4 and 14.2), at level 19 with a
window of 8 MB, the most a browser unpacks, beside the name the app reads it
at (1.0.46): the server sends the bytes kept to a browser that unpacks zstd
and the WebAssembly unpacked, gzipped, to one that doesn't
(`internal/keptzstd`). The fonts are kept so too (1.0.50): 52.5 MB where
gzip made them 58.5 — Noto Serif KR's two faces 10.3 MB where they were 12.0
—, and the app reads them by their own names, as the server answers them;
those with their most used letters alone are 13.5 MB more. Each build's page and icon stay out:
the app has its own page.
