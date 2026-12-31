// A sheet named anew where its tab is, by a double press on it (pressedTwice.ts) or by Rename in its menu.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { EngineControl } from "../../engine";
import { t, type MessageKey } from "../../i18n";
import { goneWithKeysBack, keysToDocument } from "../../keysBack";
import { typedToBox } from "../../typedToBox";
import { inFormula, watchTwice } from "../pressedTwice";
import type { Do } from "../types";
import { amongTabs, tabAt, type Tab } from "./tabAt";
import { TabName } from "./TabName";

type Seen = Parameters<typeof amongTabs>[2] & Parameters<typeof inFormula>[0] & { dialog?: unknown; message?: unknown };
/** Whether a tab pressed is one to be named: under no window of the engine's, and not pressed for a formula. */
const free = (seen: Seen) => !seen.dialog && !seen.message && !inFormula(seen);

export function useTabName(control: EngineControl | null, act: (what: Do) => unknown, tell: (words: MessageKey) => void): {
  node: ReactNode;
  /** Opens it over the tab of the sheet shown, pressed there. */
  open: (press: { canvas: HTMLCanvasElement; x: number }) => Promise<void>;
} {
  const [tab, setTab] = useState<Tab | null>(null);
  const opens = useCallback((asked: Promise<Tab | null>) => typedToBox(t("menu.rename"), async () => {
    const found = await asked;
    setTab(found);
    return Boolean(found);
  }), []);
  useEffect(() => {
    if (!control) return;
    let seen: Seen | null = null, among = false;
    const stop = watchTwice<Seen, Tab>(control, {
      tells: (now) => (seen = now),
      begins: (event, canvas) => (among = Boolean(seen && free(seen) && amongTabs(event, canvas, seen))),
      mine: () => among,
      find: (canvas, event) => tabAt(control, canvas, event.clientX),
      finding: (found) => void opens(found),
      opens: () => undefined,
    });
    return () => (stop(), setTab(null));
  }, [control, opens]);
  const open = useCallback(async ({ canvas, x }: { canvas: HTMLCanvasElement; x: number }) => {
    if (control) await opens(tabAt(control, canvas, x));
  }, [control, opens]);
  const close = () => goneWithKeysBack(() => setTab(null), keysToDocument);
  return {
    node: tab && (
      <TabName key={`${tab.sheet}${tab.name}`} tab={tab} onRefused={tell} onDone={(name) => {
        close();
        if (name) act((doing) => doing.run("sheet.rename", { sheet: tab.name, name }));
      }} />
    ),
    open,
  };
}
