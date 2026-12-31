// The values of a column in its filter's box: a list to tick from, by the pointer or the keys — the arrows go from one to
// the next, and Space ticks it. A column may have as many values as rows, so only those in view are drawn.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon } from "@leafen/shared-web/icons";
import { t } from "../../i18n";
import type { Value } from "./column";

/** How high a value is, and the most of the list seen at once, a part of one more showing that there is more. */
const high = 32, most = 7.25;

export function Values({ values, ticked, label, list, onTick }: {
  values: Value[]; ticked: (value: Value) => boolean; label: string; list: React.RefObject<HTMLDivElement | null>; onTick: (value: Value) => void;
}) {
  const id = useId();
  const [from, setFrom] = useState(0);
  const [on, setOn] = useState(-1);
  const last = useRef(values);
  // Others sought, from the first of them.
  useEffect(() => {
    if (last.current === values) return;
    last.current = values;
    setOn(-1);
    setFrom(0);
    if (list.current) list.current.scrollTop = 0;
  }, [values, list]);
  const go = (to: number) => {
    const at = Math.max(0, Math.min(values.length - 1, to)), box = list.current;
    setOn(at);
    if (!box) return;
    if (at * high < box.scrollTop) box.scrollTop = at * high;
    else if ((at + 1) * high > box.scrollTop + box.clientHeight) box.scrollTop = (at + 1) * high - box.clientHeight;
  };
  const key = (event: KeyboardEvent) => {
    const to = { ArrowDown: on + 1, ArrowUp: on - 1, Home: 0, End: values.length - 1, PageDown: on + Math.floor(most), PageUp: on - Math.floor(most) }[event.key];
    if (to !== undefined) go(to);
    else if (event.key === " ") values[on] && onTick(values[on]);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const first = Math.max(0, Math.min(from, values.length) - 4), drawn = values.slice(first, first + Math.ceil(most) + 8);
  return (
    <div ref={list} className="filter-values" role="listbox" aria-multiselectable aria-label={label} tabIndex={0} aria-activedescendant={on >= first && on < first + drawn.length ? `${id}${on}` : undefined}
      style={{ blockSize: Math.min(values.length, most) * high }} onKeyDown={key} onFocus={() => on < 0 && setOn(Math.round((list.current?.scrollTop ?? 0) / high))}
      onScroll={({ currentTarget }) => setFrom(Math.floor(currentTarget.scrollTop / high))}>
      <div style={{ blockSize: values.length * high }}>
        {drawn.map((value, n) => (
          <div key={value.folded} id={`${id}${first + n}`} role="option" aria-selected={ticked(value)} aria-setsize={values.length} aria-posinset={first + n + 1}
            className={first + n === on ? "on" : undefined} style={{ insetBlockStart: (first + n) * high }} title={value.words || undefined} onClick={() => (setOn(first + n), onTick(value))}>
            <span className="menu-check">{ticked(value) && <CheckIcon size={16} />}</span>
            <span className="filter-words" dir="auto" data-own-words={value.folded ? "" : undefined}>{value.folded ? value.words : t("filterBox.blanks")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
