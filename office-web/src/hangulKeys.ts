// The keys pressed while a Hangul file's studio comes: which shortcuts it will answer, and its taking them all once it has
// the file (shared-web hangulAhead.js).
import { blankHangul, studioTakes } from "@leafen/shared-web/hangulAhead";
import type { HeldKeys, Kept, Pressed, Taken } from "@leafen/shared-web/keptKeys";
import { inPageField } from "@leafen/shared-web/pageField";
import type { Studio } from "./hangul";
import { keysToDocument } from "./keysBack";
import { earlyKeys, keysBy } from "./menus/earlyKeys";
import { hangulMenus } from "./menus/hangul";
import { typedAhead } from "./typedAhead";

/** Whether the Hangul editor will answer a shortcut pressed before it is there: its menus list the studio's own, those of both formats. */
export const answered = earlyKeys(keysBy(() => hangulMenus({ korean: true, hwpx: true })));

type Takes = (kept: Pressed[], rests: () => Promise<void>) => Promise<Taken>;

/**
 * What was typed goes from what is kept to the studio a piece at a time, and the studio takes a moment to find where each
 * goes: a page left in that moment had it in neither. It is kept on this device by itself till the studio says it is in
 * the file, or tells the file with it in (hangulLeaves.ts), whichever is heard first: kept on after that, it would go in
 * twice. One that found no place is kept till it waits for one again (keptKeys.js). All of it is the `person`'s.
 */
const keptInHand = (studio: HTMLIFrameElement, stage: HTMLElement, person: { user: string; fileId: string }, takes: Takes): Takes => async (kept, rests) => {
  const ahead = typedAhead(person.user, person.fileId, stage, true);
  // What is on its way to the studio now, and what found no place there.
  let pieces: Kept[] = [], placeless: Kept[] = [];
  const isPlace = (one: Kept) => typeof one === "object" && "place" in one;
  const taken = (now: Pressed[]) => {
    const lasting = now.filter((one): one is Kept => typeof one === "string" || !("command" in one));
    // Another place is gone to: what was still on its way to the one before it never found that.
    if (lasting.some(isPlace)) (placeless = [...placeless, ...pieces]), (pieces = []);
    if (lasting.length) ahead.keep([...placeless, ...(pieces = [...pieces, ...lasting])]);
    return now;
  };
  const heard = ({ source, data }: MessageEvent<{ leafenStudio?: string; leafenLeaves?: string; done?: boolean } | null>) => {
    if (source !== studio.contentWindow || !pieces.length) return;
    // Nothing but this is put in the file while the keys are kept here.
    if ((data?.leafenStudio === "written" && data.done) || data?.leafenLeaves === "left") ahead.keep([...placeless, ...(pieces = [])]);
  };
  window.addEventListener("message", heard);
  try {
    return await takes(new Proxy(kept, {
      get: (all, at) => at === "shift" ? () => (all.length ? taken([all.shift()!])[0] : undefined)
        : at === "splice" ? (from: number, many: number) => taken(all.splice(from, many)) : (Reflect.get(all, at) as unknown),
    }), rests);
  } finally {
    window.removeEventListener("message", heard);
    ahead.done();
  }
};

/**
 * Has the studio take the keys, and what was pressed and typed over the `pages` drawn meanwhile, the page's menus there by
 * then (`stands`): not from a field of the page's the person writes in, nor from what they typed that waits for its place.
 * `person`: whose what they typed is, and of which file, where it may be kept on this device.
 */
export async function studioHasKeys(studio: Studio, pages: HTMLElement | null, keys: HeldKeys | null, person: { user: string; fileId: string } | null,
  drawn: Promise<unknown>, stands: () => Promise<void>): Promise<void> {
  if (pages) {
    const takes = studioTakes(studio.element, pages, () => blankHangul(studio), stands), stage = pages.closest<HTMLElement>(".office-stage");
    await keys?.hand(stage && person ? keptInHand(studio.element, stage, person, takes) : takes, drawn);
  }
  await stands();
  if (!inPageField(studio.element) && !keys?.waits()) keysToDocument();
}
