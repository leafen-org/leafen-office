// The band over the screens that says where what wasn't saved of a file went, or that it waits here (leftTold.ts).
import { useEffect, useState } from "react";
import { fileNameInLine } from "@leafen/shared-web/fileNames";
import { t, type MessageKey } from "./i18n";
import { editorAddress, homeOf } from "./kinds";
import { leftRead, leftSaid, onLeftSaid, type LeftSaying } from "./leftTold";

const words: Record<LeftSaying["what"], MessageKey> = { left: "fate.leftOf", kept: "fate.keptOf", waits: "fate.waitsOf", heldWaits: "fate.heldWaitsOf" };

export function LeftSaid({ user }: { user: string }) {
  const [said, setSaid] = useState(() => leftSaid(user)[0]);
  useEffect(() => {
    const look = () => setSaid(leftSaid(user)[0]);
    look();
    return onLeftSaid(look);
  }, [user]);
  if (!said) return null;
  const { copy } = said;
  return (
    <div className="server-band" role="status">
      <span className="server-band-text">{copy ? t(copy.beside ? "earlier.copiedBeside" : "earlier.copied", { name: fileNameInLine(copy.name) }) : t(words[said.what], { name: fileNameInLine(said.name) })}</span>
      {copy && <a className="server-band-open" href={editorAddress(homeOf(copy.type) ?? "document", copy.id)}>{t("fate.openCopy")}</a>}
      <button type="button" className="server-band-open" onClick={() => leftRead(user)}>{t("earlier.close")}</button>
    </div>
  );
}
