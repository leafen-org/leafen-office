// Data › Data validation, a side sheet: what the sheet's cells take, a line for each rule, changed and taken away, and one
// being written — the kind of value, what it is held to, and what is said as a cell is chosen or refused. The engine's
// own window for it speaks English and stands over the cells it is of; here they are chosen as it is written.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { PlusIcon, TrashIcon } from "@leafen/shared-web/icons";
import { together, type Call } from "./engineCalls";
import { t, type MessageKey } from "./i18n";
import { compared, compares, compareWords, checksOf, fresh, kinds, kindWords, mostTitle, mostWords, saidOfCheck, toldCheck, valuesOf,
  type Check, type Kind, type Wrong } from "./menus/sheetValidation";
import { Cells, Choice, keysToPanel, PanelHead, Ticked, Written } from "./PanelParts";
import { saidWhyNot } from "./protectedSheet";
import { meet } from "./menus/sheetCells";
import { useListed, type Told } from "./sheetListed";

type Engine = (command: string, params?: object) => Promise<unknown>;
const wrongs: [Wrong, MessageKey][] = [["stop", "check.stop"], ["warning", "check.warning"], ["information", "check.information"]];
const examples: Partial<Record<Kind, string>> = { date: "2026-01-31", time: "09:30", custom: "=A1>0" };

