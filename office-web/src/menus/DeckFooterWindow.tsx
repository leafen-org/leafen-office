// The window of a presentation's Insert › Header and footer: the date, the slide's number and a line of words at the
// foot of the slide shown or of them all. The date is written as today is in the way chosen (dayForms.ts), or as the
// person words it: the engine puts in none that goes on by itself. One that does, put in elsewhere, is left as it is
// while no other is chosen. They stand where the slide's layout has a place for them, and nowhere on one with none, which is said.
import { useEffect, useState, type FormEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { datesGoOn } from "../deckSlides";
import { t, type MessageKey } from "../i18n";
import { ListPick } from "../ListPick";
import { dayForms } from "./dayForms";
import "./deck-windows.css";

type Engine = (command: string, params?: object) => Promise<unknown>;
type Shape = { placeholder?: string; text?: string | null };
/** What stands at the foot of the slide shown, by its kind: "dt" the date, "sldNum" the number, "ftr" the words. */
async function footOf(engine: Engine): Promise<(kind: string) => Shape | undefined> {
  const { shapes } = (await engine("slide.inspect")) as { shapes: Shape[] };
  return (kind) => shapes.find(({ placeholder }) => placeholder === kind);
}

export function DeckFooterWindow({ engine, bytes, ran, onRefused, tell, onClose }: {
  engine: Engine;
  /** The file as last saved. */
  bytes: () => Uint8Array | null;
  ran: () => void;
  onRefused: (error: unknown) => void;
  /** Says a line at the foot of the page. */
  tell: (words: string) => void;
  onClose: () => void;
}) {
  const [forms] = useState(() => dayForms());
  /** The date the slide has, and whether it is one that goes on by itself. */
  const [had, setHad] = useState<{ words: string; goesOn: boolean } | null>(null);
  const [on, setOn] = useState<{ date: boolean; number: boolean; footer: boolean; notOnTitle: boolean } | null>(null);
  const [form, setForm] = useState("0");
  const [words, setWords] = useState({ date: "", footer: "" });
  useEffect(() => {
    void (async () => {
      const file = bytes();
      const [foot, goesOn] = await Promise.all([footOf(engine), file ? datesGoOn(file).catch(() => false) : false]);
      const date = foot("dt")?.text ?? "";
      if (date) setHad({ words: date, goesOn }), setForm("had");
      setWords({ date: "", footer: foot("ftr")?.text ?? "" });
      setOn({ date: Boolean(foot("dt")), number: Boolean(foot("sldNum")), footer: Boolean(foot("ftr")), notOnTitle: false });
    })().catch((error: unknown) => (onClose(), onRefused(error)));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!on) return null;
  const dateNow = form === "had" ? had!.words : form === "own" ? words.date.trim() : forms[Number(form)];
  const missing = on.date && !dateNow;
  const apply = (all: boolean) => {
    if (missing) return;
    onClose();
    const kept = on.date && form === "had" && (had!.goesOn || !all);
    void engine("design.headerFooter", {
      ...(kept ? {} : on.date ? { date: true, dateText: dateNow } : { date: false }),
      slideNumber: on.number, footer: on.footer, ...(on.footer ? { footerText: words.footer.trim() } : {}), hideOnTitle: on.notOnTitle, all,
    }).then(async () => {
      ran();
      const wanted = ([["dt", on.date, "foot.date"], ["sldNum", on.number, "insert.slideNumber"], ["ftr", on.footer, "foot.footer"]] as const).filter(([, asked]) => asked);
      if (!wanted.length || on.notOnTitle) return;
      const foot = await footOf(engine);
      const nowhere = wanted.filter(([kind]) => !foot(kind));
      if (nowhere.length) tell(nowhere.length === wanted.length ? t("foot.noPlace") : t("foot.noPlaceFor", { names: nowhere.map(([, , name]) => t(name)).join(", ") }));
    }).catch(onRefused);
  };
  const box = (name: keyof typeof on, label: MessageKey, first = false) => (
    <label className="field check-line">
      <input type="checkbox" autoFocus={first} checked={on[name]} onChange={(event) => setOn({ ...on, [name]: event.target.checked })} />
      <span>{t(label)}</span>
    </label>
  );
  const line = (name: keyof typeof words, label: MessageKey) => (
    <input type="text" className="foot-words" aria-label={t(label)} value={words[name]} disabled={!on[name]} onChange={(event) => setWords({ ...words, [name]: event.target.value })} />
  );
  return (
    <div className="scrim">
      <form className="dialog ask deck-footer" role="dialog" aria-modal="true" aria-labelledby="deck-footer-title" onSubmit={(event: FormEvent) => (event.preventDefault(), apply(true))}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="deck-footer-title">{t("insert.headerFooter")}</h2>
        {box("date", "foot.date", true)}
        <ListPick className="select foot-words" aria-label={t("foot.form")} value={form} disabled={!on.date}
          onChange={(event) => (setForm(event.target.value), event.target.value === "own" && setWords({ ...words, date: words.date || dateNow }))}>
          {had && <option value="had">{had.goesOn ? t("foot.goesOn", { date: had.words }) : had.words}</option>}
          {forms.map((one, n) => (had && !had.goesOn && had.words === one ? null : <option key={one} value={n}>{one}</option>))}
          <option value="own">{t("foot.own")}</option>
        </ListPick>
        {form === "own" && line("date", "foot.ownDate")}
        {box("number", "insert.slideNumber")}
        {box("footer", "foot.footer")}
        {line("footer", "foot.words")}
        {box("notOnTitle", "foot.notOnTitle")}
        <div className="dialog-buttons">
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="button" className="pill" disabled={missing} onClick={() => apply(false)}>{t("ask.apply")}</button>
          <button type="submit" className="pill primary" disabled={missing}>{t("foot.all")}</button>
        </div>
      </form>
    </div>
  );
}
