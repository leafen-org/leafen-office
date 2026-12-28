// The drive's comments on the open file, beside the editor: kept outside
// the file, so anyone who may comment does — reading it while someone else
// edits it too. Each comment has its replies; a reply resolves it or opens
// it again; an author edits nothing here but deletes their own. What others
// write and resolve meanwhile shows as the drive tells of the file
// (fileComments.ts). One on a part of the file has the words it was made on, and
// beside a file read, where the part is marked (partComments.tsx), a press on it
// goes there.
import { commentBody } from "@leafen/shared-web/commentParts";
import { sentencePlaces } from "@leafen/shared-web/sentencePlaces";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { CloseIcon } from "@leafen/shared-web/icons";
import { giveWordsBack } from "@leafen/shared-web/wordsBack";
import { entered, sentByKeys } from "./entered";
import { askComments, commentsOf, useFileComments, type Comment } from "./fileComments";
import { spokenBundle, t } from "./i18n";
import type { PartComments } from "./partComments";
import { saidOf } from "./refusals";
import { useWordsBeside } from "./wordsBeside";
import type { CommentBody } from "./commentsWire.generated";

/** The words of the file a comment is on, where it is on some. */
const wordsOf = ({ quotedFileContent: quoted }: Comment) => (quoted?.mimeType === "text/plain" ? quoted.value : "");

