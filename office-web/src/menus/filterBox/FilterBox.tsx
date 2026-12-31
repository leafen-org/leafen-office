// The box under the arrow of a sheet's filter heading, in place of the engine's own, which sorts the cells chosen rather
// than the filter's and offers values alone: sort by the column, or by a colour some of its cells have; let through what
// a condition asks, or the values ticked, sought among by their words. The file keeps one of the two to a column, so the
// one changed last is the one that holds. Nothing changes till OK, and then only what was changed here.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { fieldEnter, fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { CaretDownIcon, CaretRightIcon, SearchIcon } from "@leafen/shared-web/icons";
import { aheadKey, sidesOf } from "@leafen/shared-web/readingSides";
import { typingHeld } from "@leafen/shared-web/typedOnTheWay";
import type { Control } from "../../engineCalls";
import { formatNumber, t, type MessageKey } from "../../i18n";
import { ListPick } from "../../ListPick";
import { useTypedTo } from "../../typedToBox";
import { colourCalled } from "../Colours";
import { nowhere } from "../here";
import { Lines } from "../Lines";
import { numberMarks } from "../localesUnheld";
import { useSeen } from "../seen";
import { letters } from "../sheetPlaces";
import { conditionWords, valuesOf, type Condition } from "../sheetRules";
import type { Doing, Line, Page } from "../types";
import { wordsRead } from "../wordsRead";
import type { Arrow } from "./arrows";
import { asksDay, asksFor, askings, type Asking } from "./asked";
import { columnOf, folded, NoArrow, sorting, type Column, type Coloured } from "./column";
import { Values } from "./Values";
import "./filter-box.css";

/** A condition's name: a rule's, but for none and one of another program's. */
const called = (asking: Asking): string => t(asking === "none" ? "filterBox.any" : asking === "kept" ? "filterBox.kept" : conditionWords[asking]);
const valued = (asking: Asking) => (asking === "none" ? 0 : valuesOf(asking as Condition));
const alike = (one: Set<string>, other: Set<string>) => one.size === other.size && [...one].every((each) => other.has(each));

