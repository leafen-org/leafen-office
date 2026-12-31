#!/usr/bin/env node
// Makes the faces the Office Editor keeps with the letters most used alone (office-editor/ui/vendor/noto-*/common), of
// the whole ones beside them: Noto Sans KR, JP, SC and TC and Noto Serif KR, cut to what ui/common-letters.js says a
// face kept so has, with everything else of theirs as it is — their outlines, hints, features and family, by which an
// engine and a PDF know them for the same font. But for how heavy they say they are: Regular says Medium and Bold
// SemiBold, the nearest there is till the whole faces come, which an engine takes beside them for their own weights and
// draws in from then on (font-files.js). Their license, the SIL Open Font License 1.1, is in the folder over them; it
// reserves none of their names, so what is made of them may have them.
//
// Needs Python with fontTools, and ends with what each file came to:
//
//     python3 -m venv <folder> && <folder>/bin/pip install 'fonttools==4.69.1'
//     node office-editor/build-common-fonts.mjs <folder>/bin/python [face …]
//
// Names of faces (NotoSansKR-Bold …) make only those. Made again of the same files, they are the same to the byte. After
// it, node scripts/check-vendored-libraries.mjs --write.
import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'

import { commonFile, isCommon } from './ui/common-letters.js'
import { keptCommon } from './ui/east-asian.js'

const vendor = join(dirname(fileURLToPath(import.meta.url)), 'ui/vendor')
const [python, ...only] = process.argv.slice(2)
if (!python) throw new Error('Which Python has fontTools? node office-editor/build-common-fonts.mjs <python> [face …]')

/** Every letter there may be that a face of this language has though it is cut: fontTools passes over those the face hasn't. */
function letters(lang) {
  const ranges = []
  for (let code = 0x20; code <= 0x323AF; code += 1) {
    if ((code >= 0xD800 && code < 0xE000) || !isCommon(lang, String.fromCodePoint(code))) continue
    if (ranges.at(-1)?.[1] === code - 1) ranges.at(-1)[1] = code
    else ranges.push([code, code])
  }
  return ranges.map((range) => range.map((code) => code.toString(16)).join('-')).join(',')
}

/** What cuts one: its file, its letters' list, where it goes, and what it says it is. */
const cuts = `
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
whole, letters, cut, style, weight = sys.argv[1:]
options = subset.Options(layout_features=['*'], name_IDs=['*'], name_languages=['*'], notdef_outline=True, glyph_names=True, prune_unicode_ranges=False, desubroutinize=True, recalc_timestamp=False)
font = subset.load_font(whole, options)
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=subset.parse_unicodes(open(letters).read()))
subsetter.subset(font)
family = font['name'].getDebugName(1)
for name in font['name'].names:
    if name.nameID == 2: name.string = style
    if name.nameID == 4: name.string = f'{family} {style}'
font['OS/2'].usWeightClass = int(weight)
font['OS/2'].fsSelection = font['OS/2'].fsSelection & ~0x20 | 0x40
font['head'].macStyle &= ~1
subset.save_font(font, cut, options)
`
const work = mkdtempSync(join(tmpdir(), 'leafen-common-fonts-'))
async function make(lang, file) {
  const name = basename(file), whole = join(work, name), cut = join(work, `cut-${name}`), list = join(work, `${name}.txt`), target = join(vendor, `${commonFile(file)}.zst`)
  writeFileSync(whole, zstdDecompressSync(readFileSync(join(vendor, `${file}.zst`))))
  writeFileSync(list, letters(lang))
  await promisify(execFile)(python, ['-c', cuts, whole, list, cut, ...(name.includes('-Bold.') ? ['SemiBold', '600'] : ['Medium', '500'])])
  const bytes = readFileSync(cut)
  mkdirSync(dirname(target), { recursive: true })
  // As the whole ones are kept (build-craft.mjs).
  writeFileSync(target, zstdCompressSync(bytes, { pledgedSrcSize: bytes.length,
    params: { [constants.ZSTD_c_compressionLevel]: 19, [constants.ZSTD_c_windowLog]: 23, [constants.ZSTD_c_checksumFlag]: 1 } }))
  const kept = [readFileSync(`${join(vendor, file)}.zst`), readFileSync(target)].map(({ length }) => (length / 1e6).toFixed(2))
  console.log(`${commonFile(file)}: ${kept[1]} MB of ${kept[0]}`)
}

const faces = Object.entries(keptCommon).flatMap(([lang, files]) => files.map((file) => [lang, file])).filter(([, file]) => !only.length || only.includes(basename(file, '.otf')))
if (only.length && faces.length !== only.length) throw new Error(`No face is kept so by one of these names: ${only.join(', ')}`)
try {
  await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
    for (let face; (face = faces.shift());) await make(...face)
  }))
} finally {
  rmSync(work, { recursive: true, force: true })
}
