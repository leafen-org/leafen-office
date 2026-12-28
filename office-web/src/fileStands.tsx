// How an editor's file stands, over what is in it: its approvals
// (approvalBand.tsx), its lock (fileLock.tsx) and whether the person comments on
// it, all told by the same word of the drive's, once as the file is shown and at
// each change of it (fileFate.tsx) — as is what is read of it and not edited,
// which is of the version they are told of (readingFollows.ts). One for every
// editor.
import { useCallback, useState, type ReactNode } from "react";
import { useApprovalBand } from "./approvalBand";
import { useFileLock } from "./fileLock";
import type { FateFacts, MayComment } from "./fileFate";

type Lock = Parameters<typeof useFileLock>[0];

export function useFileStands({ open, onOpen, readAgain, ...of }: Omit<Lock, "approving"> & {
  /** The approvals are beside the file. */ open: boolean; onOpen: () => void; /** Hears of the file's newest version. */ readAgain: (head: string | undefined) => void;
}): {
  /** Under the tools: the approvals' band, and what the lock tells or asks over the page. */
  band: ReactNode; heard: (file: FateFacts) => void;
  /** What the person may do with its comments now, whoever locked it or let go of its lock since it was opened. */ may: MayComment | undefined;
  /** The file's newest version, as last told of. */ head: string | undefined;
} & Pick<ReturnType<typeof useApprovalBand>, "pane"> & Pick<ReturnType<typeof useFileLock>, "banner" | "lock"> {
  const approvals = useApprovalBand({ fileId: of.fileId, open, onOpen });
  const { banner, lock, over, heard: lockHeard } = useFileLock({ ...of, approving: approvals.running });
  const { heard: approvalsHeard } = approvals;
  const [may, setMay] = useState<MayComment>();
  const [head, setHead] = useState<string>();
  const heard = useCallback((file: FateFacts) => {
    approvalsHeard(file);
    lockHeard(file);
    setMay(file.capabilities);
    setHead(file.headRevisionId);
    readAgain(file.headRevisionId);
  }, [approvalsHeard, lockHeard, readAgain]);
  return { band: <>{approvals.band}{over}</>, heard, may: may ?? of.facts?.capabilities, head, pane: approvals.pane, banner, lock };
}
