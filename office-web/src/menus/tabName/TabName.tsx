// A sheet's name written anew over its tab: all of it chosen, in a box as wide as what is written. The engine's own box
// stayed as wide as the old name was, with the caret after it, and refused a name in English.
import { useRef, useState } from "react";
import { fieldEnter, fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { sidesOf } from "@leafen/shared-web/readingSides";
import { t, type MessageKey } from "../../i18n";
import { useTypedTo } from "../../typedToBox";
import type { Tab } from "./tabAt";
import "./tab-name.css";

/** As long as a spreadsheet's file has one. */
const longest = 31;

/** Why a sheet can't be called so, if it can't: by the rules of the spreadsheets' files, in which it is told from the others whatever its capitals are. */
export function whyNotCalled(name: string, others: string[]): MessageKey | null {
  if (others.some((other) => other.toLowerCase() === name.toLowerCase())) return "refuses.nameTaken";
  if (!name) return "refuses.sheetBlank";
  if (name.length > longest) return "refuses.sheetLong";
  if (/[:\\/?*[\]]/u.test(name)) return "refuses.sheetSigns";
  if (/^'|'$/u.test(name)) return "refuses.sheetQuotes";
  return /^history$/iu.test(name) ? "refuses.sheetReserved" : null;
}

export function TabName({ tab, onDone, onRefused }: {
  tab: Tab;
  /** The new name; null where it stays as it was. */
  onDone: (name: string | null) => void;
  onRefused: (why: MessageKey) => void;
}) {
  const [named, setNamed] = useState(tab.name);
  const field = useRef<HTMLInputElement>(null), over = useRef(false);
  const chosen = () => (field.current?.focus({ preventScroll: true }), field.current?.select());
  const atOnce = useTypedTo(chosen);
  const done = (name: string | null) => {
    if (over.current) return;
    over.current = true;
    onDone(name);
  };
  /** Kept, or refused: written on where it was kept by a key, and as it was where something else was pressed. */
  const keep = (stays: boolean) => {
    // As the field has it: a key right behind its last letters comes before they are drawn anew.
    const name = (field.current?.value ?? named).trim(), why = name === tab.name ? null : whyNotCalled(name, tab.others);
    if (!why) return done(name === tab.name ? null : name);
    onRefused(why);
    if (stays) field.current?.select();
    else done(null);
  };
  const { start, end } = sidesOf(tab);
  return (
    <span className="tab-name name-box" data-name={named} style={{ insetInlineStart: start, bottom: 0, height: tab.over, minWidth: end - start }}>
      <input ref={field} autoFocus={atOnce} size={1} dir="auto" spellCheck={false} aria-label={t("menu.rename")} value={named} onChange={(event) => setNamed(event.target.value)}
        onFocus={(event) => event.target.select()} onBlur={() => keep(false)} onKeyDown={(event) => {
          if (fieldEnter(event)) keep(true);
          else if (fieldEscape(event)) done(null);
          else return;
          event.preventDefault();
        }} />
    </span>
  );
}
