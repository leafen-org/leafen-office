// Word's Font window (⌘D, Format › Text › Font settings): the font of the Latin letters and that of the Korean, Chinese and
// Japanese ones apart, the size, the colour, the spacing, the kerning and the looks a letter has, over how they look. The
// engine's own window lists its fonts by a thread, which a browser gives it none of: its two boxes said that the fonts were
// loading for good. What the text chosen has several of is left empty, and only what was changed here is put on it.
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { CaretDownIcon } from "@leafen/shared-web/icons";
import { NumberBox } from "@leafen/shared-web/numberBox";
import { spokenBundle, t, type MessageKey } from "../i18n";
import { Opens } from "../PanelParts";
import { Colours } from "./Colours";
import { fontsOffered } from "./common";
import "./font-window.css";

type Engine = (command: string, params?: object) => Promise<unknown>;
/** The looks a box turns on and off, and those of them of which a letter has one at most. */
const looks = ["bold", "italic", "underline", "strike", "superscript", "subscript", "smallCaps", "caps", "hidden"] as const;
type Looks = Record<(typeof looks)[number], boolean>;
const oneOf: Partial<Record<keyof Looks, keyof Looks>> = { superscript: "subscript", subscript: "superscript", smallCaps: "caps", caps: "smallCaps" };
const named: Record<keyof Looks, MessageKey> = {
  bold: "format.bold", italic: "format.italic", underline: "format.underline", strike: "format.strike", superscript: "format.superscript", subscript: "format.subscript",
  smallCaps: "format.smallCaps", caps: "fontWindow.caps", hidden: "fontWindow.hidden",
};
/** Letters as the window has them: null, or no font, where the text chosen has several. A colour is "auto" too. */
type Letters = Looks & { font: string; asian: string; size: number | null; color: string | null; spacing: number | null; kern: number | null };
type Shown = Partial<Record<keyof Letters, unknown>> & { fontEastAsia?: unknown };

const figure = (value: unknown) => (typeof value === "number" ? value : null);
const lettersOf = (shown: Shown): Letters => ({
  ...(Object.fromEntries(looks.map((look) => [look, Boolean(shown[look])])) as Looks),
  font: typeof shown.font === "string" ? shown.font : "", asian: typeof shown.fontEastAsia === "string" ? shown.fontEastAsia : "",
  size: figure(shown.size), color: typeof shown.color === "string" ? shown.color : null, spacing: figure(shown.spacing), kern: figure(shown.kern),
});

/** The letters' settings as the engine takes them, of those `wanted`. */
function settings(now: Letters, wanted: (one: keyof Letters) => boolean): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const one of ["size", "color", "spacing", "kern"] as const) if (wanted(one) && now[one] !== null) props[one] = now[one];
  for (const one of ["bold", "italic", "strike", "smallCaps", "caps", "hidden"] as const) if (wanted(one)) props[one] = now[one];
  if (wanted("underline")) props.underline = now.underline ? "single" : "none";
  if (wanted("superscript") || wanted("subscript")) props.vertAlign = now.superscript ? "superscript" : now.subscript ? "subscript" : "baseline";
  return props;
}

/** How the letters look, as near as the browser draws them. */
const drawn = (now: Letters): CSSProperties => ({
  fontFamily: [now.font, now.asian].filter(Boolean).map((name) => `"${name}"`).concat("system-ui", "sans-serif").join(", "),
  fontSize: `${Math.min(now.size ?? 11, 36)}pt`, letterSpacing: now.spacing ? `${now.spacing}pt` : undefined, color: now.color && now.color !== "auto" ? `#${now.color}` : undefined,
  fontWeight: now.bold ? 700 : 400, fontStyle: now.italic ? "italic" : undefined, opacity: now.hidden ? 0.4 : undefined,
  textDecorationLine: [now.underline && "underline", now.strike && "line-through"].filter(Boolean).join(" ") || undefined,
  fontVariantCaps: now.smallCaps ? "small-caps" : undefined, textTransform: now.caps ? "uppercase" : undefined,
});