export function FilterBox({ engine, arrow, page, onSort, onFilter, onClose, onNoArrow, onFailed }: {
  engine: Control["execute"]; arrow: Arrow; page: Page;
  onSort: (command: [string, object]) => void;
  /** What the column is to be asked, as the engine takes it (asked.ts). */
  onFilter: (asks: object) => void;
  onClose: () => void;
  /** The heading has no arrow by the file: the press was the engine's. */
  onNoArrow: () => void;
  onFailed: (error: unknown) => void;
}) {
  const [column, setColumn] = useState<Column | null>(null);
  const [sought, setSought] = useState("");
  const [ticks, setTicks] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<Asking>("none");
  const [written, setWritten] = useState<[string, string]>(["", ""]);
  const [changed, setChanged] = useState<"values" | "condition" | null>(null);
  const [folds, setFolds] = useState({ condition: false, values: true });
  const [colours, setColours] = useState<{ at: { start: number; top: number; beside: number }; keys: boolean } | null>(null);
  const [point, setPoint] = useState(".");
  const [place, setPlace] = useState(() => ({ insetInlineStart: sidesOf(arrow.square).start, top: arrow.square.bottom + 2 }));
  const whole = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), byColour = useRef<HTMLButtonElement>(null);
  const atOnce = useTypedTo(() => field.current?.focus({ preventScroll: true }));
  /** Enter was pressed before the column was read. */
  const entersFirst = useRef(false);
  const tells = useRef({ onClose, onNoArrow, onFailed });
  tells.current = { onClose, onNoArrow, onFailed };

  useEffect(() => {
    let gone = false;
    void Promise.all([columnOf(engine, arrow), wordsRead({ execute: engine })]).then(([read, { region }]) => {
      if (gone) return;
      const { condition, values } = read.asked;
      const mark = region ? numberMarks(region).decimal : ".";
      setPoint(mark);
      setColumn(read);
      setTicks(read.ticked ?? new Set(read.values.map((value) => value.folded)));
      setAsking(condition);
      setWritten(values.map((value) => (/^-?\d+\.\d+$/u.test(value) && condition !== "textIs" ? value.replace(".", mark) : value)) as [string, string]);
      if (condition !== "none") setFolds({ condition: true, values: false });
    }).catch((error: unknown) => !gone && (error instanceof NoArrow ? tells.current.onNoArrow() : (tells.current.onClose(), tells.current.onFailed(error))));
    return () => void (gone = true);
  }, [engine, arrow]);

  // Under the arrow, and in the window: its lines come once the column is read, and as its parts are unfolded.
  const put = useCallback(() => {
    const { offsetWidth = 0, offsetHeight = 0 } = whole.current ?? {};
    const within = (at: number, room: number) => Math.max(8, Math.min(at, room - 8));
    setPlace({ insetInlineStart: within(sidesOf(arrow.square).start, window.innerWidth - offsetWidth), top: within(arrow.square.bottom + 2, window.innerHeight - offsetHeight) });
  }, [arrow]);
  useLayoutEffect(() => {
    put();
    // The part that had the keys folded away, they are the box's still.
    if (whole.current && !typingHeld() && !whole.current.contains(document.activeElement)) whole.current.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
  }, [put, column, folds, asking]);

  // What is pressed elsewhere, or the sheet turned under it, closes it; and a window made wider or narrower, in which its
  // arrow is elsewhere. One made lower, as by a keyboard that comes up for the box itself, has it whole still.
  useEffect(() => {
    const wide = window.innerWidth;
    const outside = (event: Event) => event.target instanceof Element && !event.target.closest(".filter-box, .filter-box ~ .menu-lines") && tells.current.onClose();
    const sized = () => (window.innerWidth === wide ? put() : tells.current.onClose());
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("wheel", outside, { capture: true, passive: true });
    window.addEventListener("resize", sized);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("wheel", outside, { capture: true });
      window.removeEventListener("resize", sized);
    };
  }, [put]);

  // A table may have no arrow there: it is seen once that is known.
  const seen = useSeen(column !== null || arrow.of.table === null);
  const words = folded(sought);
  const shown = useMemo(() => (column?.values ?? []).filter((value) => !words || (value.folded || folded(t("filterBox.blanks"))).includes(words)), [column, words]);
  const tick = (next: Set<string>) => (setTicks(next), setAsking("none"), setChanged("values"));
  const all = (on: boolean) => {
    const next = new Set(ticks);
    for (const { folded: one } of shown) on ? next.add(one) : next.delete(one);
    tick(next);
  };
  const ask = (next: Asking) => {
    setAsking(next);
    setWritten(["", ""]);
    setChanged("condition");
    if (column) setTicks(new Set(column.values.map((value) => value.folded)));
  };

  // Sought and nothing ticked anew, what was found is what is let through.
  const found = changed === null && words && asking === "none" ? new Set(shown.map((value) => value.folded).filter((one) => ticks.has(one))) : null;
  const passes = found ?? ticks;
  const lacking = !column || (asking === "none" ? passes.size === 0 : written.slice(0, valued(asking)).some((value) => !value.trim()));
  const apply = async () => {
    if (!column) return void (entersFirst.current = true);
    if (lacking) return;
    const every = passes.size === column.values.length, was = column.ticked ?? new Set(column.values.map((value) => value.folded));
    onClose();
    if (asking === "none") {
      if (column.asked.condition === "none" ? alike(passes, was) : changed === null) return;
      return onFilter(every ? { clear: true } : { values: column.values.filter((value) => value.folded && passes.has(value.folded)).map((value) => value.words), blanks: passes.has("") });
    }
    if (changed === "condition" && asking !== "kept") await asksFor(engine, asking, written, point, column.from1904).then(onFilter).catch(onFailed);
  };

  useEffect(() => {
    if (column && entersFirst.current) void apply();
    // Once, as it is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [column]);

  const sort = (by: "asc" | "desc" | Coloured) => column && (onClose(), onSort(sorting(arrow.of, column, by)));
  const colourLines = (found: Coloured[]): Line[] => found.map((one) => ({ label: "tool.fill", text: colourCalled(one.colour), dot: one.colour, do: () => sort(one) }));
  const underColours: Line[] = [
    { label: "tool.fill", off: () => !column?.fills.length, sub: colourLines(column?.fills ?? []) },
    { label: "tool.textColour", off: () => !column?.inks.length, sub: colourLines(column?.inks ?? []) },
  ];
  const openColours = (keys = false) => {
    const { start, end } = sidesOf(byColour.current!.getBoundingClientRect());
    setColours({ at: { start: end, top: byColour.current!.getBoundingClientRect().top - 8, beside: start }, keys });
  };
  const key = (event: KeyboardEvent) => {
    // ⌥↑ shuts what ⌥↓ opened.
    if (fieldEscape(event) || (event.altKey && event.key === "ArrowUp")) return event.stopPropagation(), event.preventDefault(), onClose();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    // From a line, or what is written in, to the next.
    const stops = [...(whole.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, [role=listbox]") ?? [])], on = stops.indexOf(document.activeElement as HTMLElement);
    if (on < 0 || (document.activeElement as HTMLInputElement).type === "date") return;
    event.preventDefault();
    stops[(on + (event.key === "ArrowDown" ? 1 : stops.length - 1)) % stops.length]?.focus();
  };
  const entered = (event: KeyboardEvent) => fieldEnter(event) && (event.preventDefault(), event.stopPropagation(), void apply());

  const line = (label: MessageKey, press: () => void) => (
    <button type="button" role="menuitem" disabled={!column} onClick={press} onPointerMove={() => colours && setColours(null)}><span className="menu-check" /><span className="menu-label">{t(label)}</span></button>
  );
  const part = (which: keyof typeof folds, label: MessageKey, inside: ReactNode) => (
    <>
      <button type="button" className="filter-fold" aria-expanded={folds[which]} onClick={() => setFolds({ ...folds, [which]: !folds[which] })} onPointerMove={() => colours && setColours(null)}>
        <span className="menu-check">{folds[which] ? <CaretDownIcon size={14} /> : <CaretRightIcon size={14} />}</span><span className="menu-label">{t(label)}</span>
      </button>
      {folds[which] && <div className="filter-part">{inside}</div>}
    </>
  );
  const answer = (n: 0 | 1) => (
    <input key={`${asking}${n}`} type={asksDay(asking) ? "date" : "text"} autoFocus={n === 0 && changed === "condition"} autoComplete="off" spellCheck={false} value={written[n]}
      aria-label={t(valued(asking) === 2 ? (n ? "rule.valueTo" : "rule.valueFrom") : "param.value")} placeholder={valued(asking) === 2 ? t(n ? "rule.valueTo" : "rule.valueFrom") : undefined}
      onChange={({ target }) => (setWritten(n ? [written[0], target.value] : [target.value, written[1]]), setChanged("condition"))} onKeyDown={entered} />
  );
  return (
    <>
      <div ref={whole} className="filter-box" role="dialog" aria-label={t("filterBox.title", { column: letters(arrow.column) })} style={{ ...place, opacity: seen ? undefined : 0 }} onKeyDown={key}>
        <div role="group">
          {line("table.sortAscending", () => sort("asc"))}
          {line("table.sortDescending", () => sort("desc"))}
          <button ref={byColour} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={Boolean(colours)}
            disabled={!column?.fills.length && !column?.inks.length} onClick={() => openColours()} onPointerMove={() => colours || openColours()}
            onKeyDown={(event) => event.key === aheadKey() && (event.preventDefault(), openColours(true))}>
            <span className="menu-check" /><span className="menu-label">{t("filterBox.byColour")}</span><span className="menu-under" aria-hidden>▸</span>
          </button>
        </div>
        <div className="menu-line" role="separator" />
        {part("condition", "filterBox.byCondition", (
          <>
            <ListPick aria-label={t("filterBox.byCondition")} value={asking} disabled={!column} onChange={({ target }) => ask(target.value as Asking)}>
              {column?.asked.condition === "kept" && <option value="kept">{called("kept")}</option>}
              {askings.map((one, n) => (one === "line" ? <hr key={n} /> : <option key={one} value={one}>{called(one)}</option>))}
            </ListPick>
            {valued(asking) > 0 && answer(0)}
            {valued(asking) > 1 && answer(1)}
          </>
        ))}
        {part("values", "filterBox.byValues", (
          <>
            <div className="filter-all">
              <button type="button" disabled={!shown.length} onClick={() => all(true)}>{t("filterBox.all", { n: formatNumber(shown.length) })}</button>
              <button type="button" disabled={!shown.length} onClick={() => all(false)}>{t("filterBox.clear")}</button>
              <span role="status">{column && t("filterBox.shown", { n: formatNumber(shown.length) })}</span>
            </div>
            <label className="filter-search">
              <input ref={field} autoFocus={atOnce} value={sought} placeholder={t("filterBox.search")} aria-label={t("filterBox.search")} autoComplete="off" spellCheck={false} onChange={({ target }) => setSought(target.value)} onKeyDown={entered} />
              <SearchIcon size={18} />
            </label>
            <div onKeyDown={entered}>
              <Values values={shown} ticked={({ folded: one }) => ticks.has(one)} label={t("filterBox.byValues")} list={list}
                onTick={({ folded: one }) => tick(ticks.has(one) ? new Set([...ticks].filter((each) => each !== one)) : new Set([...ticks, one]))} />
            </div>
            {column && !shown.length && <p className="filter-nothing">{t("filterBox.nothing")}</p>}
          </>
        ))}
        <div className="filter-foot">
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="button" className="pill primary" disabled={lacking} onClick={() => void apply()}>{t("ask.ok")}</button>
        </div>
      </div>
      {colours && <Lines lines={underColours} here={nowhere} page={page} at={colours.at} label={t("filterBox.byColour")} fitted quiet={!colours.keys}
        onDo={(act) => act({} as Doing)} onClose={onClose} onOut={() => (setColours(null), byColour.current?.focus())} />}
    </>
  );
}
