// The cards beside a document edited (EditorMargin.tsx), each as one read has it (marginCards.tsx) with what is done to
// it: a suggestion accepted or rejected; a comment resolved, answered, taken away and, one's own, written anew; and a
// comment being written, which is in the document once it is sent.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { CheckIcon, CloseIcon, MoreVerticalIcon } from "@leafen/shared-web/icons";
import type { Change, Suggestion, Thread } from "./documentMarks";
import { useDraft, useGoesIn } from "./drafts";
import { sentByKeys } from "./entered";
import { t, type MessageKey } from "./i18n";
import { keysToDocument } from "./keysBack";
import { listed } from "./joined";
import { CardHead, suggestedWords, type Side } from "./marginCards";
import { Menu, type MenuItem } from "./Menu";

/** How something is written, as the engine names it, in the screens' words; what has none is told as formatting. */
const ways: Record<string, MessageKey> = {
  bold: "format.bold", italic: "format.italic", underline: "format.underline", strike: "format.strike", font: "tool.font", size: "tool.size",
  color: "tool.textColour", highlight: "tool.highlight", style: "format.paragraphStyles", numbering: "format.lists",
};
const levels: Record<string, MessageKey> = { superscript: "format.superscript", subscript: "format.subscript" };
function formatted({ parts }: Suggestion): string {
  const names = parts.flatMap(({ props = [] }) => props).map(({ prop, value }) => (prop === "vertAlign" ? levels[String(value)] : ways[prop])).filter(Boolean);
  return listed([...new Set(names)].map((name) => t(name)));
}

/** What a document holds beside words, as the engine names it, in the menus' words. */
const things: Record<string, MessageKey> = {
  image: "insert.image", graphic: "insert.chart", textBox: "insert.textBox", equation: "insert.equation", field: "param.field", footnote: "insert.footnote", endnote: "insert.endnote",
};
/** What the engine has as a letter that nobody reads: a table's cells, a page's, a column's and a line's end. */
const unread: [RegExp, MessageKey][] = [[/\t\n/u, "insert.table"], [/\f/u, "insert.pageBreak"], [/\u000E/u, "insert.columnBreak"], [/\n|^$/u, "margin.paragraph"]];
const plain = (text: string) => text.replace(/[\s\u000E\uFFFC]+/gu, "");

/** One side of a suggestion, where it has any of it: its words and what is among them, or else what else it is of, `slight` beside words. */
function sideOf(parts: Change[]): (Side & { slight: boolean }) | undefined {
  if (!parts.length) return undefined;
  const text = parts.map((part) => part.text).join("");
  const held = parts.flatMap(({ holds }) => (holds ? [{ name: t(things[holds.type] ?? "insert.shape"), words: holds.words }] : []));
  // The words alone, not the line they were begun on.
  if (plain(text) || held.length) return { words: plain(text) && text.replace(/\uFFFC/gu, "").replace(/^[\n\t]+|[\n\t]+$/gu, ""), things: held, slight: false };
  const [, name] = unread.find(([letter]) => letter.test(text)) ?? [];
  return { words: name ? "" : text, things: name ? [{ name: t(name) }] : [], slight: true };
}

/** What a suggestion does, as its card says it: a space or a line's end that goes with words of the other side is no more than how they were written over. */
function suggested(one: Suggestion): ReactNode {
  if (one.parts[0].kind === "format") return <><b>{t("margin.format")}</b> {formatted(one) || t("margin.formatOther")}</>;
  const [put, taken] = [false, true].map((out) => sideOf(one.parts.filter(({ kind }) => (kind === "delete") === out)));
  return suggestedWords({ put: put?.slight && taken?.slight === false ? undefined : put, taken: taken?.slight && put?.slight === false ? undefined : taken });
}

/** A button of a card's head: the keys stay with the document as it is pressed. */
const Act = ({ label, onPress, children }: { label: string; onPress: (button: HTMLElement) => void; children: ReactNode }) => (
  <button type="button" className="margin-act" aria-label={label} title={label} onMouseDown={(event) => event.preventDefault()}
    onClick={(event) => (event.stopPropagation(), onPress(event.currentTarget))}>{children}</button>
);

/** A press on a card chooses it; a box of its own that has the keys keeps them, unless words were chosen to copy. */
function useCardPress(onChoose?: () => void) {
  const box = useRef<HTMLTextAreaElement | null>(null);
  return {
    onPointerDownCapture: ({ currentTarget }: PointerEvent) => {
      const { activeElement: on } = document;
      box.current = on instanceof HTMLTextAreaElement && currentTarget.contains(on) ? on : null;
    },
    onClick: () => (box.current && window.getSelection()?.isCollapsed !== false ? box.current.focus({ preventScroll: true }) : onChoose?.()),
  };
}

export const SuggestionCard = ({ one, when, chosen, onChoose, onSettle }: {
  one: Suggestion; when: string; chosen: boolean; onChoose: () => void; onSettle: (way: "accept" | "reject") => void;
}) => (
  <div className={`margin-card${chosen ? " chosen" : ""}`} data-card={one.key} role="group" aria-label={t("margin.suggestionBy", { name: one.author })} onClick={onChoose}>
    <CardHead author={one.author} when={when}>
      <span className="margin-acts">
        <Act label={t("tools.accept")} onPress={() => onSettle("accept")}><CheckIcon size={20} /></Act>
        <Act label={t("tools.reject")} onPress={() => onSettle("reject")}><CloseIcon size={20} /></Act>
      </span>
    </CardHead>
    <p className="margin-card-said suggestion" data-own-words>{suggested(one)}</p>
  </div>
);

