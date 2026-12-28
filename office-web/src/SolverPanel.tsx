// Data › Optimization, a side sheet: the cell to be made the most, the least or a value, the cells changed for it, what
// they are held to and the way it is sought; then how it ended, the cells as they came to be, kept or put back, and
// reports of it. The engine solves; its own windows for it speak English and stand over the cells they are of.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { PlusIcon, TrashIcon } from "@leafen/shared-web/icons";
import { joinSentences } from "@leafen/shared-web/sentenceGap";
import { drawn } from "./engineCalls";
import { t, type MessageKey } from "./i18n";
import { asks, endedAs, fresh, hasValues, modelOf, sheetOf, optionsOf, optionWords, refusedAs, relations, toldModel, type Constraint, type Goal, type Method, type Model, type Solved } from "./menus/sheetSolver";
import { rewordReports } from "./menus/solverReports";
import { Cells, Choice, keysToPanel, PanelHead, Ticked, Written } from "./PanelParts";
import { saidWhyNot } from "./protectedSheet";

type Engine = (command: string, params?: object) => Promise<unknown>;
const goals: [Goal, MessageKey][] = [["max", "solver.max"], ["min", "solver.min"], ["value", "solver.value"]];
const methods: [Method, MessageKey, MessageKey][] = [["grg", "solver.grg", "solver.grgAbout"], ["simplex", "solver.simplex", "solver.simplexAbout"], ["evolutionary", "solver.evolutionary", "solver.evolutionaryAbout"]];
const reports = [["answer", "solver.answerReport"], ["sensitivity", "solver.sensitivityReport"], ["limits", "solver.limitsReport"]] as const;
const shown = (value: number | null | undefined) => (typeof value === "number" ? value.toLocaleString(document.documentElement.lang || "en", { maximumFractionDigits: 10 }) : "");

type Reported = { sheets?: string[]; skippedReports?: { report: string }[] };

