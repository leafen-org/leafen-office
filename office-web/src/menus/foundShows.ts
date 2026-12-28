// What the menus' search finds that would show nothing, or only say it can't be done: an engine's command that only
// answers — a check of the file, a page's setup, a deck's header and footer — or wants a file or a value first. Chosen
// there, it does what opens the window of it, or what the office's own line for it does.
import { dateHere, deckFooter } from "./deckWindows";
import { checkSpelling } from "./spelling";
import type { Do } from "./types";

const accessibility: Do = ({ chips }) => chips?.panel("accessibility");
const print: Do = ({ asPdf }) => asPdf("print");
const asPdf: Do = ({ asPdf: made }) => made("keep");
const citations: Do = ({ page }) => page.citations?.();
const dialog = (id: string): Do => ({ run }) => run("app.dialog", { id });

export const foundShows: Partial<Record<string, Do>> = {
  "file.accessibility": accessibility, "view.accessibilityPane": accessibility, "review.accessibility": accessibility, "review.checkAccessibility": accessibility,
  // A sheet's page is set up where it is printed.
  "pageLayout.pageSetup": print, "file.printPreview": print, "file.print": print, "app.print": print,
  "file.exportPdf": asPdf, "file.printPdf": asPdf,
  "references.sources": citations, "references.citation": citations,
  // A document is compared with another of the drive's.
  "review.editor": checkSpelling, "review.compare": ({ page }) => page.compare?.(),
  "design.headerFooter": deckFooter, "insert.dateTime": dateHere, "show.setup": dialog("setupShow"), "text.autocorrect": dialog("autocorrect"),
  "design.background": ({ run }) => run("view.pane", { pane: "background" }),
  "insert.audio": ({ run }) => run("app.insertAudioDialog"), "insert.video": ({ run }) => run("app.insertVideoDialog"),
  "edit.goToSpecial": ({ run }) => run("ui.dialog", { name: "goToSpecial" }), "formulas.pasteName": ({ chips }) => chips?.panel("names"),
};
