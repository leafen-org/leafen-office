// File › Import slides: the presentation chosen — of the drive's or the computer's —, then its slides as pictures to
// choose from, all or none at a press, and whether they keep the theme they had. Those chosen go in after the slide the
// person is at. (The engine's own way opens no window to choose a file in, in a browser.)
import { fieldEscape } from "@leafen/shared-web/fieldKeyBoundary";
import { useEffect, useRef, useState } from "react";
import { fetchSignedIn } from "@leafen/shared-web/signedInRequests";
import { base64Of } from "./base64";
import { t } from "./i18n";
import { OpenFile } from "./OpenFile";
import { engineBase, takenByEngine } from "./packages";
import { Thumbnail, useThumbnails } from "./deckParts";
import { Said, saidOf } from "./refusals";
import "./chart-import.css";
import "./import-slides.css";

const types = ["presentationml.presentation", "presentationml.template"].map((type) => `application/vnd.openxmlformats-officedocument.${type}`);

type Engine = (command: string, params?: object) => Promise<unknown>;
type Deck = { name: string; bytes: Uint8Array; data: string; titles: string[] };

export function ImportSlides({ engine, ran, onRefused, onClose }: { engine: Engine; ran: () => void; onRefused: (error: unknown) => void; onClose: () => void }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [keeps, setKeeps] = useState(true);
  const [base, setBase] = useState<string | null>(null);
  useEffect(() => void engineBase().then(setBase, () => undefined), []);
  const bytes = useRef(() => null as Uint8Array | null);
  const [viewer] = useThumbnails(deck !== null, base, bytes.current);
  const take = (name: string, file: () => Promise<Blob>) => {
    setReading(true);
    void (async () => {
      const read = new Uint8Array(await (await file()).arrayBuffer());
      const data = await base64Of(new Blob([(await takenByEngine("pptx", read)) as BlobPart]));
      const { slides } = (await engine("slide.reuseList", { name, data }).catch(() => Promise.reject(new Said(t("importSlides.unread", { name }))))) as { slides: { title: string }[] };
      bytes.current = () => read;
      setDeck({ name, bytes: read, data, titles: slides.map(({ title }) => title) });
    })().catch((error: unknown) => setFailed(saidOf(error))).then(() => setReading(false));
  };
  const back = () => {
    setDeck(null);
    setFailed("");
    setChosen(new Set());
  };
  const put = () => {
    if (!deck || !chosen.size) return;
    onClose();
    void engine("slide.reuse", { name: deck.name, data: deck.data, slides: [...chosen].sort((one, other) => one - other), keepFormatting: keeps }).then(ran, onRefused);
  };
  if (!deck && !reading && !failed) {
    return (
      <OpenFile kind="presentation" types={types} title="slides.import" language={document.documentElement.lang} onClose={onClose}
        onOpen={(file) => take(file.name, async () => {
          const answer = await fetchSignedIn(`/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`);
          if (!answer.ok) throw new Error(`slides ${answer.status}`);
          return answer.blob();
        })}
        onUpload={([file]) => file && take(file.name, async () => file)} />
    );
  }
  const all = deck?.titles.map((_, at) => at) ?? [];
  return (
    <div className="scrim">
      <div className="dialog chart-import import-slides" role="dialog" aria-modal="true" aria-labelledby="import-slides-title"
        onKeyDown={(event) => fieldEscape(event) && (event.stopPropagation(), onClose())}>
        <h2 id="import-slides-title">{t("slides.import")}</h2>
        {deck && (
          <p className="import-slides-which">
            <bdi>{deck.name}</bdi>
            <button type="button" className="pill text" autoFocus onClick={() => setChosen(new Set(all))}>{t("importSlides.all")}</button>
            <button type="button" className="pill text" onClick={() => setChosen(new Set())}>{t("importSlides.none")}</button>
          </p>
        )}
        {failed ? <p className="compare-failed" role="alert">{failed}</p>
          : !deck ? <div className="chart-import-loading" role="progressbar" aria-label={t("chartImport.loading")} />
          : (
            <div className="import-slides-list" role="group" aria-label={t("slides.import")}>
              {deck.titles.map((title, at) => (
                <button key={at} type="button" role="checkbox" aria-checked={chosen.has(at)} aria-label={[at + 1, title].filter(Boolean).join(". ")} className="import-slides-one"
                  onClick={() => setChosen((before) => new Set(before.has(at) ? [...before].filter((one) => one !== at) : [...before, at]))}>
                  <Thumbnail viewer={viewer} index={at} width={176} />
                  <span>{at + 1}</span>
                </button>
              ))}
            </div>
          )}
        {deck && (
          <label className="chart-import-link">
            <input type="checkbox" checked={keeps} onChange={(event) => setKeeps(event.target.checked)} />
            <span>{t("importSlides.keep")}</span>
          </label>
        )}
        <div className="chart-import-buttons">
          <button type="button" className="pill text" disabled={reading} onClick={back}>{t("chartImport.back")}</button>
          <span />
          <button type="button" className="pill text" autoFocus={!deck} onClick={onClose}>{t("home.cancel")}</button>
          <button type="button" className="pill primary" disabled={!chosen.size} onClick={put}>{t("slides.import")}</button>
        </div>
      </div>
    </div>
  );
}
