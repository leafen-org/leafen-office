// The way to a copy that holds what the person changed: its name as the drive
// has it now — the copy may have been given another than its page asked for —
// and a link to its editor. Until the drive says it, or where the copy is out
// of the person's reach, there is none.
import { useEffect, useState } from "react";
import { fileNameInLine } from "@leafen/shared-web/fileNames";
import { ownPlaceLink } from "@leafen/shared-web/ownPlaces";
import { t } from "./i18n";
import { editorAddress, homeOf } from "./kinds";
import { driveFacts, type DriveFacts } from "./wopi";

/** `named`: the link itself is the copy's name, as where there are several; else the name is before it. */
export function CopyOpened({ id, className, named = false }: { id: string; className: string; named?: boolean }) {
  const [copy, setCopy] = useState<DriveFacts | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void driveFacts(id).then((facts) => live && setCopy(facts), () => undefined);
    read();
    window.addEventListener("online", read);
    return () => {
      live = false;
      window.removeEventListener("online", read);
    };
  }, [id]);
  const kind = copy && homeOf(copy.mimeType);
  if (!copy?.name || !kind) return null;
  const name = fileNameInLine(copy.name);
  const link = ownPlaceLink(editorAddress(kind, id));
  if (named) return <a className={`${className} copy-name`} title={name} {...link}>{name}</a>;
  return <><bdi className="copy-name">{name}</bdi> <a className={className} {...link}>{t("fate.openCopy")}</a></>;
}
