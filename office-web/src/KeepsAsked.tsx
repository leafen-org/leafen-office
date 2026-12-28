// Keeps on this device what the person asked to have here while a page of the
// office's is open, and sends what they changed here without the server
// (keepingAsked.ts). What went in a copy — another version of its file come in
// meanwhile, or the file no longer theirs to change, or to open — a band over
// the page says, with which it was, every file and the way to each copy, until
// it is put away. The drive says the same (leafen-drive/drive-web/src/offline/sentSaid.ts).
import { useEffect, useState } from "react";
import { fileNameInLine } from "@leafen/shared-web/fileNames";
import { joinSentences } from "@leafen/shared-web/sentenceGap";
import { CopyOpened } from "./CopyOpened";
import { t, type MessageKey } from "./i18n";
import { listed } from "./joined";
import { keepAsked } from "./keepingAsked";
import type { Copied, Since } from "./offline";

const words: Record<Since, readonly [one: MessageKey, several: MessageKey]> = {
  newer: ["offline.sentCopy", "offline.sentCopies"], read: ["offline.sentCopyRead", "offline.sentCopiesRead"], away: ["offline.sentCopyAway", "offline.sentCopiesAway"],
};

/** Why, and of which files. */
function said(copies: Copied[]): string {
  return joinSentences((Object.keys(words) as Since[]).map((since) => {
    const names = copies.filter((copy) => copy.since === since).map(({ name }) => fileNameInLine(name));
    const [one, several] = words[since];
    return names.length > 1 ? t(several, { count: names.length, names: listed(names) }) : names.length ? t(one, { name: names[0] }) : null;
  }));
}

export function KeepsAsked({ user }: { user: string }) {
  const [copies, setCopies] = useState<Copied[]>([]);
  useEffect(() => keepAsked(user, (more) => setCopies((all) => [...all, ...more])), [user]);
  if (!copies.length) return null;
  const one = copies.length === 1;
  return (
    <div className="server-band copies" role="status">
      <div className={`server-band-copies ${one ? "" : "several"}`}>
        <span className="server-band-text">{said(copies)}</span>
        {copies.map(({ copy }) => copy && <CopyOpened key={copy} id={copy} className="server-band-open" named={!one} />)}
      </div>
      <button type="button" className="server-band-open" onClick={() => setCopies([])}>{t("earlier.close")}</button>
    </div>
  );
}
