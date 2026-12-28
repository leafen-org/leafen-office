// The office's kinds: each one's home (/office/<kind>), the files it lists,
// the engine its files open in and its words.
import { HANGUL_TYPES } from "@leafen/shared-web/hangulTypes";
import type { Kind } from "./engine";
import type { MessageKey } from "./i18n";

export type HomeKind = "document" | "spreadsheets" | "presentation" | "hwp";

export type KindInfo = {
  mimeTypes: string[];
  engine: Kind | null;
  /** The package that edits the kind, and the blank file a new one starts as. */
  pack: "office" | "hwp";
  blankExt: string;
  blankType: string;
  mark: string;
  title: MessageKey;
  start: MessageKey;
  blank: MessageKey;
  /** The floating button's name that starts a blank one, where the templates are put away. */
  create: MessageKey;
  recent: MessageKey;
  /** The list's title where it is sorted by title. */
  byTitle: MessageKey;
  untitled: MessageKey;
  grid: boolean;
  /** How many of its templates the home shows beside the blank one, and a picture's height to its width. */
  beside: number;
  tall: number;
};

export const homeKinds: HomeKind[] = ["document", "spreadsheets", "presentation", "hwp"];

export const kindInfo: Record<HomeKind, KindInfo> = {
  document: {
    mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"],
    engine: "docx", pack: "office", blankExt: "docx", blankType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", mark: "W",
    title: "kind.document", start: "home.start.document", blank: "home.blank.document", create: "home.create.document",
    recent: "home.recent.document", byTitle: "home.byTitle.document", untitled: "home.untitled.document", grid: true, beside: 6, tall: 1.294,
  },
  spreadsheets: {
    mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel"],
    engine: "xlsx", pack: "office", blankExt: "xlsx", blankType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", mark: "X",
    title: "kind.spreadsheets", start: "home.start.spreadsheets", blank: "home.blank.spreadsheets", create: "home.create.spreadsheets",
    recent: "home.recent.spreadsheets", byTitle: "home.byTitle.spreadsheets", untitled: "home.untitled.spreadsheets", grid: false, beside: 5, tall: 0.75,
  },
  presentation: {
    mimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/vnd.ms-powerpoint"],
    engine: "pptx", pack: "office", blankExt: "pptx", blankType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", mark: "P",
    title: "kind.presentation", start: "home.start.presentation", blank: "home.blank.presentation", create: "home.create.presentation",
    recent: "home.recent.presentation", byTitle: "home.byTitle.presentation", untitled: "home.untitled.presentation", grid: true, beside: 5, tall: 0.5625,
  },
  hwp: {
    mimeTypes: HANGUL_TYPES,
    engine: null, pack: "hwp", blankExt: "hwpx", blankType: "application/hwp+zip", mark: "H",
    title: "kind.hwp", start: "home.start.hwp", blank: "home.blank.hwp", create: "home.create.hwp",
    recent: "home.recent.hwp", byTitle: "home.byTitle.hwp", untitled: "home.untitled.hwp", grid: true, beside: 6, tall: 1.294,
  },
};

/** The home a file's type belongs to. */
export function homeOf(mimeType: string): HomeKind | null {
  return homeKinds.find((kind) => kindInfo[kind].mimeTypes.includes(mimeType)) ?? null;
}

/** Files of rows written as text, parted by commas or tabs: the office opens one as a new spreadsheet made of it (FromRows.tsx), the file itself left as it is. */
export const rowTypes = ["text/csv", "text/tab-separated-values"];

/** The types a kind's window to open a file lists: those its editor opens, and for spreadsheets rows written as text. */
export const openTypes = (kind: HomeKind): string[] => [...kindInfo[kind].mimeTypes, ...(kind === "spreadsheets" ? rowTypes : [])];

/** A kind's home. */
export const homeAddress = (kind: HomeKind) => `/office/${kind}`;

/** A file's editor's address. */
export function editorAddress(kind: HomeKind, id: string): string {
  return `/office/${kind}/d/${encodeURIComponent(id)}/edit`;
}

/** Where a new spreadsheet is made of a file of rows, its editor gone to once it is (FromRows.tsx). */
export const rowsAddress = (id: string) => `/office/spreadsheets/d/${encodeURIComponent(id)}/rows`;

/** Where the office opens a file, by its type; null where it doesn't. */
export function openAddress({ id, mimeType }: { id: string; mimeType: string }): string | null {
  const kind = homeOf(mimeType);
  return kind ? editorAddress(kind, id) : rowTypes.includes(mimeType) ? rowsAddress(id) : null;
}

/** A file in an outside editor (OutsideEditor.tsx). */
export const outsideAddress = (editorId: string, fileId: string) => `/office/outside/${encodeURIComponent(editorId)}/d/${encodeURIComponent(fileId)}/edit`;

const engines: Record<string, Kind> = { docx: "docx", xlsx: "xlsx", pptx: "pptx" };

/** The engine a file opens in: by its type, else its name's ending. */
export function engineOf(mimeType: string, name: string): Kind | null {
  if (mimeType.includes("wordprocessingml.document")) return "docx";
  if (mimeType.includes("spreadsheetml.sheet")) return "xlsx";
  if (mimeType.includes("presentationml.presentation")) return "pptx";
  return engines[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}
