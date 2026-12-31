// A presentation's comments beside its slides, opened by View › Comments › Show all comments and as one is written: the
// file's own, each with its answers, slide by slide, where the drive's (CommentsPanel.tsx) are outside the file. The
// engine marks them nowhere on the slide, and its own pane says their times as they are in Greenwich, in English words.
// Each is answered, resolved and opened again here, in the file at once, and taken away by who wrote it, with its answers;
// pressed it has its slide.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { PlusIcon } from "@leafen/shared-web/icons";
import { giveWordsBack } from "@leafen/shared-web/wordsBack";
import { fileHere } from "./chartLinks";
import { useWhose } from "./commentWriters";
import { useDraft, useGoesIn } from "./drafts";
import { entered } from "./entered";
import { spokenBundle, t } from "./i18n";
import { slidesSaid, toComment, toSlide, type SlideComment, type SlidesSaid } from "./menus/slideComments";
import { PanelHead } from "./PanelParts";
import { saidOf } from "./refusals";
import { useWordsBeside } from "./wordsBeside";
import "./sheet-panels.css";
import "./slide-comments.css";

type Engine = (command: string, params?: object) => Promise<unknown>;

/** A time as the drive's comments say theirs, in this device's time; "" where the file has none that can be read. */
function when(date: string): string {
  const at = new Date(date);
  return Number.isNaN(at.getTime()) ? "" : at.toLocaleString(spokenBundle() || "en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function SlideComments({ engine, seen, ran, onAdd, onClose }: {
  engine: Engine;
  seen?: unknown;
  ran: () => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const [there, setThere] = useState<SlidesSaid | null>(null);
  const whose = useWhose();
  const [answers, write] = useWordsBeside(`slides ${fileHere() ?? ""}`);
  const [showResolved, setShowResolved] = useState(false);
  const [failed, setFailed] = useState("");
  const sheet = useRef<HTMLElement>(null);
  const asked = useRef(0);
  /** The answers on their way into the file. */
  const [going, setGoing] = useState(0);
  const written = Object.values(answers).some((words) => words.trim());
  useDraft(going > 0);

  const read = useCallback(async () => {
    const turn = ++asked.current;
    const next = await slidesSaid(engine);
    if (turn === asked.current) setThere(next);
  }, [engine]);
  const wrong = useCallback((error: unknown) => setFailed(saidOf(error)), []);
  useEffect(() => void read().catch(wrong), [read, seen, wrong]);

  // The one just written is brought to be seen; as the sheet opens, the last of the slide the person is at.
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!there) return;
    const all = there.slides.flatMap(({ said }) => said), was = known.current;
    known.current = new Set(all.map(({ key }) => key));
    const shows = was ? all.filter(({ key }) => !was.has(key)) : all.filter(({ slide, resolved }) => slide === there.at && !resolved);
    const last = shows.at(-1);
    if (last) sheet.current?.querySelector(`[data-comment="${CSS.escape(last.key)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [there]);

  const act = (work: Promise<unknown>) => {
    setFailed("");
    return work.catch(wrong).then(() => (ran(), read())).catch(wrong);
  };
  const answer = (comment: SlideComment) => {
    const text = (answers[comment.key] ?? "").trim();
    if (!text) return;
    // Answered, one resolved is open again.
    const steps: [string, object][] = [...(comment.resolved ? [["comment.resolve", { resolved: false }] as [string, object]] : []), ["comment.reply", { text }]];
    // They leave the box as they go, what is typed next being the next answer's, and come back where they weren't taken.
    write(comment.key, () => "");
    setGoing((now) => now + 1);
    return act(toComment(engine, comment, ...steps).catch((error: unknown) => {
      giveWordsBack(text, (change) => write(comment.key, change), " ");
      throw error;
    }).finally(() => setGoing((now) => now - 1)));
  };
  useGoesIn(written, async () => {
    for (const { said } of there?.slides ?? []) for (const comment of said) await answer(comment);
  });

  /** Escape closes the sheet; from an answer with words in it, it leaves the box and them there. */
  const escapes = (event: ReactKeyboardEvent) => {
    if (!fieldEscape(event) || event.defaultPrevented) return;
    const box = event.target;
    if (box instanceof HTMLInputElement && box.type !== "checkbox" && box.value.trim()) box.blur();
    else onClose();
  };

  const seenNow = ({ resolved, key }: SlideComment) => showResolved || !resolved || answers[key]?.trim();
  const shown = (there?.slides ?? []).map(({ slide, said }) => ({ slide, said: said.filter(seenNow) })).filter(({ said }) => said.length);
  return (
    <aside ref={sheet} className="comments sheet-panel slide-comments" aria-label={t("comments.title")} onKeyDown={escapes}>
      <PanelHead title={t("comments.title")} onClose={onClose} />
      <div className="slide-comments-top">
        <button type="button" className="pill part-first" onClick={onAdd}><PlusIcon size={18} />{t("insert.comment")}</button>
        <label className="comments-resolved">
          <input type="checkbox" checked={showResolved} onChange={(event) => setShowResolved(event.target.checked)} />
          {t("comments.showResolved")}
        </label>
      </div>
      {failed && <p className="compare-failed" role="alert">{failed}</p>}
      {there && !shown.length && <p className="muted">{t("comments.none")}</p>}
      {shown.map(({ slide, said }) => (
        <section key={slide} aria-label={t("check.slide", { n: slide + 1 })}>
          <button type="button" className="slide-comments-slide" aria-current={slide === there?.at || undefined} onClick={() => void act(toSlide(engine, slide))}>{t("check.slide", { n: slide + 1 })}</button>
          {said.map((comment) => (
            <article key={comment.key} data-comment={comment.key} className={`comment${comment.resolved ? " resolved" : ""}`}
              onClick={(event) => !(event.target as Element).closest("button, input") && void act(toSlide(engine, slide))}>
              <header>
                <span className="comment-who"><strong>{comment.author}</strong><span className="muted small">{when(comment.date)}</span></span>
                <button type="button" className="text-button" onClick={() => void act(toComment(engine, comment, ["comment.resolve", { resolved: !comment.resolved }]))}>
                  {t(comment.resolved ? "comments.reopen" : "comments.resolve")}
                </button>
                {whose(comment) !== "theirs" && (
                  <button type="button" className="text-button" onClick={() => void act(toComment(engine, comment, ["comment.delete", {}]))}>{t("comments.delete")}</button>
                )}
              </header>
              <p className="comment-text" data-own-words>{comment.text}</p>
              {comment.replies.map((reply, at) => (
                <div key={at} className="comment-reply">
                  <span className="comment-who"><strong>{reply.author}</strong><span className="muted small">{when(reply.date)}</span></span>
                  <p className="comment-text" data-own-words>{reply.text}</p>
                </div>
              ))}
              <div className="comment-answer">
                <input value={answers[comment.key] ?? ""} onChange={(event) => write(comment.key, () => event.target.value)}
                  onKeyDown={(event) => entered(event) && void answer(comment)} placeholder={t("comments.reply")} aria-label={t("comments.reply")} />
              </div>
            </article>
          ))}
        </section>
      ))}
    </aside>
  );
}
