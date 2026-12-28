// A drive's file of rows written as text — a CSV, or one parted by tabs — opened in the office,
// /office/spreadsheets/d/<file>/rows: a new spreadsheet is made for it beside it, where the person may put files, or in
// their My Drive, and its editor gone to in this page's place, which puts the rows in as File › Import does
// (menus/RowsComing.tsx). The file itself stays as it is, and opened again makes another.
import { useEffect, useState } from "react";
import { madeNew } from "@leafen/shared-web/madeNew";
import { blankFile, driveGet, folderOf, newFrom, type OfficeFile } from "./api";
import { engineCanDraw } from "./engine";
import { GoingTo } from "./going";
import { t } from "./i18n";
import { editorAddress, kindInfo, openAddress, rowTypes } from "./kinds";
import { engineBase } from "./packages";
import { Said, saidOf } from "./refusals";
import { withRows } from "./startWith";
import { onPhone } from "./wopi";

/** Makes the spreadsheet a file of rows opens as, and answers where its editor is; of any other file, where it opens. */
async function sheetFor(fileId: string): Promise<string> {
  const file = await driveGet<OfficeFile>(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id,name,mimeType,parents,capabilities(canDownload)`);
  if (!rowTypes.includes(file.mimeType)) return openAddress(file) ?? `/drive/file/d/${encodeURIComponent(fileId)}/view`;
  if (file.capabilities?.canDownload === false) throw new Said(t("refused.download"));
  // The rows are put in by the editor: where it can't be, no spreadsheet is left behind empty.
  const base = await engineBase();
  if (!base) throw new Said(t("editor.noEngine"));
  if (onPhone() || !(await engineCanDraw(base))) throw new Said(t("rows.notHere"));
  const { blankExt, blankType } = kindInfo.spreadsheets;
  const folder = await folderOf(file.parents?.[0]);
  const made = await newFrom(blankFile(blankExt), blankExt, blankType, file.name.replace(/\.(csv|tsv|tab|txt)$/iu, ""), folder.id);
  // Closed before the rows are in, it goes again as one made new and left does (untouchedNew.ts).
  return madeNew(withRows(editorAddress("spreadsheets", made.id), fileId), made.version);
}

// Asked once a page, however often it is drawn: each time makes a file.
let asked: Promise<string> | null = null;

export function FromRows({ fileId }: { fileId: string }) {
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let live = true;
    (asked ??= sheetFor(fileId)).then((address) => live && window.location.replace(address), (error: unknown) => live && setFailed(saidOf(error)));
    return () => {
      live = false;
    };
  }, [fileId]);
  return failed ? <main className="office-message" role="alert">{failed}</main> : <GoingTo to="editor" />;
}