export function FontWindow({ engine, one, ran, onRefused, onClose }: {
  engine: Engine;
  /** The engine for commands that are one undo together. */
  one: () => Engine;
  ran: () => void;
  onRefused: (error: unknown) => void;
  onClose: () => void;
}) {
  const [was, setWas] = useState<Letters | null>(null);
  const [now, setNow] = useState<Letters | null>(null);
  const [words, setWords] = useState("");
  // The boxes of a number that say none.
  const [wrong, setWrong] = useState<Record<string, boolean>>({});
  useEffect(() => {
    void engine("document.selection").then((at) => {
      const { format, text } = at as { format: Shown; text?: string };
      const letters = lettersOf(format);
      setWas(letters);
      setNow(letters);
      setWords((text ?? "").trim().split("\n")[0].slice(0, 60));
    }).catch((error: unknown) => (onClose(), onRefused(error)));
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!was || !now) return null;
  const put = (some: Partial<Letters>) => setNow({ ...now, ...some });
  const missing = Object.values(wrong).some(Boolean);
  const press = (event: FormEvent | null, asDefault = false) => {
    event?.preventDefault();
    if (missing) return;
    onClose();
    const changed = (name: keyof Letters) => now[name] !== was[name];
    const fonts = { ...(changed("font") ? { name: now.font } : {}), ...(changed("asian") ? { eastAsia: now.asian } : {}) };
    const props = settings(now, changed);
    void (async () => {
      const run = one();
      if (asDefault) {
        // A look the letters haven't is none a default has to say.
        await run("format.setDefault", { props: { ...settings(now, (name) => changed(name) || now[name] !== false), ...(now.font ? { font: now.font } : {}), ...(now.asian ? { fontEa: now.asian } : {}) }, scope: "document" });
      }
      if (Object.keys(fonts).length) await run("format.font", fonts);
      if (Object.keys(props).length) await run("format.set", { props });
    })().then(ran, onRefused);
  };
  const font = (name: "font" | "asian", label: MessageKey, first = false) => (
    <label className="font-field">
      <span>{t(label)}</span>
      <span className="select">
        <select autoFocus={first} value={now[name]} style={{ fontFamily: now[name] ? `"${now[name]}", system-ui, sans-serif` : undefined }} onChange={(event) => put({ [name]: event.target.value })}>
          {/* Several, or none named: no name to choose, and none to go back to once one is. */}
          {!was[name] && <option value="" disabled={Boolean(now[name])} hidden={Boolean(now[name])}>{t(name === "asian" && was.font ? "fontWindow.unnamed" : "fontWindow.several")}</option>}
          {[...new Set([...(was[name] ? [was[name]] : []), ...fontsOffered()])].map((one) => <option key={one} value={one} style={{ fontFamily: `"${one}", system-ui, sans-serif` }}>{one}</option>)}
        </select>
        <CaretDownIcon size={16} />
      </span>
    </label>
  );
  const number = (name: "size" | "spacing" | "kern", label: MessageKey, least: number, most: number, disabled = false) => (
    <label className="font-field">
      <span>{t(label)}</span>
      <NumberBox language={spokenBundle()} least={least} most={most} optional disabled={disabled} value={disabled ? null : now[name]}
        onNumber={(value, text) => (put({ [name]: value ?? was[name] }), setWrong({ ...wrong, [name]: value === null && text.trim() !== "" }))} />
    </label>
  );
  const box = (label: MessageKey, on: boolean, turn: (on: boolean) => void) => (
    <label key={label} className="field check-line">
      <input type="checkbox" checked={on} onChange={(event) => turn(event.target.checked)} />
      <span>{t(label)}</span>
    </label>
  );
  return (
    <div className="scrim">
      <form className="dialog ask font-window" role="dialog" aria-modal="true" aria-labelledby="font-window-title" onSubmit={press}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="font-window-title">{t("format.fontWindow")}</h2>
        <div className="font-fields">
          {font("font", "fontWindow.latin", true)}
          {font("asian", "fontWindow.asian")}
          {number("size", "tool.size", 1, 1638)}
          <div className="font-field">
            <span>{t("tool.textColour")}</span>
            <Opens className="part-colour" label={t("tool.textColour")} face={now.color === "auto" ? <span>{t("colour.automatic")}</span>
              : <i style={{ background: now.color ? `#${now.color}` : undefined }} data-none={now.color ? undefined : ""} />}>
              {(close) => <Colours none="colour.automatic" current={now.color} onPick={(colour) => (close(), put({ color: colour ?? "auto" }))} />}
            </Opens>
          </div>
          {number("spacing", "fontWindow.spacing", -1584, 1584)}
          <div className="font-field">
            {box("fontWindow.kern", Boolean(now.kern), (on) => put({ kern: on ? was.kern || 1 : 0 }))}
            <NumberBox language={spokenBundle()} aria-label={t("fontWindow.kern")} least={0.5} most={1638} disabled={!now.kern} value={now.kern || null}
              onNumber={(value, text) => (value !== null && put({ kern: value }), setWrong({ ...wrong, kern: value === null && text.trim() !== "" }))} />
          </div>
        </div>
        <fieldset className="font-looks">
          <legend>{t("fontWindow.looks")}</legend>
          {looks.map((look) => box(named[look], now[look], (on) => put({ [look]: on, ...(on && oneOf[look] ? { [oneOf[look]]: false } : {}) })))}
        </fieldset>
        <div className="font-drawn" role="img" aria-label={t("fontWindow.preview")}>
          <span data-own-words style={drawn(now)}>{now.superscript ? <sup>{words || t("fontWindow.sample")}</sup> : now.subscript ? <sub>{words || t("fontWindow.sample")}</sub> : words || t("fontWindow.sample")}</span>
        </div>
        <div className="dialog-buttons">
          <button type="button" className="pill font-default" disabled={missing} onClick={() => press(null, true)}>{t("fontWindow.setDefault")}</button>
          <button type="button" className="pill" onClick={onClose}>{t("home.cancel")}</button>
          <button type="submit" className="pill primary" disabled={missing}>{t("ask.apply")}</button>
        </div>
      </form>
    </div>
  );
}
