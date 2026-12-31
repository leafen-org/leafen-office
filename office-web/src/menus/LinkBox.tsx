// ⌘K, Insert › Link and the toolbar's link, a box under what is linked: a field
// to search or paste a link in, with Apply; under it the drive's files most
// lately opened (or those whose names have what is typed), and the file's own
// places — a document's headings and bookmarks, a sheet's sheets, a
// presentation's slides — all of them behind "Headings and bookmarks". The link
// goes in by each engine's own command.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { foundByName, nameHolds } from "@leafen/shared-web/soNamed";
import { ArrowRightIcon, ArrowLeftIcon, BookmarkIcon, FileIcon, GlobeIcon, SearchIcon } from "@leafen/shared-web/icons";
import { entered } from "../entered";
import { t, type MessageKey } from "../i18n";
import { whyNot } from "../protectedSheet";
import { filesLike } from "./chipSources";
import { headingWords, type Run } from "./headingWords";
import { linkPlace, type LinkPlace } from "./linkPlace";
import { useSeen } from "./seen";

type Control = { execute: (command: string, params?: object) => Promise<unknown>; uiInspect?: () => Promise<unknown> };
type Kind = "docx" | "xlsx" | "pptx";
/** A place the link may go to, and how its engine is told. */
type Target = { label: string; detail?: string; kind: "file" | "place" | "web"; link: Record<string, unknown> };

const looksLikeAddress = (text: string) => /^(https?:\/\/|mailto:|www\.)\S+$|^\S+\.[a-z]{2,}(\/\S*)?$/iu.test(text.trim());
const addressOf = (text: string) => (/^(https?:|mailto:)/iu.test(text.trim()) ? text.trim() : `https://${text.trim()}`);

/**
 * The command that puts a link in, by kind: a document's, a sheet's cell's, a slide's. `text` is what it goes by where
 * there are no words to be it: in a sheet, where the cell it goes on holds nothing — what one holds, words, a number or
 * a formula, stays, the link on it.
 */
async function linkIn(kind: Kind, control: Control, link: Record<string, unknown>, text: string | undefined) {
  if (kind === "xlsx") {
    const cell = (await control.execute("cell.get", {}).catch(() => null)) as { input?: unknown; value?: unknown } | null;
    const empty = cell !== null && (cell.value ?? "") === "" && (cell.input ?? "") === "";
    return control.execute("insert.link", { target: link.url ?? link.target, ...(text && empty ? { text } : {}) });
  }
  if (kind === "pptx") return control.execute("insert.hyperlink", { ...(link.url ? { url: link.url } : { slide: link.slide }), ...(text ? { text } : {}) });
  return control.execute("insert.link", { ...link, ...(text ? { text } : {}) });
}

/** The file's own places: headings and bookmarks, sheets, slides. */
async function placesOf(kind: Kind, control: Control): Promise<Target[]> {
  if (kind === "docx") {
    const ask = async <T,>(command: string) => (await control.execute(command).catch(() => ({}))) as Partial<T>;
    const [{ headings = [], bookmarks = [] }, { blocks = [] }] = await Promise.all([
      ask<{ headings: { block: number; text: string }[]; bookmarks: string[] }>("link.targets"),
      ask<{ blocks: { index: number; text?: string; runs?: Run[] }[] }>("document.inspect"),
    ]);
    const read = new Map(blocks.map((block) => [block.index, block]));
    const named = ({ block, text }: { block: number; text: string }) => headingWords(read.get(block)?.text ?? text, read.get(block)?.runs);
    return [...headings.map((heading): Target => ({ label: named(heading), kind: "place", link: { heading: heading.block } })),
      ...bookmarks.map((name): Target => ({ label: name, kind: "place", link: { bookmark: name } }))];
  }
  if (kind === "xlsx") {
    const { sheets = [] } = (await control.execute("document.inspect").catch(() => ({}))) as { sheets?: { name: string }[] };
    return sheets.map((sheet): Target => ({ label: sheet.name, kind: "place", link: { target: `'${sheet.name.replace(/'/gu, "''")}'!A1` } }));
  }
  const { slides = [] } = (await control.execute("document.inspect").catch(() => ({}))) as { slides?: { title?: string }[] };
  return slides.map((slide, at): Target => ({ label: slide.title || t("link.slide", { n: at + 1 }), kind: "place", link: { slide: at } }));
}

/** The drive's files, found as a chip's are. */
const filesFor = async (text: string, signal: AbortSignal): Promise<Target[]> =>
  (await filesLike(text, signal, 5)).map((file) => ({ label: file.name, kind: "file", link: { url: file.url } }));

/** Under the toolbar's middle. */
const middle = (): LinkPlace => ({ insetInlineStart: Math.max(8, window.innerWidth / 2 - 162), top: 160 });

/**
 * `chosen`, asked as the box opens, whether words are chosen to be the link's, or null where none may be put in; `now`, the
 * address a link that is changed has, all chosen to be written over.
 */
