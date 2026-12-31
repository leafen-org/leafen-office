// What a person reads of a Hangul file while its studio comes, shown in the studio as it takes the place of the pages drawn
// to read: it opened at the file's beginning, however far down they had read. The studio's pages stand where those do
// (hangulPlace.ts), so it is scrolled as they are, by the page's own script in its frame (hangul-seen.js).
import type { Studio } from "./hangul";
import type { ScrolledOn } from "./scrolledOn";

/** The longest the studio may take: the file opens all the same. */
const most = 3_000;
/** How often it is told anew where the person reads on meanwhile. */
const times = 5;

const scrolls = (frame: HTMLIFrameElement, { scrollLeft: left, scrollTop: top }: HTMLElement) => new Promise<void>((done) => {
  const over = () => {
    window.clearTimeout(late);
    window.removeEventListener("message", heard);
    done();
  };
  const heard = ({ source, data }: MessageEvent<{ leafenSeen?: string } | null>) => source === frame.contentWindow && data?.leafenSeen === "there" && over();
  const late = window.setTimeout(over, most);
  window.addEventListener("message", heard);
  frame.contentWindow?.postMessage({ leafenSeen: { left, top } }, "*");
});

/** Has the studio show what is read in `pages`, where that is what the person did last there. */
export async function studioSeesTheSame(studio: Studio, pages: HTMLElement | null, read: ScrolledOn): Promise<void> {
  for (let time = 0; pages && read.last() && time < times; time += 1) {
    const from = read.times();
    await scrolls(studio.element, pages);
    if (from === read.times()) break;
  }
  read.stop();
}
