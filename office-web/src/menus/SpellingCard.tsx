// Tools › Spelling and grammar check of a document, a card over its top right: what may be wrong, chosen in the document,
// and what it may be instead, with Ignore and Accept; the one before it and the one after; and a list of what is done to
// every one of the word. Where there is nothing it says so, and what it checks. Its look is the suggested edits' box's
// (reading-review.css), its steps spelling.ts's. A word pressed in the document has a box of its own (links/spelled.ts).
import { useEffect, useMemo, useRef, useState } from "react";
import { CaretDownIcon, CaretUpIcon, CloseIcon, MoreVerticalIcon } from "@leafen/shared-web/icons";
import { t, type MessageKey } from "../i18n";
import { speller, type Issue } from "./spelling";
import "../reading-review.css";
import "./spelling-card.css";

export function SpellingCard({ engine, asked, ran, onRefused, onClose }: {
  engine: (command: string, params?: object) => Promise<unknown>;
  /** How many times it was asked for: again while it is open, it goes on from where the caret is. */
  asked: number;
  ran: () => void;
  onRefused: (error: unknown) => void;
  onClose: () => void;
}) {
  const steps = useMemo(() => speller(engine), [engine]);
  /** What is shown: null where nothing is left, and undefined till it has been looked for. */
  const [shown, setShown] = useState<Issue | null | undefined>(undefined);
  const [list, setList] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  // One at a time: a second press would be done to what the first goes on to, which hasn't been seen.
  const step = (act: () => Promise<Issue | null>) => {
    if (busy.current) return;
    busy.current = true;
    setList(false);
    void act().then(setShown, onRefused).finally(() => ((busy.current = false), ran()));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => step(steps.next), [steps, asked]);
  // The keys go to what is likeliest pressed: as it is asked for, and from a button that is gone with what it was for.
  const came = useRef(0);
  useEffect(() => {
    const on = document.activeElement;
    if (shown === undefined || (came.current === asked && on !== document.body && !(on instanceof HTMLButtonElement && on.disabled))) return;
    came.current = asked;
    primary.current?.focus({ preventScroll: true });
  }, [shown, asked]);
  if (shown === undefined) return null;
  const [likeliest, ...others] = shown?.suggestions ?? [];
  const round = (label: MessageKey, Icon: typeof CloseIcon, press: () => void, off = false) => (
    <button type="button" className="round" title={t(label)} aria-label={t(label)} disabled={off} onClick={press}><Icon size={20} /></button>
  );
  const everyOne = (label: MessageKey, act: (issue: Issue) => Promise<Issue | null>) => (
    // The keys stay with the card as the list goes: the document would take them, and write over the word chosen.
    <button type="button" role="menuitem" onClick={() => (primary.current?.focus({ preventScroll: true }), shown && step(() => act(shown)))}>{t(label)}</button>
  );
  return (
    <div className="reading-review spelling-card" role="dialog" aria-labelledby="spelling-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") return event.stopPropagation(), list ? setList(false) : onClose();
        if (event.code === "KeyZ" && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) event.preventDefault(), step(steps.undo);
      }}>
      <div className="reading-review-head">
        <h2 id="spelling-title">{t("tools.spelling")}</h2>
        {round("review.previous", CaretUpIcon, () => step(() => steps.previous(shown)), !shown)}
        {round("review.next", CaretDownIcon, () => step(steps.next), !shown)}
        {shown?.kind === "spelling" && (
          <span className="spelling-more">
            <button type="button" className="round" title={t("spelling.more")} aria-label={t("spelling.more")} aria-haspopup="menu" aria-expanded={list} onClick={() => setList(!list)}>
              <MoreVerticalIcon size={20} />
            </button>
            {list && <div className="review-list" role="menu">{everyOne("spelling.ignoreAll", steps.ignoreAll)}{everyOne("context.dictionary", steps.learn)}</div>}
          </span>
        )}
        {round("comments.close", CloseIcon, onClose)}
      </div>
      <div className="spelling-words" aria-live="polite">
        {shown ? (
          <>
            <p>{t(likeliest === undefined ? "spelling.unknown" : "spelling.change", { words: shown.text })}</p>
            {likeliest !== undefined && <strong>{likeliest}</strong>}
          </>
        ) : <p>{t("spelling.none")}</p>}
      </div>
      {shown && others.length > 0 && (
        <div className="spelling-others" role="group" aria-label={t("spelling.others")}>
          {others.map((text) => <button key={text} type="button" className="pill" onClick={() => step(() => steps.accept(shown, text))}>{text}</button>)}
        </div>
      )}
      <div className="reading-review-foot">
        {shown ? (
          <>
            <button ref={likeliest === undefined ? primary : undefined} type="button" className="pill" onClick={() => step(() => steps.ignore(shown))}>{t("context.ignore")}</button>
            {likeliest !== undefined && <button ref={primary} type="button" className="pill primary" onClick={() => step(() => steps.accept(shown, likeliest))}>{t("tools.accept")}</button>}
          </>
        ) : <button ref={primary} type="button" className="pill primary" onClick={onClose}>{t("ask.done")}</button>}
      </div>
    </div>
  );
}