export function SolverPanel({ engine, one, ran, onClose }: { engine: Engine; one: () => Engine; ran: () => void; onClose: () => void }) {
  const [model, setModel] = useState<Model | null>(null);
  const [solved, setSolved] = useState<Solved | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [told, setTold] = useState("");
  const [place, setPlace] = useState("");
  const [wanted, setWanted] = useState<string[]>(["answer"]);
  /** The undo list as the solution was put in: what puts the cells back takes that step back, where nothing was done after it. */
  const after = useRef("");
  const chosen = useCallback(async () => ((await engine("document.inspect", {})) as { selection: string }).selection, [engine]);
  const history = async () => JSON.stringify(await engine("history.list", {}).catch(() => null));

  // The model the sheet has from before; else the cell chosen is what is sought.
  useEffect(() => {
    void (async () => {
      const kept = modelOf(((await engine("data.solver", {}).catch(() => null)) as { model?: unknown } | null)?.model);
      setModel(kept ?? fresh((await chosen()).split(/[:,]/u)[0]));
    })();
  }, [engine, chosen]);

  const change = (more: Partial<Model>) => model && (setTold(""), setModel({ ...model, ...more }));
  const constrain = (at: number, more: Partial<Constraint>) => model && change({ constraints: model.constraints.map((one, n) => (n === at ? { ...one, ...more } : one)) });
  const does = async <Answer,>(work: () => Promise<Answer>): Promise<Answer | null> => {
    setFailed("");
    setTold("");
    setBusy(true);
    try {
      // Drawn as at work first: the engine answers nothing, and the page stands still, till it is done.
      await drawn();
      return await work();
    } catch (error) {
      const why = refusedAs(error);
      setFailed(why ? t(why) : saidWhyNot(error));
      return null;
    } finally {
      setBusy(false);
      ran();
    }
  };
  const solve = async () => {
    if (!model || busy) return;
    const asked = toldModel(model);
    if ("lacks" in asked) return setFailed(t(asked.lacks));
    const answer = (await does(() => engine("data.solver", { ...asked.params, keep: true }))) as Solved | null;
    if (!answer) return;
    after.current = await history();
    setSolved(answer);
    keysToPanel();
  };
  const back = () => (setFailed(""), setTold(""), setSolved(null), keysToPanel());
  const restore = async () => {
    if (!solved) return;
    const put = await does(async () => {
      if (after.current === (await history())) return (await engine("edit.undo", {}), true);
      const sheet = sheetOf(solved);
      return (await engine("range.setValues", { ...(sheet ? { sheet } : {}), areas: Object.entries(solved.original).map(([range, value]) => ({ range, values: [[value]] })) }), true);
    });
    if (put) back();
  };
  const report = async () => {
    if (!solved) return;
    // One step of the undo list: the engine's reports, and their words.
    const run = one();
    const made = await does(async () => {
      const { values, original, message, model: of } = solved;
      const { sheets = [], skippedReports = [] } = (await run("data.solverReport", { reports: wanted, values, original, message, model: of, skipNotOptimal: true })) as Reported;
      return { sheets: await rewordReports(run, sheets, solved), skippedReports };
    });
    if (!made) return;
    const without = made.skippedReports.map(({ report: one }) => reports.find(([name]) => name === one)).flatMap((one) => (one ? [t(one[1])] : []));
    setTold(joinSentences([
      made.sheets.length ? t("solver.reported", { sheets: made.sheets.join(", ") }) : "", without.length ? t("solver.notReported", { reports: without.join(", ") }) : ""]));
  };
  const keepModel = async () => {
    const saved = (await does(() => engine("data.solverSaveModel", { to: place.trim() }))) as { range?: string } | null;
    if (saved) setTold(t("solver.savedAt", { range: saved.range ?? place }));
  };
  const loadModel = async () => {
    const read = modelOf(((await does(() => engine("data.solverLoadModel", { from: place.trim().split(":")[0] }))) as { model?: unknown } | null)?.model);
    if (read) (setModel(read), setTold(t("solver.loaded")));
  };
  const reset = async () => {
    await does(() => engine("data.solverReset", {}));
    setModel(fresh((await chosen()).split(/[:,]/u)[0]));
  };

  const escapes = (event: KeyboardEvent) => fieldEscape(event) && !event.defaultPrevented && onClose();
  const said = (
    <>
      {busy && <p className="stats-note" role="status">{t("solver.working")}</p>}
      {told && <p className="stats-note" role="status">{told}</p>}
      {failed && <p className="compare-failed" role="alert">{failed}</p>}
    </>
  );
  return (
    <aside className="comments sheet-panel solver-panel" aria-label={t("data.optimize")} aria-busy={busy} onKeyDown={escapes}>
      <PanelHead title={t("data.optimize")} onClose={onClose} />
      {model && !solved && (
        <>
          <Cells label={t("solver.objective")} value={model.objective} chosen={chosen} onChange={(objective) => change({ objective })} onEnter={() => void solve()} />
          <Choice label={t("solver.goal")} value={model.goal} choices={goals.map(([one, name]) => [one, t(name)] as const)} onChoose={(goal) => change({ goal })} />
          {model.goal === "value" && <Written label={t("ask.value")} number value={model.value} onChange={(value) => change({ value })} onEnter={() => void solve()} />}
          <Cells label={t("solver.variables")} value={model.variables} chosen={chosen} example="B2:B5" onChange={(variables) => change({ variables })} onEnter={() => void solve()} />
          <div className="part-field" role="group" aria-label={t("solver.constraints")}>
            <span>{t("solver.constraints")}</span>
            {model.constraints.map((one, at) => (
              <Held key={at} n={at + 1} one={one} chosen={chosen} change={(more) => constrain(at, more)} onEnter={() => void solve()}
                onRemove={() => change({ constraints: model.constraints.filter((_, n) => n !== at) })} />
            ))}
            <button type="button" className="part-add" onClick={() => void chosen().then((lhs) => change({ constraints: [...model.constraints, { lhs, op: "<=", rhs: "" }] }))}><PlusIcon size={18} />{t("solver.addConstraint")}</button>
          </div>
          <Ticked label={t("solver.nonNegative")} on={model.nonNegative} onChange={(nonNegative) => change({ nonNegative })} />
          <Choice label={t("solver.method")} value={model.method} choices={methods.map(([one, name]) => [one, t(name)] as const)} onChoose={(method) => change({ method })} />
          <p className="stats-note">{t(methods.find(([one]) => one === model.method)![2])}</p>
          <details className="part-more">
            <summary>{t("solver.options")}</summary>
            {optionsOf[model.method].map((name) => <Written key={name} number label={t(optionWords[name])} value={model[name]} onChange={(value) => change({ [name]: value })} onEnter={() => void solve()} />)}
            {model.method === "evolutionary" && <Ticked label={t("solver.requireBounds")} on={model.requireBounds} onChange={(requireBounds) => change({ requireBounds })} />}
          </details>
          <details className="part-more">
            <summary>{t("solver.keepModel")}</summary>
            <p className="stats-note">{t("solver.keepAbout")}</p>
            <Cells label={t("solver.place")} value={place} chosen={chosen} example="H1" onChange={setPlace} />
            <div className="part-ends plain">
              <button type="button" className="pill" disabled={busy || !place.trim()} onClick={() => void loadModel()}>{t("solver.load")}</button>
              <button type="button" className="pill" disabled={busy || !place.trim()} onClick={() => void keepModel()}>{t("solver.save")}</button>
            </div>
          </details>
          {said}
          <div className="part-ends">
            <button type="button" className="pill part-away" disabled={busy} onClick={() => void reset()}>{t("solver.reset")}</button>
            <button type="button" className="pill primary" disabled={busy} onClick={() => void solve()}>{t("solver.solve")}</button>
          </div>
        </>
      )}
      {solved && (
        <>
          <p className="solver-ended" role="status">{t(endedAs(solved))}</p>
          {hasValues(solved) && (
            <div className="solver-values">
              <span>{t("solver.cell")}</span><span>{t("solver.before")}</span><span>{t("solver.now")}</span>
              {typeof solved.objective === "number" && <><b dir="ltr">{model?.objective}</b><span /><b dir="ltr">{shown(solved.objective)}</b></>}
              {Object.entries(solved.values).slice(0, 200).map(([cell, value]) => <Changed key={cell} cell={cell} was={solved.original[cell]} now={value} />)}
            </div>
          )}
          {hasValues(solved) && (
            <details className="part-more">
              <summary>{t("solver.reports")}</summary>
              {reports.map(([name, label]) => <Ticked key={name} label={t(label)} on={wanted.includes(name)} onChange={(on) => setWanted(on ? [...wanted, name] : wanted.filter((one) => one !== name))} />)}
              <div className="part-ends plain"><button type="button" className="pill" disabled={busy || !wanted.length} onClick={() => void report()}>{t("solver.report")}</button></div>
            </details>
          )}
          {said}
          <button type="button" className="part-add quiet" disabled={busy} onClick={back}>{t("solver.back")}</button>
          <div className="part-ends">
            {solved.changed && <button type="button" className="pill" disabled={busy} onClick={() => void restore()}>{t("solver.restore")}</button>}
            <button type="button" className="pill primary part-first" disabled={busy} onClick={onClose}>{t(solved.changed ? "solver.keep" : "ask.ok")}</button>
          </div>
        </>
      )}
    </aside>
  );
}

