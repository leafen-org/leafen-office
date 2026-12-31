// A document's File › Page setup: which part of it, which way its paper lies, how big it is and its margins, in the unit
// the person's screen has (lengths.ts), as they are where the caret is, and the colour of its pages. Format › Page
// orientation is the first two of it. The margins turn with the paper as it is turned here, as the engine turns them
// (pageSetup.ts). Set as default keeps them for the person's new documents, and leaves this one to OK.
import { useEffect, useState, type FormEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { NumberBox } from "@leafen/shared-web/numberBox";
import type { Still } from "../engineCalls";
import { formatNumber, spokenBundle, t, type MessageKey } from "../i18n";
import { ListPick } from "../ListPick";
import { lengthOf, ownLength, pointsIn } from "./lengths";
import { Opens } from "../PanelParts";
import { saidOf } from "../refusals";
import { colourCalled, Colours } from "./Colours";
import { colourIn, keepAsDefault, leastSide, mostSide, pagesNow, roomy, samePaper, setPages, turned, type Margins, type Pages, type Paper, type Part } from "./pageSetup";
import "./page-setup.css";

type Engine = (command: string, params?: object) => Promise<unknown>;

/** The papers offered, by name, each in points. */
const papers: [name: string, paper: Paper][] = [
  ["Letter", [612, 792]], ["Tabloid", [792, 1224]], ["Legal", [612, 1008]], ["Statement", [396, 612]], ["Executive", [522, 756]], ["Folio", [612, 936]],
  ["A3", [841.89, 1190.55]], ["A4", [595.28, 841.89]], ["A5", [419.53, 595.28]], ["B4", [708.66, 1000.63]], ["B5", [498.9, 708.66]],
];
const own = "own";
const partNames: Record<Part, MessageKey> = { all: "orient.whole", section: "orient.section", after: "orient.after", chosen: "orient.chosen" };
const marginNames: [keyof Margins, MessageKey][] = [["top", "setup.top"], ["bottom", "setup.bottom"], ["left", "setup.left"], ["right", "setup.right"]];

type Box = number | null;
/** What the window says: the paper by its name, or its two sides as it lies; a box that says no number has none. */
type Said = { part: Part; landscape: boolean; paper: string; sides: [width: Box, height: Box]; margins: Record<keyof Margins, Box> };
const sidesOf = ([short, long]: Paper, landscape: boolean): [number, number] => (landscape ? [long, short] : [short, long]);

export function PageSetupWindow({ turning, engine, one, written, still, ran, onRefused, onClose }: {
  /** Page orientation: which part and which way alone. */
  turning: boolean;
  engine: Engine;
  /** The engine for what is set, undone at once (oneUndo.ts). */
  one: () => Engine;
  /** The document as the engine writes it now. */
  written: () => Promise<Uint8Array>;
  still?: Still;
  ran: () => void;
  onRefused: (error: unknown) => void;
  onClose: () => void;
}) {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  /** The pages' colour, which comes a little after the rest: undefined till then, and where it can't be read. */
  const [colour, setColour] = useState<string | null | undefined>(undefined);
  const [coloured, setColoured] = useState<string | null | undefined>(undefined);
  const [kept, setKept] = useState("");
  const unit = ownLength();
  useEffect(() => {
    void pagesNow(engine).then(({ now: { landscape, paper, margins }, parts: there, part }) => {
      setParts(there);
      if (!turning) void written().then(colourIn).then((now) => (setColour(now), setColoured(now)), () => undefined);
      setSaid({ part, landscape, paper: papers.find(([, one]) => samePaper(one, paper))?.[0] ?? own, sides: sidesOf(paper, landscape), margins });
    }).catch((error: unknown) => (onClose(), onRefused(error)));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!said || !parts) return null;
  const { part, landscape, paper, sides, margins } = said;
  const change = (now: Partial<Said>) => (setKept(""), setSaid({ ...said, ...now }));
  const turn = (to: boolean) => to !== landscape && change({ landscape: to, sides: [sides[1], sides[0]], margins: turned(margins as Margins, to) });
  const [width, height] = sides;
  const whole = width !== null && height !== null && !Object.values(margins).includes(null);
  const pages: Pages | null = whole ? { landscape, paper: [Math.min(width, height), Math.max(width, height)], margins: margins as Margins, colour } : null;
  const room = !pages || turning || roomy(pages);
  const press = (event: FormEvent) => {
    event.preventDefault();
    if (!pages || !room) return;
    onClose();
    void setPages(one(), still, part, turning ? { landscape } : { ...pages, colour: colour === coloured ? undefined : colour }).then(ran, onRefused);
  };
  const keep = () => pages && void keepAsDefault(pages).then(() => setKept(t("setup.defaultKept")), (error: unknown) => setKept(t("home.failed", { message: saidOf(error) })));
  const length = (points: Box, label: MessageKey, least: number, most: number, onPoints: (points: Box) => void) => (
    <label key={label} className="field">
      <span>{t(label)}</span>
      <NumberBox language={spokenBundle()} least={least / pointsIn[unit]} most={most / pointsIn[unit]} value={points === null ? null : lengthOf(points, unit)}
        aria-invalid={room ? undefined : true} onNumber={(figure) => onPoints(figure === null ? null : figure * pointsIn[unit])} />
    </label>
  );
  const side = (at: 0 | 1, label: MessageKey) => length(sides[at], label, leastSide, mostSide, (points) => {
    const now: Said["sides"] = at === 0 ? [points, sides[1]] : [sides[0], points];
    // A paper wider than it is tall lies on its side.
    change({ sides: now, ...(now[0] !== null && now[1] !== null && now[0] !== now[1] ? { landscape: now[0] > now[1] } : {}) });
  });
  const figure = (points: number) => formatNumber(lengthOf(points, unit), unit === "cm" ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : { maximumFractionDigits: 2 });
  return (
    <div className="scrim">
      <form className="dialog ask page-setup" role="dialog" aria-modal="true" aria-labelledby="page-setup-title" onSubmit={press}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="page-setup-title">{t(turning ? "format.orientation" : "menu.pageSetup")}</h2>
        <label className="field">
          <span>{t("ask.applyTo")}</span>
          <ListPick className="select" autoFocus value={part} onChange={(event) => change({ part: event.target.value as Part })}>
            {parts.map((one) => <option key={one} value={one}>{t(partNames[one])}</option>)}
          </ListPick>
        </label>
        <fieldset className="page-ways">
          <legend>{t("ask.orientation")}</legend>
          {([false, true] as const).map((way) => (
            <label key={String(way)}><input type="radio" name="page-way" checked={landscape === way} onChange={() => turn(way)} />{t(way ? "orient.landscape" : "orient.portrait")}</label>
          ))}
        </fieldset>
        {!turning && (
          <>
            <div className="page-paper">
              <label className="field">
                <span>{t("print.paper")}</span>
                <ListPick className="select" value={paper} onChange={(event) => {
                  const chosen = papers.find(([name]) => name === event.target.value);
                  change({ paper: event.target.value, ...(chosen ? { sides: sidesOf(chosen[1], landscape) } : {}) });
                }}>
                  {papers.map(([name, [short, long]]) => (
                    <option key={name} value={name}>{t(unit === "cm" ? "setup.paperCm" : "setup.paperIn", { name, wide: figure(short), tall: figure(long) })}</option>
                  ))}
                  <option value={own}>{t("size.own")}</option>
                </ListPick>
              </label>
              <div className="field">
                <span>{t("setup.colour")}</span>
                <Opens className="part-colour" label={t("setup.colour")} disabled={part !== "all" || colour === undefined}
                  face={<i style={{ background: colour ? `#${colour}` : undefined }} data-none={colour ? undefined : ""} role="img" aria-label={colour ? colourCalled(colour) : t("colour.none")} />}>
                  {(close) => <Colours none="colour.none" current={colour} onPick={(picked) => (close(), setKept(""), setColour(picked))} />}
                </Opens>
              </div>
            </div>
            {paper === own && <div className="page-sides">{side(0, "size.width")}{side(1, "size.height")}</div>}
            <fieldset className="page-margins">
              <legend>{t(unit === "cm" ? "setup.marginsCm" : "setup.marginsIn")}</legend>
              {marginNames.map(([name, label]) => length(margins[name], label, 0, mostSide, (points) => change({ margins: { ...margins, [name]: points } })))}
            </fieldset>
            {!room && <p className="page-roomless" role="alert">{t("setup.noRoom")}</p>}
          </>
        )}
        {kept && <p className="page-kept" role="status">{kept}</p>}
        <div className="dialog-buttons">
          {!turning && <button type="button" className="pill as-default" disabled={part !== "all" || !pages || !room || colour === undefined} onClick={keep}>{t("setup.setDefault")}</button>}
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="submit" className="pill primary" disabled={!pages || !room}>{t("ask.ok")}</button>
        </div>
      </form>
    </div>
  );
}
