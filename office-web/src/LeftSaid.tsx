// The band over the screens that says where what wasn't saved of a file its person might not take went (leftTold.ts).
import { useEffect, useState } from "react";
import { fileNameInLine } from "@leafen/shared-web/fileNames";
import { t } from "./i18n";
import { leftRead, leftSaid, onLeftSaid } from "./leftTold";

export function LeftSaid({ user }: { user: string }) {
  const [said, setSaid] = useState(() => leftSaid(user)[0]);
  useEffect(() => {
    const look = () => setSaid(leftSaid(user)[0]);
    look();
    return onLeftSaid(look);
  }, [user]);
  if (!said) return null;
  return (
    <div className="server-band" role="status">
      <span className="server-band-text">{t(said.what === "left" ? "fate.leftOf" : "fate.keptOf", { name: fileNameInLine(said.name) })}</span>
      <button type="button" className="server-band-open" onClick={() => leftRead(user)}>{t("earlier.close")}</button>
    </div>
  );
}