/** `mayComment` false: the comments are only read, by one who may only view and by anyone of a locked file — no box, no reply, no resolving or deleting. A box with words in it as the file is locked stays with them. */
export function CommentsPanel({ fileId, mayComment = true, writes = 0, parts = null, onClose }: {
  fileId: string; mayComment?: boolean; /** The times a new comment was asked for (useBeside.tsx). */ writes?: number;
  /** What they are on, marked in the file beside them. */ parts?: PartComments | null; onClose: () => void;
}) {
  const base = commentsOf(fileId);
  const { comments, read } = useFileComments(fileId);
  // A new comment's words are by no ID, an answer's by its comment's.
  const [written, write] = useWordsBeside(`comments ${fileId}`);
  const draft = written[""] ?? "";
  const [showResolved, setShowResolved] = useState(false);
  const [failed, setFailed] = useState("");
  // Why something wasn't taken holds no longer once the file is locked or let go of.
  useEffect(() => setFailed(""), [mayComment]);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (writes) box.current?.focus();
  }, [writes]);
  // Closed, no card is open, and the words of the file a comment was begun on are let go of, but not once some of it is
  // written: that is held (wordsBeside.ts), and opened again it would have been one on the whole file.
  const close = parts?.close;
  const begun = useRef(false);
  begun.current = Boolean(draft.trim());
  useEffect(() => () => close?.(begun.current), [close]);
  const load = useCallback(() => void read().catch((error: unknown) => setFailed(saidOf(error))), [read]);
  useEffect(load, [load]);
  const act = (work: Promise<unknown>) => work.then(() => load(), (error: unknown) => setFailed(saidOf(error)));
  // A comment's resolving isn't sent again by a second press before the drive has answered. Words leave their box as
  // they go, so what is typed straight after is the next comment's or reply's; words that didn't go come back to it.
  const sending = useRef(new Set<string>());
  const send = (what: string, work: () => Promise<unknown>) => {
    if (sending.current.has(what)) return false;
    sending.current.add(what);
    void act(work().finally(() => sending.current.delete(what)));
    return true;
  };
  const add = () => {
    const content = draft.trim();
    if (!content) return;
    write("", () => "");
    const part = parts?.draft;
    const body = (part ? commentBody(part, content, parts.pages()) : { content }) satisfies CommentBody;
    const made = askComments<Pick<Comment, "id">>(`${base}?fields=id`, { method: "POST", body: JSON.stringify(body) }).catch((error: unknown) => {
      giveWordsBack(content, (change) => write("", change));
      throw error;
    });
    if (!part) return void act(made);
    parts.sent(part, made.then(({ id }) => id));
    made.catch((error: unknown) => setFailed(saidOf(error)));
  };
  // Asked for by the keys a moment after they were pressed, with all that is written by then.
  const adds = useRef(add);
  adds.current = add;
  const reply = (comment: Comment, action?: "resolve" | "reopen") => {
    const content = (written[comment.id] ?? "").trim();
    if (!content && !action) return;
    const answer = () => askComments(`${base}/${comment.id}/replies?fields=id`, { method: "POST", body: JSON.stringify({ content, ...(action ? { action } : {}) } satisfies CommentBody) })
      .catch((error: unknown) => {
        if (content) giveWordsBack(content, (change) => write(comment.id, change), " ");
        throw error;
      });
    if (send(comment.id, answer) && content) write(comment.id, () => "");
  };
  // One resolved by someone else as it is answered here stays till its answer is sent.
  const shown = (comments ?? []).filter((comment) => showResolved || !comment.resolved || written[comment.id]?.trim());
  const when = (iso: string) => new Date(iso).toLocaleString(spokenBundle() || "en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  /** A press on a card, on none of its buttons and boxes, goes to what it is on. */
  const pressed = (event: MouseEvent, comment: Comment) => {
    if (comment.anchor && !(event.target as Element).closest("button, input") && window.getSelection()?.isCollapsed !== false) parts?.go(comment.id);
  };
  return (
    <aside className="comments" aria-label={t("comments.title")}>
      <div className="comments-head">
        <h2>{t("comments.title")}</h2>
        <span className="head-gap" />
        <label className="comments-resolved">
          <input type="checkbox" checked={showResolved} onChange={(event) => setShowResolved(event.target.checked)} />
          {t("comments.showResolved")}
        </label>
        <button className="round small" aria-label={t("comments.close")} title={t("comments.close")} onClick={onClose}><CloseIcon /></button>
      </div>
      {mayComment && <p className="muted small">{t("comments.note")}</p>}
      {(mayComment || draft) && (
        <div className="comments-new">
          {parts?.draft && (
            <p className="comment-on">
              <span className="comment-quote" data-own-words>{parts.draft.words}</span>
              <button className="round small" aria-label={t("comments.onWholeFile")} title={t("comments.onWholeFile")} onClick={() => (parts.letGo(), box.current?.focus())}><CloseIcon size={18} /></button>
            </p>
          )}
          <textarea ref={box} value={draft} onChange={(event) => write("", () => event.target.value)}
            onKeyDown={(event) => sentByKeys(event, () => adds.current())} placeholder={t("comments.placeholder")} aria-label={t("comments.placeholder")} rows={3} />
          <button className="pill primary" disabled={!draft.trim()} onClick={add}>{t("comments.add")}</button>
        </div>
      )}
      {failed && <p role="alert">{failed}</p>}
      {comments && shown.length === 0 && <p className="muted">{t("comments.none")}</p>}
      {shown.map((comment) => (
        <article key={comment.id} data-comment={comment.id} className={`comment${comment.resolved ? " resolved" : ""}${parts?.chosen === comment.id ? " chosen" : ""}`} onClick={(event) => pressed(event, comment)}>
          <header>
            <span className="comment-who">
              <strong>{comment.author.displayName}</strong>
              <span className="muted small">{when(comment.createdTime)}</span>
            </span>
            {mayComment && (
              <button className="text-button" onClick={() => reply(comment, comment.resolved ? "reopen" : "resolve")}>
                {comment.resolved ? t("comments.reopen") : t("comments.resolve")}
              </button>
            )}
            {mayComment && comment.author.me && (
              <button className="text-button" onClick={() => void act(askComments(`${base}/${comment.id}`, { method: "DELETE" }))}>{t("comments.delete")}</button>
            )}
          </header>
          {parts?.standing.get(comment.id)?.earlier !== undefined && <p className="muted small comment-earlier">{t("comments.earlier")}</p>}
          {wordsOf(comment) && (parts && comment.anchor
            ? <button className="comment-quote" data-own-words onClick={() => parts.go(comment.id)}>{wordsOf(comment)}</button>
            : <p className="comment-quote" data-own-words>{wordsOf(comment)}</p>)}
          <p className="comment-text" data-own-words>{comment.content}</p>
          {comment.replies.map((answer) => (
            <div key={answer.id} className="comment-reply">
              {answer.action === "resolve" || answer.action === "reopen"
                ? sentencePlaces({ who: <strong>{answer.author.displayName}</strong> }, (at) => t(answer.action === "resolve" ? "comments.resolvedBy" : "comments.reopenedBy", at),
                  (said) => <span className="muted small">{said}</span>)
                : <strong>{answer.author.displayName}</strong>}
              {answer.content && <p className="comment-text" data-own-words>{answer.content}</p>}
            </div>
          ))}
          {(mayComment || written[comment.id]) && (
            <div className="comment-answer">
              <input value={written[comment.id] ?? ""} onChange={(event) => write(comment.id, () => event.target.value)}
                onKeyDown={(event) => entered(event) && reply(comment)} placeholder={t("comments.reply")} aria-label={t("comments.reply")} />
            </div>
          )}
        </article>
      ))}
    </aside>
  );
}
