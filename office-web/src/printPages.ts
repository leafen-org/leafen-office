// A PDF's pages drawn on the screen, for the Print settings' preview
// (PrintSettings.tsx) and the slides' (SlidesPreview.tsx), by pdf.js as every
// service's screens draw one (shared-web pdfPages.ts). The pages in view are
// drawn before they show, the rest as they come into view.
import { openPdf, type PdfDocument } from "@leafen/shared-web/pdfPages";

export type Drawable = Pick<PdfDocument, "numPages" | "getPage"> & { close: () => void };

/** Opens a PDF to draw pages of. */
export async function readPdf(bytes: Uint8Array): Promise<Drawable> {
  // Its own copy of the bytes: pdf.js takes those it is given to its worker.
  const { document, close } = await openPdf({ data: bytes.slice() });
  return { numPages: document.numPages, getPage: (number) => document.getPage(number), close };
}

/** Draws a page as wide as its canvas stands on the screen. */
export async function drawPage(pdf: Drawable, number: number, canvas: HTMLCanvasElement): Promise<void> {
  const wide = canvas.clientWidth * window.devicePixelRatio;
  if (!wide) return;
  // Drawn aside and put on at once, so that the page before it stays till then.
  putDrawn(canvas, await drawAside(pdf, number, wide));
}

/** A page drawn on a canvas of its own, `wide` pixels across: to put on a page's canvas once it is there. */
export async function drawAside(pdf: Drawable, number: number, wide: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(number);
  const viewport = page.getViewport({ scale: wide / page.getViewport({ scale: 1 }).width });
  const drawn = document.createElement("canvas");
  drawn.width = Math.round(viewport.width);
  drawn.height = Math.round(viewport.height);
  await page.render({ canvas: drawn, viewport }).promise;
  return drawn;
}

/** Puts a page drawn aside on the canvas shown. */
export function putDrawn(canvas: HTMLCanvasElement, drawn: HTMLCanvasElement): void {
  canvas.width = drawn.width;
  canvas.height = drawn.height;
  canvas.getContext("2d")?.drawImage(drawn, 0, 0);
}
