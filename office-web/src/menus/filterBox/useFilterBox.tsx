// The box of a sheet's filter heading, opened by a press on its arrow (pressed.ts) or by ⌥↓ on the heading (sheetTurns.ts),
// and what it does made into the engine's commands: each one step of the undo list.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { EngineControl, Kind } from "../../engine";
import { t } from "../../i18n";
import { goneWithKeysBack, keysBackTo } from "../../keysBack";
import { typedToBox } from "../../typedToBox";
import { spanOf, letters } from "../sheetPlaces";
import { quietly, type Chosen, type Do, type Doing, type Here, type Page } from "../types";
import type { Arrow, FilteredSheet } from "./arrows";
import { FilterBox } from "./FilterBox";
import { watchArrows, type Arrows } from "./pressed";

/** `hand` gives the engine the press it was opened by. */
type Opened = { arrow: Arrow; hand?: () => void };
const same = (one: Arrow | undefined, other: Arrow) => one?.column === other.column && one.sheet === other.sheet && one.of.range === other.of.range;

export function useFilterBox({ control, kind, here, chosen, page, act, failed }: {
  control: EngineControl | null; kind: Kind | null; here: () => Here; chosen: () => Chosen | null; page: Page; act: (what: Do) => unknown; failed: (error: unknown) => void;
}): { node: ReactNode; /** Opens it under a heading, what is typed from now on for it; or does what comes `orElse`. */ open: NonNullable<Doing["filterBox"]> } {
  const [opened, setOpened] = useState<Opened | null>(null);
  const now = useRef(opened), had = useRef<HTMLElement | null>(null), arrows = useRef<Arrows | null>(null);
  const reads = useRef({ here, chosen });
  reads.current = { here, chosen };
  const show = useCallback((next: Opened | null, from = document.activeElement) => {
    if (next && !now.current) had.current = from as HTMLElement | null;
    now.current = next;
    setOpened(next);
  }, []);
  const sheet = useCallback(() => (reads.current.here().view.filters as FilteredSheet | undefined) ?? null, []);
  // Pressed again, the arrow shuts its box.
  const press = useCallback((arrow: Arrow, hand: () => void) => show(same(now.current?.arrow, arrow) ? null : { arrow, hand }), [show]);
  useEffect(() => {
    if (!control || kind !== "xlsx") return;
    const watched = watchArrows({ control, sheet, chosen: () => reads.current.chosen(), opens: press });
    arrows.current = watched;
    return () => (watched.stop(), (arrows.current = null), show(null));
  }, [control, kind, sheet, press, show]);

  const open = useCallback<NonNullable<Doing["filterBox"]>>((heading, orElse) => {
    const from = document.activeElement;
    return typedToBox(t("filterBox.search"), async () => {
      const at = await heading;
      if (!at) return false;
      const { rows: [row], columns: [column] } = spanOf(at);
      const arrow = await arrows.current?.of(column, row).catch(() => null);
      if (arrow) show({ arrow }, from);
      return Boolean(arrow);
    }, orElse);
  }, [show]);
  if (!control || !opened) return { node: null, open };
  const { arrow } = opened;
  // One gone already, as another arrow is pressed, takes nothing with it.
  const close = () => now.current === opened && goneWithKeysBack(() => show(null), () => keysBackTo(had.current));
  const does = (what: Do) => act((doing) => Promise.resolve(what(doing)).finally(() => arrows.current?.changed()));
  /** Does it on the filter's own cells: a table's filter is asked for by a cell of the table chosen, and what was chosen is again after. */
  const filter = (asks: object): Do => async (doing) => {
    const ask = { column: letters(arrow.column), ...asks };
    if (arrow.of.table === null) return doing.run("data.filterBy", ask);
    const { selection, activeCell } = ((await quietly(doing)("document.inspect", {})) ?? {}) as { selection?: string; activeCell?: string };
    await doing.run("selection.set", { range: `${letters(arrow.column)}${spanOf(arrow.of.range).rows[0]}` });
    await doing.run("data.filterBy", ask);
    if (selection) await doing.run("selection.set", { range: selection, active: activeCell });
  };
  return {
    node: <FilterBox key={`${arrow.sheet}!${arrow.of.range}${arrow.column}`} engine={control.execute} arrow={arrow} page={page} onClose={close} onNoArrow={() => (close(), opened.hand?.())}
      onFailed={failed} onSort={([command, params]) => does((doing) => doing.run(command, params))} onFilter={(asks) => does(filter(asks))} />,
    open,
  };
}
