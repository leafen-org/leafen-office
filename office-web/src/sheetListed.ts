// What a side sheet lists of the workbook — its rules of what cells take (ValidationPanel.tsx), its names (NamesPanel.tsx)
// —, read as it opens and again after what changes the workbook: what the person does, or takes back. Reading some of it
// makes the whole file, so it is read once the person has stopped, for some times as long as it took.
import { useCallback, useEffect, useRef, useState } from "react";
import { whenShown } from "./engineShows";

/** The engine of the workbook, which tells as what it shows may have changed. */
export type Told = Parameters<typeof whenShown>[0];
type Engine = (command: string, params?: object) => Promise<unknown>;
export type Book = { sheet: string; selection: string; sheets: string[] };

/** How long after the engine tells of what it shows, as it does several times for each thing done, it is asked whether the workbook changed. */
const settled = 400;
/** How long a reading waits for the person to stop, at most. */
const longest = 5000;

/** What `read` answers of the sheet shown, null till it has; `book` where the person is as it was read, and `again` reads it now. */
export function useListed<Read>(control: Told, engine: Engine, seen: unknown, read: (book: Book) => Promise<Read>): { listed: Read | null; book: Book; again: () => Promise<void> } {
  const [listed, setListed] = useState<Read | null>(null);
  const [book, setBook] = useState<Book>({ sheet: "", selection: "A1", sheets: [] });
  const known = useRef("");
  const took = useRef(0);
  const last = useRef(0);
  const reading = useRef(read);
  reading.current = read;

  const look = useCallback(async () => {
    const [{ sheets = [], activeSheet = 0, selection = "A1" }, history] = await Promise.all([
      engine("document.inspect", {}) as Promise<{ sheets?: { name: string }[]; activeSheet?: number; selection?: string }>, engine("history.list", {}).catch(() => null)]);
    const now: Book = { sheet: sheets[activeSheet]?.name ?? "", selection, sheets: sheets.map(({ name }) => name) };
    setBook((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    return { now, sheet: now.sheet, mark: JSON.stringify([now.sheet, now.sheets, history]) };
  }, [engine]);
  const take = useCallback(async () => {
    const mine = (last.current += 1);
    const { now, mark } = await look();
    const began = performance.now();
    const found = await reading.current(now);
    took.current = performance.now() - began;
    if (mine !== last.current) return;
    awaited.current = known.current = mark;
    setListed(() => found);
  }, [look]);

  // An undo leaves the cells chosen as they were, and what is told of them (`seen`) with it: the engine tells then.
  const [told, setTold] = useState(0);
  useEffect(() => {
    let waits = 0;
    const stop = whenShown(control, () => (waits ||= window.setTimeout(() => ((waits = 0), setTold((n) => n + 1)), settled)));
    return () => (stop(), window.clearTimeout(waits));
  }, [control]);
  const later = useRef(0);
  /** How the workbook was as the reading waited for was set. */
  const awaited = useRef("");
  useEffect(() => {
    let left = false;
    void look().then(({ sheet, mark }) => {
      if (left || mark === known.current || mark === awaited.current) return;
      awaited.current = mark;
      const elsewhere = !known.current || (JSON.parse(known.current) as [string])[0] !== sheet;
      window.clearTimeout(later.current);
      later.current = window.setTimeout(() => void take().catch(() => void (awaited.current = "")), elsewhere ? 0 : Math.min(Math.max(settled, took.current * 3), longest));
    }, () => undefined);
    return () => void (left = true);
  }, [look, take, seen, told]);
  useEffect(() => () => window.clearTimeout(later.current), []);
  return { listed, book, again: take };
}
