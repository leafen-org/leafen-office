// Opens rhwp-studio in a frame of this screen's, and answers its editor (@rhwp/editor), ready for a file: from the files
// the page around hands over (page-files.js), where it does, else from its own address.
import { handFilesTo } from "./page-files.js";

/** rhwp's, whose files are in vendor/. */
export const VERSION = "0.9.2";
// How long nothing may come of a studio that doesn't answer: not while its engine still comes, on a slow line.
const STUDIO_WAIT_MS = 30_000;
const vendor = new URL("./vendor/", import.meta.url);
const studioUrl = new URL(`rhwp-studio-${VERSION}/index.html`, vendor).href;

// Opens the studio in its frame from files the page around Leafen's frame
// reads (page-files.js), whose browser keeps them: the studio's engine came
// again at every opening otherwise. hangul-frame.js, the frame's one script at
// first, opens it from them, as in the office's own Hangul editor.
async function openByPage(frame, address) {
  const script = await (await fetch(new URL("./hangul-frame.js", import.meta.url))).text();
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  frame.srcdoc = `<!doctype html><html><head><script>${script}</script></head><body></body></html>`;
  await loaded;
  const opened = new Promise((resolve, reject) => {
    const hear = (event) => {
      const said = event.data?.leafenStudioFiles;
      if (event.source !== frame.contentWindow || (said !== "opened" && said !== "failed")) return;
      removeEventListener("message", hear);
      if (said === "opened") resolve();
      else reject(new Error("the editor's files didn't come"));
    };
    addEventListener("message", hear);
  });
  const { port1, port2 } = new MessageChannel();
  const folder = new URL("./", address).href;
  handFilesTo(port1, folder.slice(new URL("./", import.meta.url).href.length));
  // Light or dark as the page is, which the studio would take from the device.
  const theme = document.documentElement.dataset.theme;
  frame.contentWindow.postMessage({ leafenStudioFiles: { at: folder, search: address.search, theme } }, "*", [port2]);
  await opened;
}

// openStudio is @rhwp/editor's createEditor, but for a frame with no origin:
// the studio's frame has none either, so the handshake goes to it without
// naming an origin (its bridge takes it), and the rest travels on the
// handshake's ports.
export async function openStudio(host, handsFiles) {
  const { RhwpEditor } = await import(new URL(`rhwp-editor-${VERSION}/index.js`, vendor).href);
  const { EditorTransport } = await import(new URL(`rhwp-editor-${VERSION}/transport.js`, vendor).href);
  const address = new URL(studioUrl);
  address.searchParams.set("renderer", "canvas2d");
  // The studio's embed profile: the app holds the one document, the page's,
  // so the studio opens, creates, compares or takes in by a drop no other
  // document its Save would then write over the page's file
  // (build-rhwp.mjs keeps its print, PDF, exports and Save, which go
  // through the app).
  address.searchParams.set("chrome", "embed");
  const frame = document.createElement("iframe");
  if (!handsFiles) frame.src = address.href;
  frame.style.cssText = "width: 100%; height: 100%; border: none;";
  frame.allow = "clipboard-read; clipboard-write";
  host.append(frame);
  // A page that says nothing more of the files it hands over gives way to reading too.
  if (handsFiles) await Promise.race([openByPage(frame, address), new Promise((_, reject) => setTimeout(() => reject(new Error("the editor's files didn't come in time")), STUDIO_WAIT_MS))]);
  else await new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  const transport = new EditorTransport(frame, address.href, {});
  transport._targetOrigin = "*";
  let timer = 0, fail = null;
  const late = new Promise((_, reject) => { fail = reject; });
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => fail(new Error("the editor didn't start in time")), STUDIO_WAIT_MS);
  };
  const coming = (event) => event.source === frame.contentWindow && event.data?.leafenStudio === "coming" && wait();
  window.addEventListener("message", coming);
  wait();
  try {
    // A studio that doesn't answer gives way to reading before long.
    return await Promise.race([
      (async () => {
        await transport.connect();
        const editor = new RhwpEditor(frame, transport);
        await editor._waitReady();
        return editor;
      })(),
      late,
    ]);
  } catch (error) {
    transport.destroy();
    frame.remove();
    throw error;
  } finally {
    clearTimeout(timer);
    window.removeEventListener("message", coming);
  }
}
