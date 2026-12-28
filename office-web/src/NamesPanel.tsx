// Data › Named ranges and Data › Named functions, side sheets: the workbook's names of the one kind, each with what it
// stands for — a range's pressed, the sheet goes to it —, changed and taken away; and one being given or changed. Opened
// with none, it begins with a new one, over the cells chosen. A name for a formula or a value of another program's keeps
// what it says. The engine's own windows for them speak English, and it puts a name over another called so without a word:
// here that is refused.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { EditIcon, PlusIcon, TrashIcon } from "@leafen/shared-web/icons";
import { together, type Call } from "./engineCalls";
import { t, type MessageKey } from "./i18n";
import { everywhere, goesAlong, hasCells, isFunction, isTaken, nameDraft, onSheet, refersToCells, sameName, saidOfName, shownRange, toldName, type Name, type NameDraft } from "./menus/sheetNames";
import { Cells, Choice, keysToPanel, PanelHead, Written } from "./PanelParts";
import { saidWhyNot } from "./protectedSheet";
import { useListed, type Told } from "./sheetListed";

type Engine = (command: string, params?: object) => Promise<unknown>;
/** The names a file keeps for its program's own use: its print area, its filter, the last optimization. */
const programs = /^_(xlnm|xlfn|xlpm|xleta|gc|sc)[._]|^(gridcraft_)?solver_/iu;
/** What the engine refuses in a name written, by its own words. */
const refused: [RegExp, MessageKey][] = [[/name that you entered is not valid/iu, "names.wrong"], [/circular/iu, "names.itself"]];