/** A box of a card and its two buttons: what is written in it is kept by its card, sent by its button or ⌘Enter, and left by the other or Escape, for the document. */
function WordsBox({ words, label, send, focused, keeps, always, onWords, onSend, onLeave }: {
  words: string; label: string; /** What its button says. */ send: string; /** Has the keys as it comes. */ focused?: boolean; /** Its buttons are there before anything is written. */ always?: boolean;
  /** Has them back from the document, which is given them as what the comment was asked for in goes: the menus' search. */ keeps?: boolean;
  onWords: (words: string) => void; onSend: () => void; onLeave: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  // Sent by the keys a moment after they were pressed, with all that is written by then.
  const sends = useRef(onSend);
  sends.current = onSend;
  useEffect(() => {
    if (!focused || !box.current) return;
    box.current.focus({ preventScroll: true });
    box.current.setSelectionRange(box.current.value.length, box.current.value.length);
  }, [focused]);
  const back = () => {
    const on = document.activeElement;
    if (!on || on === document.body || on.matches(".office-stage > input, .office-stage canvas")) box.current?.focus({ preventScroll: true });
  };
  const leave = () => (onLeave(), keysToDocument());
  const key = (event: KeyboardEvent) => {
    if (sentByKeys(event, () => sends.current()) || !fieldEscape(event)) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };
  return (
    <div className="margin-box" onClick={(event) => event.stopPropagation()}>
      <textarea ref={box} rows={1} value={words} placeholder={label} aria-label={label} onChange={(event) => onWords(event.target.value)} onKeyDown={key}
        onBlur={() => void (keeps && window.setTimeout(back))} />
      {(always || words) && (
        <span className="margin-box-foot">
          <button type="button" className="pill text" onClick={leave}>{t("home.cancel")}</button>
          <button type="button" className="pill primary" disabled={!words.trim()} onClick={onSend}>{send}</button>
        </span>
      )}
    </div>
  );
}

/** A comment written on the words chosen, not in the document yet; seen once it is `placed`. */
export const NewCard = ({ author, placed, opening, words, onWords, onSend, onLeave }: {
  author: string; placed: boolean; opening: boolean; words: string; onWords: (words: string) => void; onSend: () => void; onLeave: () => void;
}) => (
  <div className={`margin-card chosen${placed ? "" : " unplaced"}`} data-card="new" role="group" aria-label={t("tool.addComment")} {...useCardPress()}>
    <CardHead author={author} when="" />
    <WordsBox words={words} label={t("comments.placeholder")} send={t("comments.add")} focused keeps={opening} always onWords={onWords} onSend={onSend} onLeave={onLeave} />
  </div>
);

export type Did = { resolve: () => void; answer: (words: string) => void; rewrite: (id: number, words: string) => unknown; remove: (id: number) => void };

export function ThreadCard({ thread, when, chosen, me, answer, onAnswer, onChoose, did }: {
  thread: Thread; when: (date: string, author: string) => string; chosen: boolean; me: string;
  /** What is written in its box and not sent. */ answer: string; onAnswer: (words: string) => void; onChoose: () => void; did: Did;
}) {
  const [menu, setMenu] = useState<{ id: number; under: DOMRect } | null>(null);
  const [anew, setAnew] = useState<{ id: number; words: string } | null>(null);
  const all = [thread, ...thread.replies];
  const shut = useCallback(() => setMenu(null), []);
  const press = useCardPress(onChoose);
  const rewritten = Boolean(anew && all.some(({ id, text }) => id === anew.id && text !== anew.words));
  useDraft(rewritten);
  const rewrite = () => anew?.words.trim() && (setAnew(null), did.rewrite(anew.id, anew.words.trim()));
  useGoesIn(rewritten, rewrite);
  const of = all.find(({ id }) => id === menu?.id);
  const items: MenuItem[] = of ? [
    // What was said is its writer's.
    ...(of.author === me ? [{ label: t("rules.edit"), onSelect: () => setAnew({ id: of.id, words: of.text }) }] : []),
    { label: t("comments.delete"), onSelect: () => did.remove(of.id) },
  ] : [];
  const more = (id: number) => <Act label={t("home.more")} onPress={(button) => setMenu({ id, under: button.getBoundingClientRect() })}><MoreVerticalIcon size={20} /></Act>;
  const said = ({ id, text }: { id: number; text: string }) => anew?.id === id
    ? <WordsBox words={anew.words} label={t("comments.placeholder")} send={t("rules.save")} focused always onWords={(words) => setAnew({ id, words })} onLeave={() => setAnew(null)}
        onSend={rewrite} />
    : <p className="margin-card-said" data-own-words>{text}</p>;
  return (
    <div className={`margin-card${chosen ? " chosen" : ""}`} data-card={thread.key} role="group" aria-label={t("margin.commentBy", { name: thread.author })} {...press}>
      {all.map((one, n) => (
        <div key={one.id} className={n ? "margin-answer" : undefined}>
          <CardHead author={one.author} when={when(one.date, one.author)}>
            <span className="margin-acts">
              {!n && <Act label={t("comments.resolve")} onPress={did.resolve}><CheckIcon size={20} /></Act>}
              {more(one.id)}
            </span>
          </CardHead>
          {said(one)}
        </div>
      ))}
      {(chosen || answer) && (
        <WordsBox words={answer} label={t("comments.reply")} send={t("comments.reply")} onWords={onAnswer} onLeave={() => onAnswer("")}
          onSend={() => answer.trim() && did.answer(answer.trim())} />
      )}
      {menu && createPortal(<Menu items={items} under={menu.under} onClose={shut} />, document.body)}
    </div>
  );
}
