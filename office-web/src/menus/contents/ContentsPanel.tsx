// The side sheet of a document's table of contents: how its entries look — plain with their page numbers, joined to
// them by dots, or links alone —, whether the numbers show and what leads to them, and the headings' levels it lists,
// each set in as far as asked. What is chosen is done at once, an undo of its own, and the title over it stays.
import { useCallback, useEffect, useRef, useState } from "react";
import { NumberBox } from "@leafen/shared-web/numberBox";
import { entered } from "../../entered";
import { spokenBundle, t, type MessageKey } from "../../i18n";
import { Choice, PanelHead } from "../../PanelParts";
import { together, type Call, type Control } from "../../engineCalls";
import { Drawn } from "../DrawnTiles";
import { lengthOf, ownLength, pointsIn } from "../lengths";
import type { Drawing, Here } from "../types";
import { caretKept, contentsOf, entriesLook, levelStyle, remade, type Contents, type Leader, type Look } from "./contents";
import "../drawn.css";
import "./contents.css";

type Execute = Control["execute"];
const looks: [Drawing, MessageKey, Pick<Look, "numbers" | "leader">][] = [
  ["tocNumbers", "toc.numbers", { numbers: true, leader: "none" }], ["tocDots", "toc.dots", { numbers: true, leader: "dot" }], ["tocLinks", "toc.links", { numbers: false, leader: "none" }],
];
const leaders: [Exclude<Leader, "none">, MessageKey][] = [["dot", "toc.leaderDot"], ["hyphen", "toc.leaderHyphen"], ["underscore", "toc.leaderLine"]];
const levels = [1, 2, 3, 4, 5, 6];
/** How far a level is set in where none is listed at it, as the engine has it, and the farthest it may be. */
const stepIn = 12, farthest = 720;

/** How far a level is set in, done as the box is left or Enter pressed in it: a figure typed is one thing done. */
function SetIn({ label, points, disabled, onKeep }: { label: string; points: number; disabled: boolean; onKeep: (points: number) => void }) {
  const unit = ownLength();
  const [typed, setTyped] = useState<number | null>(null);
  const keep = () => (setTyped(null), typed !== null && Math.abs(typed - lengthOf(points, unit)) > 0.004 && onKeep(typed * pointsIn[unit]));
  return (
    <span className="part-field">
      <NumberBox aria-label={label} language={spokenBundle()} least={0} most={lengthOf(farthest, unit)} disabled={disabled} value={typed ?? lengthOf(points, unit)}
        onNumber={setTyped} onBlur={keep} onKeyDown={(event) => entered(event) && keep()} />
      <span>{t(unit === "in" ? "unit.in" : "unit.cm")}</span>
    </span>
  );
}

type Now = Contents & { indents: Map<number, number> };
async function read(engine: Execute): Promise<Now | null> {
  const found = await contentsOf({ execute: engine });
  if (!found) return null;
  const at = [...found.listed];
  const told = (await together({ execute: engine }, at.map(([, path]): Call => ["document.paragraph", { path: [path] }]))) as { resolved?: { indentLeft?: number } }[];
  return { ...found, indents: new Map(at.map(([level], n) => [level, told[n].resolved?.indentLeft ?? 0])) };
}

export function ContentsPanel({ engine, one, seen, ran, onRefused, onClose }: {
  engine: Execute; one: () => Execute;
  /** Where the person is, new as the file changes. */
  seen: Here;
  ran: () => void; onRefused: (error: unknown) => void; onClose: () => void;
}) {
  const [now, setNow] = useState<Now | null>(null);
  // What was chosen last, shown at once and gone by for what is chosen before that is done.
  const asked = useRef<Look | null>(null);
  const doing = useRef<Promise<unknown>>(Promise.resolve());
  const outlined = useRef(false);
  const closed = useRef(onClose);
  closed.current = onClose;
  const again = useCallback(() => read(engine).then((found) => {
    if (asked.current) return;
    if (found) setNow(found);
    // Taken out of the document, there is nothing to have otherwise.
    else closed.current();
  }, () => undefined), [engine]);
  useEffect(() => void again(), [again, seen]);
  if (!now) return null;

  // Paragraphs with a level of their own are listed again once the levels are in order again.
  outlined.current ||= now.look.outlines;
  const look = { ...now.look, outlines: outlined.current };
  const put = (calls: (execute: Execute) => Promise<unknown>, next: Look = look) => {
    asked.current = next;
    setNow({ ...now, look: next });
    doing.current = doing.current.then(() => calls(one())).catch(onRefused).then(() => {
      if (asked.current !== next) return;
      asked.current = null;
      ran();
      return again();
    });
  };
  const change = (part: Partial<Look>, recoloured = false) => {
    const next = { ...look, ...part };
    put((execute) => caretKept({ execute }, now, () => together({ execute }, [remade(next), ...(recoloured ? entriesLook(next.numbers, next.levels) : [])])), next);
  };
  // Entries another program wrote are of no style of their own till they are made anew.
  const setIn = (level: number, points: number) => put((execute) => caretKept({ execute }, now, () =>
    together({ execute }, [...(now.listed.size ? [] : [["references.updateToc"] as Call]), ["styles.modify", { style: levelStyle(level), para: { indentLeft: points } }]])));
  const listed = (level: number, on: boolean) => change({ levels: on ? [...look.levels, level].sort((a, b) => a - b) : look.levels.filter((other) => other !== level) });
  return (
    <aside className="comments sheet-panel contents-panel" aria-label={t("insert.contents")}>
      <PanelHead title={t("insert.contents")} onClose={onClose} />
      <details open>
        <summary>{t("toc.look")}</summary>
        <div className="drawn-tiles" role="group" aria-label={t("toc.look")}>
          {looks.map(([picture, label, part]) => (
            <button key={picture} type="button" aria-label={t(label)} title={t(label)} aria-pressed={look.numbers === part.numbers && look.leader === part.leader}
              onClick={() => change({ ...part, right: true }, true)}>
              <Drawn picture={picture} />
            </button>
          ))}
        </div>
        <label className="part-check">
          <input type="checkbox" checked={look.numbers} onChange={({ target }) => change({ numbers: target.checked, leader: target.checked ? look.leader : "none" })} />
          {t("toc.showNumbers")}
        </label>
        <label className="part-check">
          <input type="checkbox" disabled={!look.numbers} checked={look.leader !== "none"}
            onChange={({ target }) => change({ leader: target.checked ? "dot" : "none", right: true })} />
          {t("toc.showLeader")}
        </label>
        {look.leader !== "none" && (
          <Choice label={t("toc.leader")} hidden value={look.leader} choices={leaders.map(([leader, name]) => [leader, t(name)] as const)} onChoose={(leader) => change({ leader })} />
        )}
      </details>
      <details open>
        <summary>{t("toc.levels")}</summary>
        <ul className="contents-levels">
          {levels.map((level) => {
            const on = look.levels.includes(level), name = t(`style.heading${level}` as MessageKey);
            return (
              <li key={level} data-none={now.there.has(level) ? undefined : ""}>
                {/* One is left: with none there is nothing to list. */}
                <label className="part-check">
                  <input type="checkbox" checked={on} disabled={on && look.levels.length === 1 && !Object.keys(look.styles).length} onChange={({ target }) => listed(level, target.checked)} />
                  {name}
                </label>
                <SetIn label={t("toc.indentOf", { level: name })} points={now.indents.get(level) ?? stepIn * (level - 1)}
                  disabled={!on || !now.there.has(level)} onKeep={(points) => setIn(level, points)} />
              </li>
            );
          })}
        </ul>
      </details>
    </aside>
  );
}
