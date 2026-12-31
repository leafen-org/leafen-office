// Where the editors' packages are for the person: the Office Editor's, with
// the Word, Excel and PowerPoint engines, and the Hangul Documents app's. The
// server answers each at an address of its own for the person, which the page
// reads all of the package's files under (leafen-drive/drive engine.go).
import { watchPackage } from "@leafen/shared-web/packageFiles";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import type { EngineInfo } from "./engineWire.generated";

/** Where a package's files are, or null for a server without it. */
async function packageBase(asked: string, ask: (path: string) => Promise<Response> = fetchSignedIn): Promise<string | null> {
  const response = await ask(asked);
  if (!response.ok) return null;
  const info = (await response.json()) as EngineInfo;
  if (!info.available || !info.base) return null;
  watchPackage(info.base);
  return info.base;
}

/** Where the Office Editor's engines are, or null for a server without them: for a page no one is signed in on, by the file its link opens. */
export const engineBase = (linked = "") => packageBase(`/office/engine/info${linked && `?for=office&file=${encodeURIComponent(linked)}`}`);

/** Where the Hangul Documents app's files are for the person, or null without it. */
export const hangulBase = () => packageBase("/office/engine/info?for=hwp");

/** Where a package's files are for a file published to the web, named by its token, whoever reads it; null where it can't be read so. */
export const publishedBase = (pack: "office" | "hwp", token: string, ask: (path: string) => Promise<Response>) =>
  packageBase(`/office/engine/info?for=${pack}&published=${encodeURIComponent(token)}`, ask);

type Region = { locale: string; date: string };
/** An Office file as its engine is to read it (the package's date-pictures.js), a workbook in its `region`, or null where that is as it is. */
export const forEngine = (base: string, kind: string, bytes: Uint8Array, region?: Region) =>
  (import(/* @vite-ignore */ `${base}date-pictures.js`) as Promise<{ forEngine: (kind: string, bytes: Uint8Array, region?: Region) => Promise<Uint8Array | null> }>)
    .then((made) => made.forEngine(kind, bytes, region)).catch(() => null);

/** The same of a file whose slides or look go into the presentation open, as it is where the engines' package can't say. */
export async function takenByEngine(kind: string, bytes: Uint8Array): Promise<Uint8Array> {
  const base = await engineBase().catch(() => null);
  return (base && (await forEngine(base, kind, bytes))) || bytes;
}
