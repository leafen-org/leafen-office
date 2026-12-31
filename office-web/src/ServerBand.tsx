// The band over the screens that says where the server's data is, as every
// app on the server says it (shared-web serverStanding): moved to another
// server, so changes here aren't kept, with that server to open; paused, so
// changes wait; or a standby, which takes none, with its primary to open; or
// that another server is at its address for now, with the way to use that one.
// The words are the documents' own. Its height is --server-band, for the
// screens that cover the page.
import { useEffect, useRef, useState } from "react";
import { goOnWithServerHere } from "@leafen/shared-web/commonSignIn";
import { followServerStanding, type ServerBand as Band } from "@leafen/shared-web/serverStanding";
import { t } from "./i18n";

export function ServerBand() {
  const [band, setBand] = useState<Band | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => followServerStanding((next) => setBand(next)), []);
  useEffect(() => {
    const element = box.current;
    const root = document.documentElement;
    if (!element) return void root.style.removeProperty("--server-band");
    const measure = new ResizeObserver(() => root.style.setProperty("--server-band", `${element.offsetHeight}px`));
    measure.observe(element);
    return () => {
      measure.disconnect();
      root.style.removeProperty("--server-band");
    };
  }, [band]);
  if (!band) return null;
  const text =
    band.kind === "moved" ? t(band.address ? "serverMoved.text" : "serverMoved.textNoAddress")
    : band.kind === "paused" ? t(band.handingOver ? "serverMoved.handingOver" : "serverMoved.paused")
    : band.kind === "another" ? t("serverMoved.another")
    : band.address ? t("serverMoved.standbyOf", { address: band.address })
    : t("serverMoved.standby");
  const address = "address" in band ? band.address : "";
  // The same page at the other server, so the person goes on where they were.
  const open = () => window.location.assign(new URL(window.location.pathname + window.location.search, address).toString());
  return (
    <div
      ref={box}
      className="server-band"
      role="alert"
      data-server-moved={band.kind === "moved" ? "" : undefined}
      data-server-paused={band.kind === "paused" ? "" : undefined}
      data-server-standby={band.kind === "standby" ? "" : undefined}
      data-another-server={band.kind === "another" ? "" : undefined}
    >
      <span className="server-band-text">{text}</span>
      {band.kind === "another" && <button className="server-band-open" onClick={goOnWithServerHere}>{t("serverMoved.anotherGo")}</button>}
      {address && (
        <button className="server-band-open" onClick={open}>
          {t(band.kind === "moved" ? "serverMoved.open" : "serverMoved.openPrimary")}
        </button>
      )}
    </div>
  );
}
