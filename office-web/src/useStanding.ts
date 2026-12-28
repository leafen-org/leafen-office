// What an editor's page is given once — the engine with the file open in it —, and when all of the page that goes by it
// stands: its menus drawn, and their shortcuts heard. Till then the keys pressed are kept (keptKeys.ts): let go of a moment
// before, the first shortcut was the engine's own.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

/**
 * The state, null at first, and what sets it once `first` is done, which answers when the page has it: every effect of that
 * drawing is done by then. Asked for the same again, it answers as it did. And what lets go of it.
 */
export function useStanding<Given extends object>(): [Given | null, (next: Given, first?: () => Promise<unknown> | undefined) => Promise<void>, () => void] {
  const [given, set] = useState<Given | null>(null);
  const stood = useRef<() => void>(() => undefined);
  const standing = useRef<{ next: Given; done: Promise<void> } | null>(null);
  // Whoever waits goes on in a turn of its own, after the effects of all this page has, whichever comes first.
  useEffect(() => stood.current(), [given]);
  useEffect(() => () => stood.current(), []);
  const stand = useCallback((next: Given, first?: () => Promise<unknown> | undefined) => {
    if (standing.current?.next === next) return standing.current.done;
    const done = Promise.resolve(first?.()).then(() => new Promise<void>((resolve) => ((stood.current = resolve), set(() => next))));
    standing.current = { next, done };
    return done;
  }, []);
  return [given, stand, useCallback(() => ((standing.current = null), set(null)), [])];
}

/** Answers once the page stands as it was just set to be: drawn so, and every effect of that drawing done. */
export function useStood(): () => Promise<void> {
  const [, draw] = useReducer((times: number) => times + 1, 0);
  const waiting = useRef<(() => void)[]>([]);
  const stood = () => waiting.current.splice(0).forEach((done) => done());
  useEffect(stood);
  useEffect(() => stood, []); // eslint-disable-line react-hooks/exhaustive-deps
  return useCallback(() => new Promise<void>((done) => (waiting.current.push(done), draw())), []);
}
