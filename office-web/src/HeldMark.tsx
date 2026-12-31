// The mark by the name of a file its person may not take out of its page: who
// turned that off and what is off, over it, and the drive's security
// limitations as it is pressed (DrivePane.tsx), where a finger that points at
// nothing reads the same. Without it the menus' grey lines were met one by one.
import { useEffect, useState } from "react";
import { ShieldIcon } from "@leafen/shared-web/icons";
import { driveGet } from "./api";
import { t } from "./i18n";
import type { DriveFacts } from "./wopi";

type Limits = Pick<DriveFacts, "leafenLimits">;

/** Who keeps the file from being taken; none where that isn't told. */
const keeper = (file: Limits | null) => file?.leafenLimits?.find(({ limits }) => limits.includes("download"))?.source;

export function HeldMark({ fileId, facts, onOpen }: { fileId: string; facts: DriveFacts; onOpen: () => void }) {
  const [since, setSince] = useState<Limits | null>(null);
  const known = keeper(facts), by = known ?? keeper(since);
  // Held since it was opened: what the file was opened with doesn't say by whom.
  useEffect(() => {
    if (known) return;
    let live = true;
    driveGet<Limits>(`/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=leafenLimits`).then((file) => live && setSince(file), () => undefined);
    return () => {
      live = false;
    };
  }, [fileId, known]);
  return (
    <button className="round small head-held" aria-label={t("menu.restrictions")} title={t(by ? `kept.by.${by}` : "refused.download")} onClick={onOpen}>
      <ShieldIcon />
    </button>
  );
}