function Changed({ cell, was, now }: { cell: string; was?: number; now: number }) {
  return <><span dir="ltr">{cell}</span><span dir="ltr">{shown(was)}</span><span dir="ltr">{shown(now)}</span></>;
}

/** One thing the cells are held to: what cells, how, and to what. */
function Held({ n, one, chosen, change, onEnter, onRemove }: {
  n: number; one: Constraint; chosen: () => Promise<string>; change: (more: Partial<Constraint>) => void; onEnter: () => void; onRemove: () => void;
}) {
  return (
    <fieldset className="solver-held">
      <legend>{t("solver.constraint", { n })}</legend>
      <Cells label={t("solver.held")} value={one.lhs} chosen={chosen} onChange={(lhs) => change({ lhs })} onEnter={onEnter} />
      <button type="button" className="round small" aria-label={t("solver.removeConstraint", { n })} title={t("rule.removeTip")} onClick={onRemove}><TrashIcon size={18} /></button>
      <Choice label={t("solver.relation")} value={one.op} choices={relations.map((op) => [op, op === "int" ? t("solver.int") : op === "bin" ? t("solver.bin") : op] as const)} onChoose={(op) => change({ op })} />
      {asks(one.op) && <Cells label={t("solver.limit")} value={one.rhs} chosen={chosen} onChange={(rhs) => change({ rhs })} onEnter={onEnter} />}
    </fieldset>
  );
}
