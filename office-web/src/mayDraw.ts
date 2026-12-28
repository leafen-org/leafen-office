// What a file someone else uploaded may draw and where its links go, on a page
// of the server's own origin: the one place it is judged, for a Hangul file's
// pages and a document's read (read.ts), and for a link its editor is asked to open.
// Which addresses may be followed at all is every service's one rule (shared-web linkOut.ts).
import { leadsOut } from "@leafen/shared-web/linkOut";
export { followOut, leadsOut } from "@leafen/shared-web/linkOut";

// What a page's drawing may hold, by what it is allowed rather than what is
// known to harm: nothing that runs, changes itself (animation) or reaches
// another address. Links go to the web or mail, pictures are the document's
// own bytes (data:), references stay within the drawing (#…).
const dropped = "script, foreignObject, animate, animateMotion, animateTransform, set, discard, iframe, object, embed, audio, video";
const pictureAllowed = /^\s*data:image\/(png|jpeg|gif|webp|bmp|svg\+xml);/iu;

/** Has a link of a file open in a tab of its own: what is read stays where it was read to. */
export function besideWhatIsRead(link: Element): void {
  link.setAttribute("target", "_blank");
  link.setAttribute("rel", "noopener noreferrer");
}

/** The links of what is drawn in a place judged as they come: a document is drawn there anew as its changes are shown or settled. */
const followed = new WeakSet<HTMLElement>();

/** A document's links as a page of ours follows them: out to the web or mail beside what is read, or to a place in it (#…); one to anywhere else is its words alone. */
export function followLinks(root: HTMLElement): void {
  const judged = new WeakSet<Element>();
  const judge = () => {
    for (const link of root.querySelectorAll("a[href]")) {
      if (judged.has(link)) continue;
      judged.add(link);
      const to = link.getAttribute("href")!;
      if (leadsOut(to)) besideWhatIsRead(link);
      else if (!to.startsWith("#")) link.removeAttribute("href");
    }
  };
  judge();
  if (followed.has(root)) return;
  followed.add(root);
  new MutationObserver(judge).observe(root, { childList: true, subtree: true });
}

/** rhwp's drawing of a page as SVG elements, kept to what the page may draw. */
export function svgOf(markup: string): Element {
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  for (const element of parsed.querySelectorAll(dropped)) element.remove();
  for (const element of parsed.querySelectorAll("*")) {
    const name = element.localName.toLowerCase();
    for (const attribute of [...element.attributes]) {
      const key = attribute.localName.toLowerCase();
      const value = attribute.value;
      if (key.startsWith("on") || /javascript:|vbscript:/iu.test(value)) {
        element.removeAttribute(attribute.name);
      } else if (key === "href" || key === "src") {
        const fits = value.trim().startsWith("#") || (name === "a" && leadsOut(value)) || (name === "image" && pictureAllowed.test(value));
        if (!fits) element.removeAttribute(attribute.name);
      } else if (key === "style" && /url\(\s*['"]?\s*(?!#|data:image\/)/iu.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
    if (name === "a") besideWhatIsRead(element);
  }
  const svg = document.importNode(parsed.documentElement, true);
  svg.removeAttribute("height");
  svg.setAttribute("width", "100%");
  return svg;
}
