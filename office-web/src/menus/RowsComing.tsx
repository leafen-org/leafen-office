// The rows a new spreadsheet was made of (FromRows.tsx), put in it as it opens, the way File › Import puts them in
// (sheetImport.ts). Nothing is written in it meanwhile: the page is covered till they are in, a spinner over it where
// that takes more than a moment.
import { useEffect, useState } from "react";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import type { FileResource } from "../filesWire.generated";
import { t } from "../i18n";
import { refusalOf } from "../refusals";
import { askedDone, askedOnOpening, rowsFrom } from "../startWith";
import { everUnsaved, useUnsaved } from "../unsaved";
import { putInRows } from "./sheetImport";
import type { Doing } from "./types";
import "./rows-coming.css";

/** The bytes of a file of the drive, and its name. */
async function fileOf(fileId: string): Promise<[bytes: Uint8Array, name: string]> {
  const asked = async (what: string) => {
    const response = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&${what}`);
    if (!response.ok) throw await refusalOf(response);
    return response;
  };
  const [bytes, named] = await Promise.all([asked("alt=media").then((held) => held.arrayBuffer()), asked("fields=name").then((told) => told.json() as Promise<Pick<FileResource, "name">>)]);
  return [new Uint8Array(bytes), named.name];
}

type Act = (what: (doing: Doing) => unknown) => unknown;

// Asked for once a page, though the menus are drawn anew meanwhile.
let putting: Promise<void> | null = null;

export function RowsComing({ act, onFailed }: { /** Does what a menu's line does, all of it one undo. */ act: Act; onFailed: (error: unknown) => void }) {
  const [from] = useState(rowsFrom);
  const [coming, setComing] = useState(from !== null);
  useEffect(() => {
    if (!from) return;
    // Told in a task of its own: a page that is going stops what is under way, and runs none after.
    const refused = (error: unknown) => (onFailed(error), void window.setTimeout(askedDone));
    // In already, as the page is read again once they were, they are asked for no more.
    putting ??= fileOf(from).then((file) => act((doing) => putInRows(doing, ...file))).then((put) => (put === false ? askedDone() : undefined), refused);
    void putting.then(() => setComing(false));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The drive has them, or a new spreadsheet's table: a page read again before that puts them in again.
  const unsaved = useUnsaved();
  useEffect(() => void (askedOnOpening && !coming && !unsaved && everUnsaved() && askedDone()), [coming, unsaved]);
  if (!coming) return null;
  // It has the keys, so none are written in the sheet under it.
  return <div className="rows-coming" role="status" aria-label={t("app.loading")} tabIndex={-1} ref={(cover) => cover?.focus()}><div className="rows-coming-turn" /></div>;
}
