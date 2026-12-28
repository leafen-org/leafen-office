// The window of a presentation's File › Page setup: one of three shapes or a size of its own, in the unit the person's
// screen has (lengths.ts) or another chosen beside it. What is on the slides is made to fit the new size.
import { useEffect, useState, type FormEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { CaretDownIcon } from "@leafen/shared-web/icons";
import { NumberBox } from "@leafen/shared-web/numberBox";
import { spokenBundle, t, type MessageKey } from "../i18n";
import { lengthOf, ownLength, pointsIn, type Length } from "./lengths";
import "./deck-windows.css";

type Engine = (command: string, params?: object) => Promise<unknown>;
type Size = [width: number, height: number];

/** The shapes offered, each the size PowerPoint has for it, in points. */
const shapes: [name: string, label: MessageKey, size: Size][] = [
  ["standard", "size.standard", [720, 540]], ["wide", "size.wide", [960, 540]], ["wide10", "size.wide10", [720, 450]],
];
const units: [Length, MessageKey][] = [["in", "unit.in"], ["cm", "unit.cm"], ["pt", "unit.pt"], ["px", "unit.px"]];
/** A side's least and most, an inch and 56: the engine takes no other. */
const least = 72, most = 56 * 72;
/** A slide of a shape is one whatever its size: 16 to 9 is 960 by 540, and 720 by 405. */
const shapeOf = ([width, height]: Size) => shapes.find(([, , [w, h]]) => Math.abs(width / height - w / h) < 0.002)?.[0] ?? "own";

export function SlideSizeWindow({ engine, ran, onRefused, onClose }: { engine: Engine; ran: () => void; onRefused: (error: unknown) => void; onClose: () => void }) {
  const [was, setWas] = useState<Size | null>(null);
  const [shape, setShape] = useState("own");
  const [sides, setSides] = useState<[number | null, number | null]>([null, null]);
  const [unit, setUnit] = useState(ownLength);
  useEffect(() => {
    void engine("document.inspect").then((deck) => {
      const { slideSize } = deck as { slideSize: Size };
      setWas(slideSize);
      setSides(slideSize);
      setShape(shapeOf(slideSize));
    }).catch((error: unknown) => (onClose(), onRefused(error)));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!was) return null;
  const size = shape === "own" ? sides : shape === shapeOf(was) ? was : shapes.find(([name]) => name === shape)![2];
  const missing = size.includes(null);
  const press = (event: FormEvent) => {
    event.preventDefault();
    if (missing) return;
    onClose();
    const [w, h] = size as Size;
    if (Math.abs(w - was[0]) < 0.01 && Math.abs(h - was[1]) < 0.01) return;
    void engine("design.slideSize", { w, h, scale: "ensureFit" }).then(ran, onRefused);
  };
  const side = (at: 0 | 1, label: MessageKey) => (
    <label className="field">
      <span>{t(label)}</span>
      <NumberBox language={spokenBundle()} least={least / pointsIn[unit]} most={most / pointsIn[unit]} value={sides[at] === null ? null : lengthOf(sides[at], unit, 4)}
        onNumber={(figure) => setSides((now) => now.map((one, n) => (n !== at ? one : figure === null ? null : figure * pointsIn[unit])) as typeof now)} />
    </label>
  );
  return (
    <div className="scrim">
      <form className="dialog ask slide-size" role="dialog" aria-modal="true" aria-labelledby="slide-size-title" onSubmit={press}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="slide-size-title">{t("menu.pageSetup")}</h2>
        <span className="select">
          <select autoFocus aria-label={t("size.size")} value={shape} onChange={(event) => setShape(event.target.value)}>
            {shapes.map(([name, label]) => <option key={name} value={name}>{t(label)}</option>)}
            <option value="own">{t("size.own")}</option>
          </select>
          <CaretDownIcon size={16} />
        </span>
        <div className="slide-sides">
          {shape === "own" && (
            <>
              {side(0, "size.width")}
              <span className="slide-by">×</span>
              {side(1, "size.height")}
              <span className="select">
                <select aria-label={t("size.unit")} value={unit} onChange={(event) => setUnit(event.target.value as Length)}>
                  {units.map(([name, label]) => <option key={name} value={name}>{t(label)}</option>)}
                </select>
                <CaretDownIcon size={16} />
              </span>
            </>
          )}
        </div>
        <div className="dialog-buttons">
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="submit" className="pill primary" disabled={missing}>{t("ask.apply")}</button>
        </div>
      </form>
    </div>
  );
}
