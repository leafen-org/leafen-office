// A Hangul file some of which can't be read (brokenFile.js): it is only read here, as an editor's save would leave out
// what it couldn't read of it; and one nothing could be read of is no blank document, which rhwp draws it as.
import { brokenIn } from "./brokenFile.js";

/** Whether some of the file can't be read; one that can't be told of is left to rhwp. */
export const isBroken = (bytes) => brokenIn(bytes).then((parts) => parts.length > 0, () => false);

/** What a page has drawn on its paper. */
const drawn = /<(?:text|image|path|line|poly\w+|ellipse|circle|use)\b/u;
/** Whether every page of the document is blank. */
export const nothingDrawn = (doc) => Array.from({ length: doc.pageCount() }, (_, page) => page).every((page) => !drawn.test(doc.renderPageSvg(page)));
