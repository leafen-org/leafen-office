// What the menus' search finds that would show nothing, or only say it can't be done: an engine's command that only
// answers — a check of the file, a page's setup, a deck's header and footer — or wants a file or a value first. Chosen
// there, it does what opens the window of it, or what the office's own line for it does.
import { dateHere, deckFooter } from "./deckWindows";
import { filled, lined } from "./slideCells";
import { checkSpelling } from "./spelling";
import { t, type MessageKey } from "../i18n";
import type { Do } from "./types";

const accessibility: Do = ({ chips }) => chips?.panel("accessibility");
const print: Do = ({ asPdf }) => asPdf("print");
const asPdf: Do = ({ asPdf: made }) => made("keep");
const citations: Do = ({ page }) => page.citations?.();
/** A table's cells filled and lined by their ribbon's names, the colour asked for: what is no colour changes nothing, and says so. */
const inColour = (title: MessageKey, does: (colour: string) => Do): Do => (doing) => doing.ask({
  title, fields: [{ name: "color", label: "param.color", placeholder: "FFF2CC" }],
  then: ({ color = "" }) => (/^#?[\dA-F]{6}$/iu.test(color.trim()) ? does(color.trim().replace("#", "").toUpperCase())(doing) : doing.tell?.(t("search.nothing"))),
});
/** The lines round a document's pages: their look, thickness and colour, and the pages that have them. The command alone put a thin black box round every page of the section. */
const pageBorders: Do = (doing) => doing.ask({
  title: "ask.pageBorders", press: "ask.apply",
  fields: [
    { name: "style", label: "param.style", kind: "choice", value: "single", choices: ([
      ["none", "border.none"], ["single", "dash.solid"], ["dotted", "dash.dot"], ["dashed", "dash.dash"], ["double", "dash.double"],
    ] as const).map(([value, label]) => ({ value, label: t(label) })) },
    { name: "width", label: "ask.lineWidth", kind: "number", value: "0.5", least: 0.25, most: 6, decimals: true },
    { name: "color", label: "ask.borderColor", placeholder: "000000", optional: true },
    { name: "applyTo", label: "ask.applyTo", kind: "choice", value: "document", choices: [{ value: "document", label: t("orient.whole") }, { value: "section", label: t("orient.section") }] },
  ],
  then: ({ style, width, color = "000000", applyTo }) => {
    const colour = color.trim().replace("#", "").toUpperCase();
    if (!/^[\dA-F]{6}$/u.test(colour)) return doing.tell?.(t("search.nothing"));
    return doing.run("design.pageBorders", style === "none" ? { kind: "none", applyTo } : { kind: "box", style, width: Number(width) || 0.5, color: colour, applyTo });
  },
});
const dialog = (id: string): Do => ({ run }) => run("app.dialog", { id });

export const foundShows: Partial<Record<string, Do>> = {
  "file.accessibility": accessibility, "view.accessibilityPane": accessibility, "review.accessibility": accessibility, "review.checkAccessibility": accessibility,
  // A sheet's page is set up where it is printed.
  "pageLayout.pageSetup": print, "file.printPreview": print, "file.print": print, "app.print": print,
  "file.exportPdf": asPdf, "file.printPdf": asPdf,
  "references.sources": citations, "references.citation": citations,
  // A document is compared with another of the drive's.
  "review.editor": checkSpelling, "review.compare": ({ page }) => page.compare?.(),
  "design.pageBorders": pageBorders, "design.headerFooter": deckFooter, "insert.dateTime": dateHere, "show.setup": dialog("setupShow"), "text.autocorrect": dialog("autocorrect"),
  "table.cellFill": inColour("tool.fill", filled), "table.borders": inColour("tool.stroke", (color) => lined({ color })),
  "design.background": ({ run }) => run("view.pane", { pane: "background" }),
  "insert.audio": ({ run }) => run("app.insertAudioDialog"), "insert.video": ({ run }) => run("app.insertVideoDialog"),
  "edit.goToSpecial": ({ run }) => run("ui.dialog", { name: "goToSpecial" }), "formulas.pasteName": ({ chips }) => chips?.panel("names"),
};