export function LinkBox({ kind, control, chosen, now = "", onClose }: { kind: Kind; control: Control; chosen: Promise<boolean | null>; now?: string; onClose: () => void }) {
  const [text, setText] = useState(now);
  /** The files found, and the words they were found for: what stands for other words is never linked by Enter. */
  const [files, setFiles] = useState<{ words: string; found: Target[] }>({ words: "", found: [] });
  /** The words Enter was pressed on before their files had come: the first of them is linked as they do. */
  const [waits, setWaits] = useState<string | null>(null);
  const [refused, setRefused] = useState<MessageKey | null>(null);
  const [places, setPlaces] = useState<Target[]>([]);
  const [allPlaces, setAllPlaces] = useState(false);
  const [where, setWhere] = useState<LinkPlace | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => field.current?.select(), []);

  // By what is linked, where that can be told (linkPlace.ts); else under the toolbar's middle. It has the keys from the start and
  // is seen once a link may go in and its place is known, or in the middle where the engine is long in telling it.
  const closes = useRef(onClose), seen = useSeen(where !== null);
  closes.current = onClose;
  useEffect(() => {
    let late = 0, gone = false;
    void placesOf(kind, control).then(setPlaces);
    const place = linkPlace(kind, control);
    void chosen.then((may) => {
      if (gone) return;
      if (may === null) return closes.current();
      late = window.setTimeout(() => setWhere(middle), 150);
      void place.then((found) => (window.clearTimeout(late), setWhere((now) => found ?? now ?? middle())));
    });
    return () => ((gone = true), window.clearTimeout(late));
  }, [kind, control, chosen]);
  useEffect(() => {
    const words = looksLikeAddress(text) ? "" : text.trim();
    const asked = new AbortController();
    const later = window.setTimeout(() => void filesFor(words, asked.signal).then((found) => !asked.signal.aborted && setFiles({ words, found }), () => undefined), text ? 200 : 0);
    return () => {
      window.clearTimeout(later);
      asked.abort();
    };
  }, [text]);

  const apply = (target: Target) => {
    // Kept open where the engine wouldn't have it, a protected sheet's cell say: what was typed stays, with why.
    void chosen.then((words) => (words === null ? undefined : linkIn(kind, control, target.link, words ? undefined : target.label))).then(onClose, (error) => setRefused(whyNot(error)));
  };
  const typed = text.trim();
  const came = files.words === typed;
  // Till the files of what is typed come, those here that its words are in too.
  const shownFiles = came || looksLikeAddress(typed) ? files.found : files.found.filter((file) => nameHolds(file.label, typed));
  const shownPlaces = useMemo(() => foundByName(places, typed, (place) => place.label), [places, typed]);
  const web: Target | null = typed && looksLikeAddress(typed) ? { label: typed, kind: "web", link: { url: addressOf(typed), target: addressOf(typed) } } : null;
  const enter = () => {
    if (!typed) return;
    const first = web ?? (came ? files.found[0] ?? shownPlaces[0] : undefined);
    if (first) apply(first);
    else if (!came) setWaits(typed);
  };
  useEffect(() => {
    if (waits === null || !came) return;
    setWaits(null);
    if (waits === typed) enter();
    // Only as the files come.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waits, came]);
  const mark = (target: Target) => (target.kind === "file" ? <FileIcon size={18} /> : target.kind === "web" ? <GlobeIcon size={18} /> : <BookmarkIcon size={18} />);
  const row = (target: Target, at: number) => (
    <button key={`${target.kind}${at}${target.label}`} type="button" role="option" className="link-row" onClick={() => apply(target)}>
      {mark(target)}<span>{target.label}</span>
    </button>
  );
  return (
    <>
      <div className="link-over" onPointerDown={onClose} />
      <div className="link-box" role="dialog" aria-label={t("link.title")} style={where ?? { ...middle(), opacity: seen ? undefined : 0 }}
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        {allPlaces ? (
          <>
            <div className="link-head">
              <button type="button" className="round small" aria-label={t("link.back")} title={t("link.back")} onClick={() => setAllPlaces(false)}><ArrowLeftIcon size={18} /></button>
              <span>{t(kind === "docx" ? "link.places" : kind === "xlsx" ? "link.sheets" : "link.slides")}</span>
            </div>
            <div className="link-rows" role="listbox">{places.length ? places.map(row) : <p className="muted">{t("link.noPlaces")}</p>}</div>
          </>
        ) : (
          <>
            <div className="link-field">
              <label>
                <SearchIcon size={18} />
                <input ref={field} autoFocus value={text} placeholder={t("link.search")} aria-label={t("link.search")} onChange={(event) => (setText(event.target.value), setWaits(null), setRefused(null))}
                  onKeyDown={(event) => entered(event) && enter()} />
              </label>
              <button type="button" className="link-apply" disabled={!web} onClick={() => web && apply(web)}>{t("link.apply")}</button>
            </div>
            <div className="link-rows" role="listbox">
              {web && row(web, 0)}
              {shownFiles.map(row)}
              {shownPlaces.slice(0, 3).map(row)}
              {came && typed && !web && !shownFiles.length && !shownPlaces.length && <p className="chip-none">{t("chips.noFiles")}</p>}
            </div>
            <button type="button" className="link-more" onClick={() => setAllPlaces(true)}>
              <span>{t(kind === "docx" ? "link.places" : kind === "xlsx" ? "link.sheets" : "link.slides")}</span><ArrowRightIcon size={18} />
            </button>
          </>
        )}
        {refused && <p className="box-refused" role="alert">{t(refused)}</p>}
      </div>
    </>
  );
}
