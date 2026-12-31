// The window of a presentation's Insert › Slide numbers: whether the slides show theirs, title slides among them or not, on
// all of them or on those chosen in the list alone (slideNumbers.ts). It opens as the deck has them, to be put on where it
// has none.
import { useEffect, useState, type FormEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { t, type MessageKey } from "../i18n";
import { numbersNow, numberSlides } from "./slideNumbers";
import "./deck-windows.css";

type Engine = (command: string, params?: object) => Promise<unknown>;

export function SlideNumbersWindow({ engine, one, ran, onRefused, tell, onClose }: {
  engine: Engine;
  /** The engine for what is set, undone at once (oneUndo.ts). */
  one: () => Engine;
  ran: () => void;
  onRefused: (error: unknown) => void;
  /** Says a line at the foot of the page. */
  tell: (words: string) => void;
  onClose: () => void;
}) {
  const [on, setOn] = useState<{ show: boolean; notOnTitle: boolean; only: boolean } | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  useEffect(() => {
    void numbersNow(engine).then((now) => {
      const without = now.slides.filter(({ has }) => !has);
      setChosen(now.chosen.length ? now.chosen : [now.at]);
      // Numbered but for the slides of the first one's layout: that is the title's.
      setOn({ show: true, only: false, notOnTitle: without.length > 0 && without.length < now.slides.length && without.every(({ layout }) => layout === now.slides[0].layout) && !now.slides[0].has });
    }).catch((error: unknown) => (onClose(), onRefused(error)));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!on) return null;
  const apply = (event: FormEvent) => {
    event.preventDefault();
    onClose();
    void numberSlides(engine, one(), { show: on.show, notOnTitle: on.notOnTitle, only: on.only ? chosen : null }).then((nowhere) => {
      ran();
      if (nowhere) tell(t("slides.noNumberPlace"));
    }).catch(onRefused);
  };
  const box = (name: keyof typeof on, label: MessageKey, off = false) => (
    <label className="field check-line">
      <input type="checkbox" autoFocus={name === "show"} checked={on[name] && !off} disabled={off} onChange={(event) => setOn({ ...on, [name]: event.target.checked })} />
      <span>{t(label)}</span>
    </label>
  );
  return (
    <div className="scrim">
      <form className="dialog ask deck-footer" role="dialog" aria-modal="true" aria-labelledby="slide-numbers-title" onSubmit={apply}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="slide-numbers-title">{t("insert.slideNumber")}</h2>
        {box("show", "slides.showNumbers")}
        {box("notOnTitle", "foot.notOnTitle", !on.show)}
        {box("only", "slides.onlyChosen")}
        <div className="dialog-buttons">
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="submit" className="pill primary">{t("ask.apply")}</button>
        </div>
      </form>
    </div>
  );
}
