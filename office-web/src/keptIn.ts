// A file its person edits here and may not take — an organization's rule keeps
// everyone from downloading, copying or printing it, its owner too, or its
// owner those who may change it (leafenEditsUntaken): what the editor makes of
// it goes nowhere. The menus
// grey what would (menus/common.ts); whatever else asks, as a command found by
// the menus' search, comes to the two ways out, a download and a print, which
// ask here. What is copied in it is pasted in it alone (shared-web
// keptClipboard.js).
import "@leafen/shared-web/keptClipboard.js";
import type { KeptCopy } from "@leafen/shared-web/keptClipboard.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "@leafen/shared-web/copyText";
import type { FateFacts } from "./fileFate";
import { heldHere } from "./heldHere";
import type { MessageKey } from "./i18n";
import { usePrintHeld } from "./printHeld";
import { onlySeen, type DriveFacts } from "./wopi";

let refuse: (() => void) | null = null;

/** Whether the page's file is kept in the editor; where it is, that is said. */
export function keptIn(): boolean {
  refuse?.();
  return refuse !== null;
}

/** Copies an address the person gives others, which goes out of a kept file's page too: whether it was copied. */
export function copyAddress(address: string): Promise<boolean> {
  leafenClipboard.out(address);
  return copyText(address);
}

/** Lets the words chosen go out as they are copied: of the file's name, which isn't of what it says. */
export function letOut({ target }: { target: EventTarget }): void {
  leafenClipboard.out(target instanceof HTMLInputElement ? target.value.slice(target.selectionStart ?? 0, target.selectionEnd ?? 0) : String(document.getSelection() ?? ""));
}

/** Who is told of what is copied on the page while it is kept there. */
const told = new Set<(copy: KeptCopy) => void>();
leafenClipboard.told = (copy) => told.forEach((tell) => tell(copy));
export const tellCopies = (tell: (copy: KeptCopy) => void): (() => void) => (told.add(tell), () => void told.delete(tell));
/** Who tells the person that a copy stays here. */
let stays: (() => void) | null = null;
/** What a frame of the page's, an editor's, keeps now: the page keeps it with it. */
export const keptInFrame = (copy: KeptCopy): void => (leafenClipboard.hold(copy), stays?.());

/**
 * The facts a file was opened with, but for whether it may be taken: its owner or a rule may keep it in its page, or let
 * go of it, with it open, and `heard` hears the file at each change of it. One opened as pictures of its pages (onlySeen)
 * and let go of since is to be opened again, as itself: `openings` counts those, for what opens it to begin anew.
 */
export function useKeptSince(opened: DriveFacts | null): { facts: DriveFacts | null; heard: (file: FateFacts) => void; openings: number } {
  const [kept, setKept] = useState<boolean | null>(null);
  const [openings, setOpenings] = useState(0);
  // The opening whose pictures show, till it is begun anew.
  const seen = useRef<DriveFacts | null>(null);
  useEffect(() => void (seen.current = opened && onlySeen(opened) ? opened : null), [opened]);
  const heard = useCallback((file: FateFacts) => {
    const now = file.capabilities?.canDownload === false;
    setKept(now);
    if (now || !seen.current) return;
    seen.current = null;
    setOpenings((times) => times + 1);
  }, []);
  const facts = useMemo(() => (opened && kept !== null && kept !== (opened.capabilities?.canDownload === false)
    ? { ...opened, capabilities: { ...opened.capabilities, canDownload: !kept } } : opened), [opened, kept]);
  return { facts, heard, openings };
}

/**
 * While `kept`, what is copied on the page is pasted on it alone, which `said` tells the person at the first copy: they
 * would find nothing where they paste it. No more after that, as they may go on copying from one place in it to another.
 */
export function useCopiesKept(kept: boolean, said: () => void): void {
  useEffect(() => {
    if (!kept) return;
    stays = () => ((stays = null), said());
    const deaf = tellCopies(() => stays?.());
    leafenClipboard.keep(true);
    return () => {
      leafenClipboard.keep(false);
      deaf();
      stays = null;
    };
  }, [kept, said]);
}

/** While `kept`, nothing the page makes of its file is downloaded or printed, nor copied out of it: `say` tells the person so as they try. */
export function useKeptIn(kept: boolean, say: (why: MessageKey) => void): void {
  usePrintHeld(kept);
  useCopiesKept(kept, useCallback(() => say("kept.copied"), [say]));
  useEffect(() => {
    if (!kept) return;
    refuse = () => say("refused.download");
    heldHere.now = true;
    return () => {
      refuse = null;
      heldHere.now = false;
    };
  }, [kept, say]);
}
