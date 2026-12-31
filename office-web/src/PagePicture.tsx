// A file's first page as a card shows it: the small picture its editor gave
// (pictures.ts), or, where there is none yet, its kind's mark, or the page
// blank where none is asked for: one with nothing on it looks the same.
import { useRef } from "react";
import { DRIVE_KIND_LETTERS } from "@leafen/shared-web/driveKinds";
import { useLatePicture } from "@leafen/shared-web/latePicture";
import { driveGet, type OfficeFile } from "./api";
import { homeOf, kindInfo, rowTypes, type HomeKind } from "./kinds";
import { Refusal } from "./refusals";

/** What a file is, by its mark: one of the office's kinds, or a picture, rows written as text or other text, as the drive's lists mark one. */
export type Marked = HomeKind | "image" | "csv" | "text";
const others: Partial<Record<Marked, string>> = { image: DRIVE_KIND_LETTERS.image, csv: DRIVE_KIND_LETTERS.csv, text: DRIVE_KIND_LETTERS.text };

/** A file's mark, by its type; the one given for a type none stands for. */
export const markOf = (mimeType: string, or: Marked): Marked =>
  homeOf(mimeType) ?? (rowTypes.includes(mimeType) ? "csv" : mimeType.startsWith("image/") ? "image" : mimeType.startsWith("text/") ? "text" : or);

export const KindMark = ({ kind, size }: { kind: Marked; size: "tiny" | "small" | "large" }) => (
  <span className={`kind-mark ${size} kind-${kind}`} aria-hidden>{others[kind] ?? kindInfo[kind as HomeKind].mark}</span>
);

/** A picture's address read again, as the one the list was given lapsed: none where the file is out of the person's reach by now. */
const addressAgain = (id: string): Promise<string | undefined> =>
  driveGet<Pick<OfficeFile, "thumbnailLink">>(`/drive/v3/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=thumbnailLink`).then(
    (file) => file.thumbnailLink,
    (error: unknown) => {
      if (error instanceof Refusal && (error.status === 403 || error.status === 404)) return undefined;
      throw error;
    },
  );

export function PagePicture({ id, link, kind }: { /** The file it is of. */ id: string; link?: string; /** Whose mark stands for a page with no picture; without it that is blank. */ kind?: Marked }) {
  const place = useRef<HTMLSpanElement>(null);
  const picture = useLatePicture(link, place, () => addressAgain(id));
  if (!link || picture.state === "none") return kind ? <KindMark kind={kind} size="large" /> : null;
  // One that is late has its kind's mark, or the blank page, till it comes.
  if (picture.state === "late") return <span className="page-picture-late" ref={place}>{kind && <KindMark kind={kind} size="large" />}</span>;
  return <img key={picture.times} className="page-picture" src={picture.src} alt="" loading="lazy" draggable={false} onError={picture.missed} />;
}
