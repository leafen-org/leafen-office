// Why a save failed, as the editor's head and the band under it say it, with what the person can do: what keeps it from
// the drive is in the refusal the drive answered (leafen-drive/drive/wopi). The editor tries again by itself all the while
// (saves.ts), and it is said no more once one goes through. Where the drive can't be reached nothing of it is said here:
// the head's card tells of working without a connection, which is of use then alone.
import { useCallback, useState } from "react";
import { joinSentences } from "@leafen/shared-web/sentenceGap";
import { t, type MessageKey } from "./i18n";
import type { FullStorage } from "./errorsWire.generated";
import { Refusal, storageName } from "./refusals";
import { StaysOpen } from "./reopen";
import type { SaveState } from "./saves";
import { LockedElsewhere, NewerVersion, Unreached } from "./wopi";

export type SaveFailure = {
  /** What came of the file in the drive meanwhile, said before why: its newer version, which what was changed here keeps from opening. */
  first?: MessageKey;
  why: MessageKey;
  /** Whom that names. */
  who?: string;
  /** It is the file's owner who can do something about it: a letter to them is offered (OwnerLetter.tsx). */
  tellOwner?: true;
  /** Where the person can do something about it, and what that is called. */
  go?: { at: string; label: MessageKey };
};

const storage: SaveFailure = { why: "saveFailed.storage", go: { at: "/drive/quota", label: "saveFailed.seeStorage" } };
/** Where it isn't the person's own storage that is full: they have nothing to free, and their own storage's page says nothing of it. */
const othersStorage: Record<FullStorage["of"], SaveFailure> = {
  owner: { why: "saveFailed.storageOwner", tellOwner: true }, drive: { why: "saveFailed.storageDrive" }, server: { why: "saveFailed.storageServer" },
};
const byReason: Record<string, SaveFailure> = {
  storageQuotaExceeded: storage,
  uploadTooLarge: { why: "saveFailed.tooLarge" },
  teamDriveFileLimitExceeded: { why: "saveFailed.driveFull" },
  insufficientFilePermissions: { why: "saveFailed.permission" },
  domainPolicy: { why: "saveFailed.policy" },
  fileCreationDisabled: { why: "saveFailed.policy" },
};
const byStatus: Record<number, SaveFailure> = {
  401: { why: "saveFailed.signIn" }, 403: { why: "saveFailed.permission" }, 404: { why: "saveFailed.permission" }, 409: { why: "saveFailed.elsewhere" },
  413: byReason.uploadTooLarge, 501: { why: "saveFailed.permission" }, 507: storage,
};

const under: Record<StaysOpen["since"], MessageKey> = { newer: "saveFailed.newerCame", taken: "saveFailed.takenSince" };

/** What the head and the band say of it. */
export const saidOfFailure = ({ first, why, who }: SaveFailure): string => joinSentences([first && t(first), t(why, { name: who ?? "" })]);

/** What to say of a save that failed; null where the drive couldn't be reached. */
function failureOf(error: unknown): SaveFailure | null {
  if (error instanceof StaysOpen) {
    const refused = failureOf(error.refused);
    return refused && { ...refused, first: under[error.since] };
  }
  if (error instanceof Unreached) return null;
  if (error instanceof LockedElsewhere || error instanceof NewerVersion) return byStatus[409];
  if (error instanceof Refusal) {
    // A server paused, moved or standing by says so in its own band (ServerBand.tsx); one whose file was held doesn't.
    if (error.status === 503 && error.reason !== "backendError") return null;
    if (error.storage) return { ...othersStorage[error.storage.of], who: storageName(error.storage) };
    return byReason[error.reason] ?? byStatus[error.status] ?? { why: "saveFailed.server" };
  }
  return { why: "saveFailed.server" };
}

/** How an editor's file is kept, as its saves tell it (saves.ts keepSaves), and why it isn't where a save failed: said on while it is tried again, till one is through or fails by something else. */
export function useSaveState(): { state: SaveState; failing: SaveFailure | null; told: (now: SaveState, why?: unknown) => void } {
  const [state, setState] = useState<SaveState>("saved");
  const [failing, setFailing] = useState<SaveFailure | null>(null);
  const told = useCallback((now: SaveState, why?: unknown) => {
    setState(now);
    if (now !== "saving") setFailing(now === "failed" ? failureOf(why) : null);
  }, []);
  return { state, failing, told };
}
