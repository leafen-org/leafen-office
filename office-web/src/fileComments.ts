// The drive's comments on an open file, as all of its page shows them: how many are open, on the button in the head
// (EditorHead.tsx); what they say, in their panel (CommentsPanel.tsx); and what they are on, marked in a file only read
// (partComments.tsx). Read once for them all as the file opens, and again as the drive tells of the file, so that what
// others write and resolve meanwhile shows whether the panel is open or not: nothing else in the editor told that someone
// had said something of the file.
import { followDriveChanges } from "@leafen/shared-web/driveChanges";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { useCallback, useSyncExternalStore } from "react";
import { driveGet } from "./api";
import type { Comment as CommentRecord, CommentList, Reply as ReplyRecord } from "./commentsWire.generated";
import type { DriveUser } from "./filesWire.generated";
import { refusalOf } from "./refusals";

// The drive's comments and replies (leafen-drive/contracts/drive-comments-wire.json), with the fields asked for of them.
type Person = Pick<DriveUser, "displayName" | "me">;
type Reply = Pick<ReplyRecord, "id" | "content" | "action" | "createdTime"> & { author: Person };
/** One, with the part of the file it is about where it is about one: commentParts.ts, commentStanding.ts. */
export type Comment = Pick<CommentRecord, "id" | "content" | "resolved" | "createdTime" | "anchor" | "leafenRevisionId" | "quotedFileContent"> & { author: Person; replies: Reply[] };
type Comments = Partial<Omit<CommentList, "comments">> & { comments: Comment[] };

const fields = "nextPageToken,comments(id,content,resolved,createdTime,anchor,leafenRevisionId,quotedFileContent,author(displayName,me),replies(id,content,action,createdTime,author(displayName,me)))";
export const commentsOf = (fileId: string) => `/drive/v3/files/${encodeURIComponent(fileId)}/comments`;

/** Asks the drive for something of a file's comments, or has it do something to them. */
export async function askComments<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetchSignedIn(path, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined });
  if (!response.ok) throw await refusalOf(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** All of a file's comments: a page of them after another for as long as the drive says there are more. */
async function all(fileId: string): Promise<Comment[]> {
  const comments: Comment[] = [];
  for (let page = ""; ;) {
    const list = await askComments<Comments>(`${commentsOf(fileId)}?${new URLSearchParams({ fields, pageSize: "100", ...(page ? { pageToken: page } : {}) })}`);
    comments.push(...list.comments);
    if (!list.nextPageToken) return comments;
    page = list.nextPageToken;
  }
}

/** A file's comments, once read, and who shows them. */
class Kept {
  comments: Comment[] | null = null;
  private asked = 0;
  private shownBy = new Set<() => void>();
  private stop = () => {};
  constructor(private readonly fileId: string) {}

  /** Reads them, the last asked for being those shown. */
  async read(): Promise<void> {
    const turn = ++this.asked;
    const comments = await all(this.fileId);
    if (turn !== this.asked) return;
    this.comments = comments;
    for (const tell of this.shownBy) tell();
  }

  /** Has `tell` called as they change; answers how to stop. */
  shows(tell: () => void): () => void {
    this.shownBy.add(tell);
    if (this.shownBy.size === 1) {
      // Those that don't come leave what is there: the panel asks again as it opens, and says why.
      const again = () => void this.read().catch(() => undefined);
      again();
      this.stop = followDriveChanges(driveGet, "id", (changes) => changes.some((one) => one.fileId === this.fileId) && again());
    }
    return () => {
      this.shownBy.delete(tell);
      if (this.shownBy.size) return;
      this.stop();
      if (kept.get(this.fileId) === this) kept.delete(this.fileId);
    };
  }
}
const kept = new Map<string, Kept>();
function keptOf(fileId: string): Kept {
  const held = kept.get(fileId) ?? new Kept(fileId);
  kept.set(fileId, held);
  return held;
}

const none = () => () => {};
/** The comments of a file, null till they are read, or with no file to read them of; and how to have them read again. */
export function useFileComments(fileId: string | null): { comments: Comment[] | null; read: () => Promise<void> } {
  const shows = useCallback((tell: () => void) => (fileId === null ? none() : keptOf(fileId).shows(tell)), [fileId]);
  const comments = useSyncExternalStore(shows, () => (fileId === null ? null : keptOf(fileId).comments));
  const read = useCallback(async () => (fileId === null ? undefined : keptOf(fileId).read()), [fileId]);
  return { comments, read };
}
