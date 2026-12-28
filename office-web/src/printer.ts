// Prints a file that is only read here as its editors print it: by the
// editor's engine, open on the file as it is read, in a frame out of sight
// (PrintPage.tsx). The engine is a page of its own there: started in this
// one, it would answer the keys and take the clipboard of who reads.
import type { Coming, Opened, Printed, PrintFrame } from "./PrintPage";
import { frameOutOfSight } from "@leafen/shared-web/outOfSight";
import type { HomeKind } from "./kinds";
import { ownLocale } from "./menus/sheetLocale";

export type Printer = Opened & {
  /** Takes the engine, and what was done to the file in it, away. */
  close: () => void;
};

/** The editor didn't come, or can't answer in this browser: another try may do. */
export class NoEditor extends Error {}

/** How long the frame's page has to come. */
const comesWithin = 60_000;
/** For how many seconds this page draws on while the frame doesn't before nothing more is waited for of it. */
const undrawnFor = 8;

/**
 * Fails once a browser draws this page and not the frame, whose engine answers as it draws and would never.
 * By the turns this page has, not by the clock: while an engine is busy, neither has any.
 */
function undrawn(frame: HTMLIFrameElement, closed: AbortSignal): Promise<never> {
  return new Promise((_, fail) => {
    const drawn = [0, 0];
    const counts = (page: Window, which: 0 | 1) => {
      const turn = () => {
        drawn[which] += 1;
        if (!closed.aborted && frame.isConnected) page.requestAnimationFrame(turn);
      };
      page.requestAnimationFrame(turn);
    };
    counts(window, 0);
    counts(frame.contentWindow!, 1);
    // Taken away, it answers nothing either.
    closed.addEventListener("abort", () => fail(new NoEditor("the editor was let go of")), { once: true });
    let still = 0;
    const watch = window.setInterval(() => {
      if (closed.aborted || !frame.isConnected) return window.clearInterval(watch);
      if (drawn[1]) still = 0;
      else if (drawn[0]) still += 1;
      drawn.fill(0);
      if (still < undrawnFor) return;
      window.clearInterval(watch);
      fail(new NoEditor("the editor isn't drawn"));
    }, 1_000);
  });
}

/** Opens the file in an engine; fails where this browser or this server can't. */
export async function openPrinter(home: HomeKind, fileId: string, file: Printed, coming: Coming, closed: AbortSignal,
  made?: (name: string, bytes: Uint8Array) => void): Promise<Printer> {
  const frame = frameOutOfSight(`/office/${home}/d/${encodeURIComponent(fileId)}/print`);
  const close = () => frame.remove();
  closed.addEventListener("abort", close, { once: true });
  try {
    await new Promise<void>((there, fail) => {
      const end = (done: () => void) => {
        window.clearTimeout(late);
        window.removeEventListener("message", hear);
        done();
      };
      const hear = (event: MessageEvent) => {
        const said = event.data as { leafenOffice?: string; fileId?: string } | null;
        if (event.origin === window.location.origin && event.source === frame.contentWindow && said?.leafenOffice === "prints" && said.fileId === fileId) end(there);
      };
      const none = () => fail(new NoEditor("the editor didn't start"));
      const late = window.setTimeout(() => end(none), comesWithin);
      closed.addEventListener("abort", () => end(none), { once: true });
      window.addEventListener("message", hear);
      document.body.append(frame);
    });
    const never = undrawn(frame, closed);
    never.catch(() => undefined);
    // What the engine makes is copied into this page's own bytes, as the PDF is, so that it stays once the frame has gone.
    const copies = made && ((name: string, bytes: ArrayBuffer | Uint8Array) => made(name, new Uint8Array(new Uint8Array(bytes))));
    const opening = (frame.contentWindow as PrintFrame).leafenPrints!({ ...file, locale: ownLocale() || "none" }, coming, copies);
    const opened = await Promise.race([never, opening]);
    // The bytes are this page's own, so that they stay once the frame has gone.
    return { control: opened.control, pdf: async (what) => new Uint8Array(await Promise.race([never, opened.pdf(what)])), close };
  } catch (error) {
    close();
    throw error;
  }
}
