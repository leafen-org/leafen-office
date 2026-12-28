// The keys while an office editor opens its file, kept as every editor of the office's has them (shared-web keptKeys.js):
// over the file drawn first (firstLook.ts), its place under the page's head. Kept on the device as they come, until the
// editor has them (typedAhead.ts): a page gone before then leaves them to the file's next opening here.
import { keepKeys as keepOver, type HeldKeys, type Tell } from "@leafen/shared-web/keptKeys";
import { windowOver } from "./keysBack";
import { t } from "./i18n";
import { typedAhead } from "./typedAhead";

const over = {
  read: "main.light, main.hwp-pages, nav.sheets",
  shown: ".office-opening.seen, .office-stage > canvas",
  canvas: ".office-stage > canvas",
  apart: ".office-head, .dialog, .comments, .versions-page",
};

/** Whose keys they are, and over which file: kept on the device, and those a page of it left there taken first; and the shortcuts its editor will answer (menus/earlyKeys.ts). */
export type Own = { user: string; fileId: string; commands?: (event: KeyboardEvent) => boolean };

export const keepKeys = (stage: HTMLElement, told: Tell, own?: Own): HeldKeys =>
  keepOver(stage, told, { over, label: t("editor.typedAhead"), windowOver, commands: own?.commands, ahead: own?.user && own.fileId ? typedAhead(own.user, own.fileId, stage) : null });
