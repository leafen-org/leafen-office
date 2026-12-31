# Hangul Documents

The office's Hangul engine package: it opens Hangul documents (HWP 5 and
HWPX) with rhwp (MIT, <https://github.com/edwardkim/rhwp>), in the office's
Hangul editor and for a page's HWP and HWPX files. It is the office's own,
not an app: its package lives in this folder (`leafen-app.json`, `ui/`,
`templates/`, carried by `embed.go`), the office serves it to everyone with
the drive (`leafen-drive/drive/engine_packages.go`), and `ui/app.js` is the whole
screen. Before 0.10.0 it was a built-in page plugin, installed at first.

Paths in `internal/`, `scripts/` and `leafen-drive/` here start at the top of
Leafen, which this repository lies in as `leafen-office/`; the command that names
`hwp-viewer/` runs from this repository's top.

- Reading: `@rhwp/core` draws the pages as SVG. It runs in any frame — one
  with no origin, a phone, or a person who may only read.
- Editing: a person who may change the page edits in rhwp-studio, embedded
  from the app's own files with `@rhwp/editor`'s protocol in the frame with
  no origin apps open in. The studio's frame has no origin either: the app
  sends the handshake without naming an origin, and `studio-bridge.js`, the
  studio page's first script (`leafen-bridge.js`), hands it on with the page's
  address and hides IndexedDB; everything after travels on the handshake's
  ports. What was typed over the pages while the studio came it writes where
  they were pressed; in a page's file, which shows no pages first, where the
  document opens (`ui/typed-ahead.js`, `ui/keptKeys.js`, `ui/hangulAhead.js`).
  Words picked over the pages are picked in the studio by the same drag, letter
  for letter (`studio-presses.js`), or nothing pressed after is done to any.
  The bridge also tells the app each press that may change the document as it comes, so closing right after typing asks about it, and
  after the app's Save it focuses again what was typed in when the app's bar
  took the focus, so the next key lands at the caret; as the file opens,
  Leafen's word that the frame has the focus (`ui/frame-keys.js`) has the
  first key land there too. A file a password keeps shut the office's page, or
  the app (`ui/shut-file.js`), asks the password of, and the bridge answers
  the studio's own window with it. What is written in a box of the studio's
  own, Find's say, is told as no edit. An Enter pressed within a Korean letter
  makes its line, which the studio dropped, and a letter still being put
  together as the keys leave the frame is ended there, where it went in again
  with the next one. Safari on a Mac may tell of no Korean letter being put
  together, but write one over the other: the frame tells the studio of one
  then (`ui/hangul-frame.js`, at its end), or each key's part of a letter stood
  apart. The studio's windows
  (its dialogs, Find, the document's history) have the keys while they are
  up — what is typed goes into them, not the document behind, and Escape
  closes them — and give them back to the document as the last one goes. Saving
  puts the file back in its own format: an HWPX as HWPX, an HWP as HWP when
  rhwp reads its own writing back whole (`exportHwpVerify`), else as HWPX
  with a notice. That frame opens no window or print dialog and downloads
  nothing, so the studio's own outputs go through the bridge
  (`window.leafenHost`): its print and "PDF로 저장" lay the pages out in a
  frame of the studio's page (its print preview over the studio, with the
  preview's Print and Close) and hand them to the app, which has Leafen print
  them (`printPages`); its exports and "save as" in a format hand the file
  to the app, which has Leafen download it (`downloadFile`) under the name
  chosen once; its own Save (its menu's and Ctrl+S) is the app's bar's.
  The studio opens in its embed profile (`?chrome=embed`), where the host
  holds the one document: it has no new document, File > Open, recent
  documents or Edit > Compare, and a document file dropped on it or a draft
  to restore opens nothing, so the app's Save only ever writes the page's
  own document back. The browser shows no alert, confirm or prompt in that
  frame either (its sandbox has no `allow-modals`), so the studio asks in
  dialogs of its own there (`studio-dialogs.ts`), and its questions take
  their answers. Nor does it start a worker from an address, so the bridge
  starts the studio's workers (a form's command button, a PDF brought in)
  from copies of their scripts, read as the frame reads the studio's other
  files, and what they read of their folder goes through the bridge too.
  A file saved for distribution is read by everyone, with copying and printing
  held back as whoever made it chose (`ui/held-back.js`).
  A phone (a touch screen under 600px) only reads, and so
  does a frame where the studio didn't start within 30 seconds; a wider touch
  screen reads first, with "Open in the editor".
- Formulas: rhwp writes a formula's letters, digits and signs in Hancom's own
  formula fonts (HyhwpEQ, HancomEQN), by the private code points those have
  them at, which without those fonts drew boxes. `formula-font/` holds a font
  that has them, made from Latin Modern Math by `build-formula-font.py` under
  the GUST Font License (its license and what was changed beside it), and the
  build puts it with the studio's fonts. `studio-formulas.js`, a script of the
  studio's page (`leafen-formulas.js`), draws them with it there, tells each
  document the letters it has (`LeafenFormula-letters.otf`, without which rhwp
  slants a text font's since 0.9.3) and puts it in the pages that go to print; `ui/style.css` names it for the pages to read, and
  the office's own reader takes it on itself (`office-web/src/formulaFont.ts`).
- Bold letters: the studio has the plain file alone of each font, and only of
  those a file names as it opens. `studio-fonts.js`, a script of the studio's
  page (`leafen-fonts.js`), has the bold one come the first time letters are
  drawn bold, and a font chosen later as it is first drawn, so words typed look
  the same once the file is opened again. It names the studio's own fonts by
  file, to be looked over when the studio is raised.
- Changes: whoever has the studio in its page saves what the studio counts as
  changed. It counts what is typed and what its commands do, not what a hand
  does to a picture, a shape or a line on the page, nor a shape just drawn:
  `studio-changes.js`, a script of the studio's page (`leafen-changes.js`),
  has those counted too, told from a page merely drawn again by the file the
  document makes. By that count whoever has it asks as the page is left with
  something not saved; the studio's own question, which its frame may not show,
  is left out.
- Choosing: two presses choose the word pressed and three its paragraph, in the
  text, a cell, a text box, a header or footer and a note, and go on by words or
  by paragraphs while the button is down (`studio-presses.js`, a script of the
  studio's page, `leafen-presses.js`), where the studio only put the caret.
- Dragging: words chosen in the text, a cell or a text box are dragged elsewhere
  among those with the mouse, in one step to undo (`studio-drags.js`, a script of
  the studio's page, `leafen-drags.js`), where the studio chose what was dragged
  over in their stead. A key pressed before the button is let go of has the press
  given to the studio first. What was copied before is pasted after still. In a
  header, a footer or a note, where the engine puts no words with their looks,
  nothing is dragged, nor are words with a picture or a table among them which the
  engine would leave behind.
- Notes: the words chosen in a footnote are the ones deleted, typed over, copied,
  cut and pasted over, and Select All chooses the note's (`studio-notes.js`, a
  script of the studio's page, `leafen-notes.js`), where the studio changed the
  letter by the caret, pasted into the text and chose the whole of it. A press
  puts the caret where it falls, not a letter after it, and goes from one note to
  another. An endnote's words are drawn and can't be changed: the engine tells of
  no place in them.
- Protected cells: nothing goes in or out of one, by the keys, an input method, a
  paste, words dragged, a picture dropped on it or Replace All (`studio-protected.js`,
  a script of the studio's page, `leafen-protected.js`), where the studio only kept a press
  from putting the caret in it. The page says why, and the caret goes through it.
- Pictures: the size typed in a picture's properties is the one it has
  (`studio-pictures.js`, a script of the studio's page, `leafen-pictures.js`),
  where the studio's Set took the percent beside it too, as it was before, and
  the paragraphs a floating one leaves, moved, made smaller or deleted, are laid
  again, where the engine kept their lines as they were beside it. One
  brought to the front where it is there already is as it was, where the studio
  let nothing be changed any more after it. The right button picks the one it is
  pressed on and has its menu, where the studio had the words' or another's.
  A photo is put in upright whichever way it comes (`shared-web/src/uprightPicture.js`,
  the studio page's `leafen-upright.js`), where the studio made room for it as the
  browser shows it, turned by its camera's mark, and the engine drew it lying.
- Commands: the studio says of most of its commands that they may run wherever a
  document is open, and one with nothing to work on there returned without a
  word. `studio-lines.js` (`leafen-lines.js`) makes what it says true — a page
  number only in a header or a footer, a letter's look not in a footnote — so
  the office greys such a line, and has the Character Shape window open, and
  what is chosen in it told of, with the caret alone.
- Cells: several cells of a table chosen at once are copied and cut as a table,
  with their words apart by tabs beside it, and made as high or as wide as each
  other, by the keys and the menus (`studio-cells.js`, a script of the studio's
  page, `leafen-cells.js`), where the studio had only letters copied and did
  nothing at H and W. The words of a text box, which the engine has as a cell with
  no table, are copied and cut too. What is changed in Cell Properties goes to all
  of them, the rest staying as each has it, where the studio changed the first
  alone. A table picked is made larger or smaller by its handles, which only moved
  it.
- The clipboard: of a file its person may edit and not take out, what is copied
  is pasted in the file alone. The one script every Leafen page of such a file
  has (`shared-web/src/keptClipboard.js`) is the studio page's first
  (`leafen-clipboard.js`), and the office's page and the frame tell each other
  what was copied.
- Links: one pressed goes to the page around the studio, which opens it by its own
  rule, a web page in a new tab and a letter in the person's mail
  (`studio-links.js`, a script of the studio's page, `leafen-links.js`), where the
  studio's frame may open neither. One to a file of a computer is said not to
  open, where the studio opened the file chosen for it in the document's place,
  and the words of a link followed keep their color, which was a change to save.
  The engine refuses a link in a paragraph that holds a heading, a page number,
  a bookmark, a note or a table, a document's first one mostly: its words are set
  in a paragraph of their own, linked there and put back, as one change. What
  can't be done says why.
- New documents: the library's "New document" starts an HWPX from
  `templates/blank.hwpx`, rhwp's own blank document written as HWPX, which
  `build-rhwp.mjs` makes along with the rest, and the office's Hangul templates
  (`office-web/src/templates`) again of it.

`ui/vendor` holds rhwp 0.9.3, put there by
`node hwp-viewer/build-rhwp.mjs <work folder>`, which also names
that version in `ui/open-studio.js` and in the fonts of `ui/style.css`, which the
reader's pages are drawn with:

- `rhwp-core-0.9.3/rhwp.js` and `rhwp-editor-0.9.3/` are the npm packages as
  published (tarball SHA-256 `6e4d77579599fedbe753af95303a3114b8e1126f20bb7aae6f2f891237334d8d`
  and `fb9c08e0e0a8b66aa0f77444c50fbb1d5f7094791a7d480d5a58969744a87505`), with the
  notices of what the WebAssembly holds as `@rhwp/core` publishes them
  (`rhwp-core-0.9.3/notices`).
- `rhwp-studio-0.9.3/` is rhwp-studio built from the tag `v0.9.3` (commit
  `d29161a12171a8dab4982089752b25414fd2bd4f`) with the WebAssembly built from
  that tag too, as `@rhwp/core`'s is (`build-rhwp-wasm.mjs`:
  `wasm-pack build --target web --release`), with the crates its lockfile
  pins, none raised, and one change of its own taken back: which paragraphs a
  save says begin a page, where 0.9.3 left pages of two or three lines in a
  document edited, saved and opened again (`sourceChanges` there says more).
  rhwp reads and writes its own files on zip 9 since 0.9; its PDF import
  still takes zip 8.6.0 through office_oxide 0.1.9, which rhwp pins and which
  only writes DOCX and PPTX with it, built with deflate alone, so zip 8's
  advisories (extracting to files, AES entries, the legacy decoders) don't
  reach it; it keeps no source path in the module, so the module's crates in
  `scripts/vendored-libraries.json` don't name it.
  Its glue is `@rhwp/core`'s as published.
  It is without hwpctrl, the AI helper (built out, its SDK not installed —
  Leafen's agents come in through its own connections), external web fonts,
  the service worker, the sample documents or the CanvasKit renderer, with
  stable file names (so the reader, the editor and the studio's workers share
  `assets/rhwp_bg.wasm`) and the SIL OFL 1.1 fonts the HWP fallbacks name,
  and the bridge first in `index.html`. Its WebAssembly is kept
  zstd-compressed as `assets/rhwp_bg.wasm.zst` (level 19, an 8 MB window, its
  size and a checksum named; 8.6 MB of its 30.3 MB, where gzip makes 11.5), as
  the Office Editor keeps its engines': the server answers
  `assets/rhwp_bg.wasm` from it (`internal/keptzstd`), the bytes kept to a
  browser that takes zstd and the module unpacked to another. Leafen's changes
  go into its source first: a save that renames the file refreshes the
  studio's status line, and its print, print preview, downloads and Save ask
  the bridge where it offers `window.leafenHost` (`studio-bridge.js` says
  more), where its embed profile keeps them; its alert, confirm and
  prompt show as its own dialogs there; what is typed, pasted, deleted or
  found beside a picture or an equation in the text is the letters the caret is
  by (`studio-caret.ts`, put in by `build-rhwp-caret.mjs`): the studio's caret
  counts such an object as one place, where the engine's ways in and out that
  it doesn't tell so (since 0.9.3 it tells most) count letters alone;
  several paragraphs copied whose first holds a picture or a table are pasted
  whole, and words with a picture go on in the line they are pasted in, where
  the studio put the first paragraph in alone, as one of its own; and a
  font it loads is drawn from `document.fonts` alone, without the
  `@font-face` line with a `blob:` address an app's frame refuses. Its
  licenses are `LICENSE`, `THIRD_PARTY_LICENSES.md` and
  `fonts/LICENSE-OFL-1.1.txt`, with the fonts' list in `fonts/FONTS.md`;
  Leafen's formula font's is `fonts/LICENSE-GUST.txt`.
- rhwp files its security advisories in its own GitHub repository, which the
  known-vulnerability check reads (`scripts/vendored-libraries.json`'s
  `advisories`).
