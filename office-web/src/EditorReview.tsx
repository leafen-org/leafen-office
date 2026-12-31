// Tools › Review suggested edits of a document edited, a box: Reject all and Accept all at first, and once a suggestion is
// gone to, Reject and Accept it, each with a list beside it to reject or accept all, as many as the document has — a word
// replaced is one, as its card beside the page has it (documentMarks.ts) —, and none to press once none is left; and how the document shows them: with the suggestions
// marked, or as if all were accepted, or all rejected, the file drawn to read over the editor (changesPreview.ts) — a preview
// has the box's first Reject all and Accept all, and the toolbar its short one, which the box tells its caller of (onAsIf).
// Its look is the reading box's (reading-review.css, ReadingReview.tsx).
import { useEffect, useRef, useState } from "react";
import { CaretDownIcon, CaretUpIcon, CloseIcon } from "@leafen/shared-web/icons";
import { goToSuggestion, settleSuggestion, suggestionHere, suggestionsOf } from "./documentMarks";
import type { Control } from "./engineCalls";
import { formatNumber, type MessageKey, t } from "./i18n";
import { useChangesPreview, type AsIf } from "./changesPreview";
import "./reading-review.css";
import { noted } from "./joined";
import { ListPick } from "./ListPick";

type Shown = "shown" | AsIf;
type Run = (command: string, params?: object) => Promise<unknown>;

export function EditorReview({ control, run, seen, ran, bytes, onAsIf, onClose }: {
  control: Control; run: Run; /** Another each time the person has typed or pressed something. */ seen: unknown; /** Has the page look again where the person is. */ ran: () => void;
  bytes: () => Uint8Array | null; /** The way the document is previewed, or null as it is shown marked. */ onAsIf: (way: AsIf | null) => void; onClose: () => void;
}) {
  const [shown, setShown] = useState<Shown>("shown");
  const [list, setList] = useState<"accept" | "reject" | null>(null);
  // Gone to a suggestion: each one's Reject and Accept, once a suggestion is chosen.
  const [goneTo, setGoneTo] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let gone = false;
    void suggestionsOf(control, bytes()).then((all) => gone || setCount(all.length), () => undefined);
    return () => void (gone = true);
  }, [control, bytes, seen]);
  const counted = (label: MessageKey) => (count === null ? t(label) : noted(t(label), formatNumber(count)));
  const asIf = shown === "shown" ? null : shown;
  useChangesPreview(asIf, bytes, run);
  useEffect(() => onAsIf(asIf), [asIf, onAsIf]);
  useEffect(() => () => onAsIf(null), [onAsIf]);
  const show = (way: Shown) => setShown(way);
  // Done to the document, which the preview then shows as it is.
  const all = (command: "review.acceptAll" | "review.rejectAll") => (setList(null), show("shown"), void run(command).finally(ran));
  // One after another, however fast they are pressed.
  const turn = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = (work: () => Promise<unknown>) => void (turn.current = turn.current.then(work).catch(() => undefined).finally(ran));
  const go = (way: "next" | "before") => (setGoneTo(true), inTurn(async () => {
    const here = await suggestionHere(control, bytes());
    if (here.all.length) await goToSuggestion(control, here.all[here[way]]);
  }));
  // The one gone to, whole, and on to the next.
  const settle = (way: "accept" | "reject") => inTurn(async () => {
    const here = await suggestionHere(control, bytes());
    const one = here.all[here.at >= 0 ? here.at : here.next];
    if (!one) return;
    await settleSuggestion(control, one, way);
    const left = await suggestionHere(control, bytes());
    setCount(left.all.length);
    if (left.all.length) await goToSuggestion(control, left.all[left.at >= 0 ? left.at : left.next]);
  });
  const none = count === 0;
  const split = goneTo && shown === "shown" && !none;
  const splitOf = (which: "accept" | "reject", label: MessageKey, primary: boolean) => (
    <span className="review-split">
      <button type="button" className={`pill${primary ? " primary" : ""}`} onClick={() => settle(which)}>{t(which === "accept" ? "tools.accept" : "tools.reject")}</button>
      <button type="button" className={`pill more${primary ? " primary" : ""}`} aria-haspopup="menu" aria-expanded={list === which} aria-label={t(label)} title={t(label)}
        onClick={() => setList(list === which ? null : which)}>
        <CaretDownIcon size={18} />
      </button>
      {list === which && (
        <div className="review-list" role="menu">
          <button type="button" role="menuitem" onClick={() => all(which === "accept" ? "review.acceptAll" : "review.rejectAll")}>{counted(label)}</button>
        </div>
      )}
    </span>
  );
  return (
    <div className="reading-review editor-review" role="dialog" aria-labelledby="editor-review-title"
      onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), list ? setList(null) : onClose())}>
      <div className="reading-review-head">
        <h2 id="editor-review-title">{t("review.title")}</h2>
        <button type="button" className="round" title={t("review.previous")} aria-label={t("review.previous")} disabled={none} onClick={() => go("before")}>
          <CaretUpIcon size={20} />
        </button>
        <button type="button" className="round" title={t("review.next")} aria-label={t("review.next")} disabled={none} onClick={() => go("next")}>
          <CaretDownIcon size={20} />
        </button>
        <button type="button" className="round" title={t("comments.close")} aria-label={t("comments.close")} onClick={onClose}><CloseIcon size={20} /></button>
      </div>
      <ListPick aria-label={t("review.title")} value={shown} onChange={(event) => show(event.target.value as Shown)}>
        <option value="shown">{t("review.shown")}</option>
        <option value="accepted">{t("review.previewAccepted")}</option>
        <option value="rejected">{t("review.previewRejected")}</option>
      </ListPick>
      <div className="reading-review-foot">
        {split ? splitOf("reject", "tools.rejectAll", false) : <button type="button" className="pill quiet" disabled={none} onClick={() => all("review.rejectAll")}>{t("tools.rejectAll")}</button>}
        {split ? splitOf("accept", "tools.acceptAll", true) : <button type="button" className="pill primary" disabled={none} onClick={() => all("review.acceptAll")}>{t("tools.acceptAll")}</button>}
      </div>
    </div>
  );
}
