// Over a sheet: the cells this device kept of it that could go in nowhere (cellsLeftOut.ts) — the sheet and the cell each was
// in, and its words, to be copied. Put away, they are gone.
import { useEffect, useState } from "react";
import { copyText } from "@leafen/shared-web/copyText";
import { CloseIcon } from "@leafen/shared-web/icons";
import { cellName } from "./EditorDialogs";
import type { Cell } from "./enteredCell";
import { t } from "./i18n";
import { asCopied, followLeftOut, letGoLeftOut, wordsOf } from "./cellsLeftOut";

export function LeftOut({ user, fileId }: { user: string; fileId: string }) {
  const [cells, setCells] = useState<Cell[]>([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setCells([]);
    return followLeftOut(user, fileId, (now) => (setCells(now), setCopied(false)));
  }, [user, fileId]);
  if (!cells.length) return null;
  return (
    <div className="office-banner left-out" role="alert">
      <div>
        {t("leftOut.said")}
        <ul>
          {cells.map((cell) => {
            const name = cellName(cell.sheet, cell.cell);
            return <li key={name}><strong>{name}</strong> <span>{wordsOf(cell)}</span></li>;
          })}
        </ul>
      </div>
      <button className="pill" onClick={() => void copyText(asCopied(cells)).then(setCopied)}>{t(copied ? "leftOut.copied" : "leftOut.copy")}</button>
      <button className="round small" aria-label={t("comments.close")} onClick={() => (setCells([]), void letGoLeftOut(user, fileId))}><CloseIcon /></button>
    </div>
  );
}
