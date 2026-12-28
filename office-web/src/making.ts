// What the organization keeps the person from making, asked once by whatever makes a file in the office — a home's cards, its gallery
// and what is dropped on it, an editor's New and Make a copy —, so that none leads to a file the server then refuses.
import { useEffect, useState } from "react";
import { driveSettings, STARTING } from "./driveSettings";
import type { MessageKey } from "./i18n";
import type { OrganizationLets } from "./settingsWire.generated";

/** Why the person makes or puts in no file, and why no new document, a file too; each null where they may, and until the drive has said. */
export type NotMade = { files: MessageKey | null; documents: MessageKey | null };

export const notMade = ({ createFiles, createDocuments }: Pick<OrganizationLets, "createFiles" | "createDocuments">): NotMade =>
  ({ files: createFiles ? null : "refused.making", documents: createDocuments ? null : "refused.making" });

export function useNotMade(): NotMade {
  const [not, setNot] = useState<NotMade>({ files: null, documents: null });
  // Asked as a page starts, it takes the settings read a moment before (driveSettings.ts).
  useEffect(() => void driveSettings(STARTING).then(({ organization }) => setNot(notMade(organization)), () => undefined), []);
  return not;
}
