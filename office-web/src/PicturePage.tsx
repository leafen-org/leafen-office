// Draws what the drive shows of a file no one has open, as its editor would
// have: its small picture (pictures.ts), its pages for who may see it and
// not take it (pages.ts), or its pages for the page that opened this to show
// (reading), of a kind the engine reads and no browser does: an RTF. The
// drive's page opens this in a frame out of sight, at
// /office/<kind>/d/<file>/picture, …/pages or …/reading, and takes the frame
// away when this tells it, { leafenOffice: "pictured", "paged" or "read",
// fileId, given }, given false where none could be drawn, with the pages read
// as a PDF (pdf). The file is only read: no lock is taken, nothing is saved.
import { useEffect, useRef } from "react";
import { loadSession } from "@leafen/shared-web/authSessionStore";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { engineBase, engineCanDraw, openInEngine } from "./engine";
import { hangulBase } from "./hangul";
import { kindInfo, type HomeKind } from "./kinds";
import { setWorkbookLocale } from "./menus/sheetLocale";
import { fontsNamed } from "./hangulFaces";
import { givePages, pagesOfHangul, pagesWanted } from "./pages";
import { givePicture, pictureOfPage } from "./pictures";
import { hangulFile, localeKept } from "./read";

/** A file larger than this keeps its kind's mark until it is opened. */
const bytesMost = 64 << 20;

export type Drawn = "picture" | "pages" | "reading";
const told: Record<Drawn, string> = { picture: "pictured", pages: "paged", reading: "read" };

export function PicturePage({ kind, fileId, language, what }: { kind: HomeKind; fileId: string; language: string; what: Drawn }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    let pdf: Uint8Array | undefined;
    const draw = async (): Promise<boolean> => {
      // The version is asked first: pages of a newer one aren't taken for it.
      const revision = what === "pages" ? await pagesWanted(fileId) : "";
      if (revision === null) return false;
      const response = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true&leafenForPicture=true`);
      if (!response.ok) return false;
      // One too large to be read here has no pages, which the drive is told, so that it doesn't ask again.
      if (Number(response.headers.get("Content-Length") ?? 0) > bytesMost) return what === "pages" ? givePages(fileId, revision, null).then(() => false) : false;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const { engine } = kindInfo[kind];
      const base = engine ? await engineBase(loadSession() ? "" : fileId) : await hangulBase();
      if (!base) return false;
      /** One that won't open, as one with a password doesn't, has no pages; that is told too, so that it isn't asked again. */
      const orNone = async <Opened,>(open: () => Promise<Opened>): Promise<Opened | null> => {
        if (what !== "pages") return open();
        return open().catch(() => givePages(fileId, revision, null).then(() => null));
      };
      if (!engine) {
        const file = await orNone(() => hangulFile(base, bytes));
        if (!file) return false;
        return what === "pages" ? givePages(fileId, revision, await pagesOfHangul(file)) : givePicture(fileId, await pictureOfPage(file.renderPageSvg(0), fontsNamed(file)));
      }
      const sheet = canvas.current;
      if (!sheet || !(await engineCanDraw(base))) return false;
      const nothing = () => undefined;
      // A workbook is worked out in its own locale, whoever's page draws it.
      if (engine === "xlsx") setWorkbookLocale(await localeKept(fileId));
      const opened = await orNone(() => openInEngine(base, engine, sheet, `picture.${engine}`, bytes, { locale: language, theme: "light", author: "" },
        { save: nothing, dirty: nothing, typing: nothing, another: nothing, opened: nothing }));
      if (!opened) return false;
      if (what === "pages") return givePages(fileId, revision, await opened.pages(bytes));
      if (what === "reading") {
        pdf = await opened.pdf();
        return true;
      }
      const picture = await opened.picture(bytes);
      return picture ? givePicture(fileId, picture) : false;
    };
    void draw().catch(() => false)
      // `void`: said as the last thing a function does, Safari has it come from the window it is said to.
      .then((given) => void window.parent.postMessage({ leafenOffice: told[what], fileId, given, pdf }, window.location.origin));
  }, [kind, fileId, language, what]);
  return <div className="picture-page"><canvas ref={canvas} /></div>;
}
