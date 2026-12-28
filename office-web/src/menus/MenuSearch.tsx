// The menus' search, Help › Search the menus (Alt+/): a box under the menu bar
// that finds the menu bar's lines and the engine's own commands as it is typed
// in (searchIndex.ts), and does the one chosen.
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { imeComposing } from "@leafen/shared-web/fieldKeyBoundary";
import type { Kind } from "../engine";
import { entered } from "../entered";
import { spokenBundle, t, type MessageKey } from "../i18n";
import { engineCommands, find, menuLines, together, whereSaid, type Coverage, type Found } from "./searchIndex";
import type { Do, Here, Menu, Page } from "./types";

export function MenuSearch({ kind, menus, here, page, korean, onDo, onRun, onClose, engine = true, idle, commands }: {
  kind: Kind;
  menus: Menu[];
  here: Here;
  page: Page;
  /** Whether the engine's commands are named in Korean, as the screen is. */
  korean: boolean;
  onDo: (act: Do) => void;
  /** Runs an engine command that has no line of the menus, asking for what it needs where it can't run without. */
  onRun: (command: string, needs: string[], name: string) => void;
  onClose: () => void;
  /** Whether the engine's own commands are found too: none where the file is only read. */
  engine?: boolean;
  /** Asks the engine which of its commands have nothing to work on where the person is, once as the search opens: they aren't found. */
  idle?: () => Promise<Set<string>>;
  /** Another editor's commands found beside the lines, in place of an engine's of the kind: the Hangul studio's (hangulSearch.ts). */
  commands?: { found: (lines: Found[]) => Promise<Found[]> };
}) {
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const lines = useMemo(() => menuLines(menus, here, page, (key) => t(key as MessageKey)), [menus, here, page, spokenBundle()]); // eslint-disable-line react-hooks/exhaustive-deps
  const [all, setAll] = useState<Found[]>(lines);
  const [without] = useState(() => idle?.().catch(() => null));
  useEffect(() => {
    if (!engine) return setAll(lines);
    if (commands) return void commands.found(lines).then(setAll);
    // The table is read when the search is first opened: no page needs it before.
    void Promise.all([import("./command-coverage.json"), without]).then(([{ default: table }, nothing]) => {
      const coverage = table as Coverage;
      setAll(together(lines, engineCommands(coverage, kind, korean, nothing), coverage, kind));
    });
  }, [kind, korean, lines, engine, commands, without]);
  const found = useMemo(() => find(all, query), [all, query]);
  const choose = (one: Found | undefined) => {
    if (!one) return;
    onClose();
    if (one.do) onDo(one.do);
    else if (one.command) onRun(one.command, one.needs ?? [], one.name);
  };
  const keys = (event: KeyboardEvent) => {
    if (imeComposing(event)) return;
    if (event.key === "Escape") (event.stopPropagation(), onClose());
    else if (event.key === "ArrowDown") (event.preventDefault(), setAt((now) => Math.min(now + 1, found.length - 1)));
    else if (event.key === "ArrowUp") (event.preventDefault(), setAt((now) => Math.max(now - 1, 0)));
    else if (entered(event)) (event.preventDefault(), choose(found[at]));
  };
  return (
    <div className="menu-search-over" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="menu-search" role="dialog" aria-label={t("menu.searchMenus")}>
        <input autoFocus value={query} placeholder={t("search.placeholder")} aria-label={t("menu.searchMenus")}
          role="combobox" aria-expanded={found.length > 0} aria-controls="menu-search-found" onKeyDown={keys}
          onChange={(event) => (setQuery(event.target.value), setAt(0))} />
        {found.length > 0 && (
          <ul id="menu-search-found" role="listbox">
            {found.map((one, n) => (
              <li key={`${one.where}›${one.name}›${one.command ?? ""}`} role="option" aria-selected={n === at}
                onPointerEnter={() => setAt(n)} onClick={() => choose(one)}>
                <span>{one.name}</span>
                {whereSaid(one, found) && <span className="menu-search-where">{whereSaid(one, found)}</span>}
              </li>
            ))}
          </ul>
        )}
        {query.trim() && !found.length && <p className="menu-search-none">{t("search.none")}</p>}
      </div>
    </div>
  );
}