export function NamesPanel({ control, engine, functions, seen, begin, ran, onClose }: {
  control: Told; engine: Engine; functions: boolean; seen?: unknown;
  /** A new one begun, whatever names there are. */
  begin?: boolean; ran: () => void; onClose: () => void;
}) {
  const { listed, book, again } = useListed(control, engine, seen, async () => ((await engine("formulas.nameManager", {})) ?? []) as Name[]);
  const all = listed ?? [];
  // A table and what the program keeps for itself (its print areas) are names too: these the person didn't make.
  const names = all.filter((one) => isFunction(one) === functions && !programs.test(one.name));
  const [draft, setDraft] = useState<NameDraft | null>(null);
  const [failed, setFailed] = useState("");
  const title: MessageKey = functions ? "data.namedFunctions" : "data.names";
  const open = (made: NameDraft) => (setFailed(""), setDraft(made));
  const shut = () => (setFailed(""), setDraft(null), keysToPanel());
  /** The cells chosen, on their sheet. */
  const chosen = async () => {
    const { sheets, activeSheet, selection } = (await engine("document.inspect", {})) as { sheets: { name: string }[]; activeSheet: number; selection: string };
    return onSheet(sheets[activeSheet]?.name ?? "", selection);
  };
  const begins = async () => {
    let n = 1;
    while (all.some(({ name }) => sameName(name, t("names.first", { n })))) n += 1;
    open({ ...nameDraft(null, functions, functions ? "" : await chosen()), name: functions ? "" : t("names.first", { n }) });
  };
  // A workbook without one begins with a new one, over the cells chosen.
  const began = useRef(false);
  useEffect(() => {
    if (!listed || began.current) return;
    began.current = true;
    if (begin || !names.length) void begins();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listed]);

  const does = async (calls: Call[]) => {
    try {
      setFailed("");
      await together({ execute: engine }, calls);
      ran();
      await again();
      return true;
    } catch (error) {
      const why = refused.find(([words]) => words.test(String((error as Error | null)?.message ?? error)))?.[1];
      setFailed(why ? t(why) : saidWhyNot(error));
      return false;
    }
  };
  const done = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setFailed(t("names.lacksName"));
    if (functions ? !draft.formula.trim().replace(/^=/u, "") : !draft.range.trim().replace(/^=/u, "")) return setFailed(t(functions ? "names.lacksFormula" : "check.lacksRange"));
    if (isTaken(draft, all)) return setFailed(t("names.taken"));
    if (!functions && !refersToCells(draft, book.sheets)) return setFailed(t("names.noCells"));
    const told = toldName(draft, functions, book.sheet);
    // The engine tells such cells as they are seen from A1, and takes them as they are from the cell the person is at.
    const from = draft.from?.refersTo === told.refersTo && goesAlong(told.refersTo) ? [["selection.set", { range: "A1" }], ["selection.set", { range: book.selection }]] as Call[] : [];
    if (await does([...from.slice(0, 1), ["formulas.defineName", told], ...from.slice(1)])) shut();
  };
  const away = ({ name, scope }: Name) => does([["formulas.deleteName", { name, scope }]]);
  const change = (more: Partial<NameDraft>) => draft && setDraft({ ...draft, ...more });
  const enter = () => void done();
  const back = names.length ? shut : onClose;
  const escapes = (event: KeyboardEvent) => fieldEscape(event) && !event.defaultPrevented && (draft ? back() : onClose());
  return (
    <aside className="comments sheet-panel names-panel" aria-label={t(title)} onKeyDown={escapes}>
      <PanelHead title={t(title)} onClose={onClose} />
      {draft ? (
        <>
          <Written first label={t("ask.name")} value={draft.name} example={functions ? t("names.functionExample") : undefined} onChange={(name) => change({ name })} onEnter={enter} />
          {functions ? (
            <>
              <Written label={t("names.takes")} value={draft.takes} example={t("names.takesExample")} onChange={(takes) => change({ takes })} onEnter={enter} />
              <Written label={t("rule.formula")} value={draft.formula} example={t("names.formulaExample")} lines={3} onChange={(formula) => change({ formula })} />
            </>
          ) : <Cells label={t("names.cells")} value={draft.range} chosen={chosen} onChange={(range) => change({ range })} onEnter={enter} />}
          <Choice label={t("names.scope")} value={draft.scope} choices={[[everywhere, t("names.workbook")], "line", ...book.sheets.map((one) => [one, one] as const)]} onChoose={(scope) => change({ scope })} />
          <Written label={t("names.about")} value={draft.comment} lines={2} onChange={(comment) => change({ comment })} />
          {failed && <p className="compare-failed" role="alert">{failed}</p>}
          <div className="part-ends">
            {draft.from && <button type="button" className="pill part-away" onClick={() => void away(draft.from!).then((gone) => gone && shut())}>{t("names.removeTip")}</button>}
            <button type="button" className="pill" onClick={back}>{t("home.cancel")}</button>
            <button type="button" className="pill primary" onClick={() => void done()}>{t("rule.done")}</button>
          </div>
        </>
      ) : (
        <>
          {listed && !names.length && <p className="stats-note">{t(functions ? "names.noFunctions" : "names.noRanges")}</p>}
          {failed && <p className="compare-failed" role="alert">{failed}</p>}
          <ol className="rule-list">
            {names.map((one) => (
              <li key={`${one.scope} ${one.name}`}>
                <button type="button" className="rule-open" onClick={() => (hasCells(one) ? void does([["edit.goTo", { reference: one.refersTo.slice(1) }]]) : open(nameDraft(one, functions)))}>
                  <span className="rule-said">
                    <span dir="auto">{functions ? saidOfName(one) : one.name}</span>
                    <small dir="auto">{[functions ? one.comment : shownRange(one.refersTo), one.scope !== everywhere && t("names.only", { sheet: one.scope })].filter(Boolean).join(" · ")}</small>
                  </span>
                </button>
                <span className="rule-acts">
                  <button type="button" className="round small" aria-label={t("names.change", { name: one.name })} title={t("names.changeTip")} onClick={() => open(nameDraft(one, functions))}><EditIcon size={18} /></button>
                  <button type="button" className="round small" aria-label={t("names.remove", { name: one.name })} title={t("names.removeTip")} onClick={() => void away(one)}><TrashIcon size={18} /></button>
                </span>
              </li>
            ))}
          </ol>
          <button type="button" className="part-add part-first" onClick={() => void begins()}><PlusIcon size={18} />{t(functions ? "names.addFunction" : "names.add")}</button>
        </>
      )}
    </aside>
  );
}