export function ValidationPanel({ control, engine, seen, begin, ran, onClose }: { control: Told; engine: Engine; seen?: unknown; /** Insert › Dropdown: a new list begun, whatever the cells have. */ begin?: boolean; ran: () => void; onClose: () => void }) {
  const { listed, book, again } = useListed(control, engine, seen, ({ sheet }) => checksOf(engine, sheet));
  const checks = listed?.checks ?? [];
  const from1904 = listed?.from1904 ?? false;
  /** The rule written, and the one it was. */
  const [writing, setWriting] = useState<{ made: Check; was: Check | null } | null>(null);
  const [failed, setFailed] = useState("");
  const open = (made: Check, was: Check | null) => (setFailed(""), setWriting({ made, was }), keysToPanel());
  const shut = () => (setFailed(""), setWriting(null), keysToPanel());
  // Opened over cells no rule is of, it begins with a new one.
  const began = useRef(false);
  useEffect(() => {
    if (!listed || began.current) return;
    began.current = true;
    const its = checks.find(({ range }) => meet(range, book.selection));
    if (begin) open(its?.kind === "list" ? its : fresh(book.selection), its?.kind === "list" ? its : null);
    else if (!its) open(fresh(book.selection), null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listed]);
  // Another sheet shown: what was being written was of the one before.
  const sheet = useRef("");
  useEffect(() => {
    if (sheet.current && sheet.current !== book.sheet) shut();
    sheet.current = book.sheet;
  }, [book.sheet]);

  const does = async (calls: Call[]) => {
    try {
      setFailed("");
      await together({ execute: engine }, calls);
      ran();
      await again();
      return true;
    } catch (error) {
      setFailed(saidWhyNot(error));
      return false;
    }
  };
  const clear = (range: string): Call => ["data.validation", { range, clear: true }];
  const done = async () => {
    if (!writing) return;
    const { made, was } = writing;
    const told = toldCheck(made, from1904);
    if ("lacks" in told) return setFailed(t(told.lacks));
    // Its cells of before, where they are others now, no longer have it.
    if (await does([...(was && was.range !== made.range.trim() ? [clear(was.range)] : []), ["data.validation", told.params]])) shut();
  };
  const chosen = async () => ((await engine("document.inspect", {})) as { selection: string }).selection;
  const change = (more: Partial<Check>) => writing && setWriting({ ...writing, made: { ...writing.made, ...more } });
  const escapes = (event: KeyboardEvent) => fieldEscape(event) && !event.defaultPrevented && onClose();
  return (
    <aside className="comments sheet-panel checks-panel" aria-label={t("data.validation")} onKeyDown={escapes}>
      <PanelHead title={t("data.validation")} onClose={onClose} />
      {writing ? <Writing made={writing.made} chosen={chosen} change={change} onEnter={() => void done()} /> : (
        <>
          {listed && !checks.length && <p className="stats-note">{t("check.none")}</p>}
          <ol className="rule-list">
            {checks.map((check, at) => {
              const said = saidOfCheck(check);
              return (
                <li key={at}>
                  <button type="button" className="rule-open" aria-label={t("rule.change", { rule: said })} onClick={() => open(check, check)}>
                    <span className="rule-said"><span>{said}</span><small dir="ltr">{check.range}</small></span>
                  </button>
                  <span className="rule-acts">
                    <button type="button" className="round small" aria-label={t("rule.remove", { rule: said })} title={t("rule.removeTip")} onClick={() => void does([clear(check.range)])}><TrashIcon size={18} /></button>
                  </span>
                </li>
              );
            })}
          </ol>
          <button type="button" className="part-add part-first" onClick={() => void chosen().then((range) => open(fresh(range), null))}><PlusIcon size={18} />{t("check.add")}</button>
          {checks.length > 1 && <button type="button" className="part-add quiet" onClick={() => void does(checks.map(({ range }) => clear(range)))}>{t("check.clearAll")}</button>}
        </>
      )}
      {failed && <p className="compare-failed" role="alert">{failed}</p>}
      {writing && (
        <div className="part-ends">
          {writing.was && <button type="button" className="pill part-away" onClick={() => void does([clear(writing.was!.range)]).then((gone) => gone && shut())}>{t("rule.removeTip")}</button>}
          <button type="button" className="pill" onClick={shut}>{t("home.cancel")}</button>
          <button type="button" className="pill primary" onClick={() => void done()}>{t("rule.done")}</button>
        </div>
      )}
    </aside>
  );
}

/** The boxes of a rule being written. */
function Writing({ made, chosen, change, onEnter }: { made: Check; chosen: () => Promise<string>; change: (more: Partial<Check>) => void; onEnter: () => void }) {
  const { kind, compare, values } = made;
  const asked = valuesOf(made);
  const value = (at: 0 | 1) => (said: string) => change({ values: at ? [values[0], said] : [said, values[1]] });
  const asCells = async () => `=${(await chosen()).split(",")[0].replace(/([A-Z]+)(\d+)/gu, "$$$1$$$2")}`;
  return (
    <>
      <Cells label={t("alternate.range")} value={made.range} chosen={chosen} onChange={(range) => change({ range })} onEnter={onEnter} />
      <Choice label={t("check.kind")} value={kind} choices={kinds.map((one) => [one, t(kindWords[one])] as const)} onChoose={(next) => change({ kind: next, values: ["", ""] })} />
      {compared(kind) && <Choice label={t("check.compare")} value={compare} choices={compares.map((one) => [one, t(compareWords[one])] as const)} onChoose={(next) => change({ compare: next })} />}
      {kind === "list" && (
        <>
          {/* What it is chosen from: the words themselves, a comma or a line between them, or cells that have them. */}
          {values[0].startsWith("=") ? <Cells label={t("check.listCells")} value={values[0]} chosen={asCells} onChange={value(0)} onEnter={onEnter} />
            : <Written label={t("check.listWords")} value={values[0]} lines={4} onChange={value(0)} />}
          <button type="button" className="part-add quiet" onClick={() => (values[0].startsWith("=") ? value(0)("") : void asCells().then(value(0), () => undefined))}>
            {t(values[0].startsWith("=") ? "check.asWords" : "check.asCells")}
          </button>
          <Ticked label={t("check.arrow")} on={made.arrow} onChange={(arrow) => change({ arrow })} />
        </>
      )}
      {kind !== "list" && asked > 0 && (
        <div className="part-values">
          {([0, 1] as const).slice(0, asked).map((at) => (
            <Written key={at} label={t(asked > 1 ? (at ? "rule.valueTo" : "rule.valueFrom") : kind === "custom" ? "rule.formula" : "ask.value")} value={values[at]} example={examples[kind] ?? t("rule.valueHere")}
              onChange={value(at)} onEnter={onEnter} />
          ))}
        </div>
      )}
      {kind !== "any" && <Ticked label={t("check.blank")} on={made.blank} onChange={(blank) => change({ blank })} />}
      {kind !== "any" && (
        <Choice label={t("check.wrong")} value={made.wrong} choices={wrongs.map(([one, said]) => [one, t(said)] as const)} onChoose={(wrong) => change({ wrong })} />
      )}
      <details className="part-more" open={Boolean(made.hint || made.hintTitle || made.wrongSays || made.wrongTitle) || undefined}>
        <summary>{t("check.words")}</summary>
        <Written label={t("check.hintTitle")} value={made.hintTitle} most={mostTitle} onChange={(hintTitle) => change({ hintTitle })} onEnter={onEnter} />
        <Written label={t("check.hint")} value={made.hint} lines={2} most={mostWords} onChange={(hint) => change({ hint })} />
        {kind !== "any" && (
          <>
            <Written label={t("check.wrongTitle")} value={made.wrongTitle} most={mostTitle} onChange={(wrongTitle) => change({ wrongTitle })} onEnter={onEnter} />
            <Written label={t("check.wrongSays")} value={made.wrongSays} lines={2} most={mostWords} onChange={(wrongSays) => change({ wrongSays })} />
          </>
        )}
      </details>
    </>
  );
}
