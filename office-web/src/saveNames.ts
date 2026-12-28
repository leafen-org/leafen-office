// The names an editor's saves go by, as the drive keeps with the version each makes
// (leafen-drive/drive/v3/editor_save_names.go). A save may be taken and its answer lost on the way back; what is saved
// next is then over a version that is the file's newest no more, by the editor's own doing. The drive knows it by the
// names: one opening's saves are named in their order, so that a later one of it has in it what those before it wrote,
// and a save says which of other pages its content has in it too, that were never answered (`unheard`): one that closed
// before the drive had what it changed, whose content is gone on with.
import { randomUUID } from "@leafen/shared-web/browserCrypto";

/** The names of one opening's saves: the next each time, and the last. */
export function saveNames(): { next: () => string; last: () => string } {
  const opening = randomUUID();
  let nth = 0;
  return { next: () => `${opening}.${++nth}`, last: () => `${opening}.${nth}` };
}

/** As many as the drive reads: a page each. */
const most = 32;
const partsOf = (name: string): [string, number] => {
  const [, opening, nth] = /^(.+)\.(\d+)$/u.exec(name) ?? [];
  return opening ? [opening, Number(nth)] : [name, 0];
};
const openingOf = (name: string) => partsOf(name)[0];

/** Whether what a save by one name wrote has in it what one by the other did: itself, or one before it of its opening. */
export const hasIn = (name: string, other: string): boolean => openingOf(name) === openingOf(other) && partsOf(name)[1] >= partsOf(other)[1];

/**
 * The ID the copy of a save the drive doesn't take is to have there: of the first opening that wrote in it, a UUID's
 * letters. Asked for again, by that page or by the next that goes on with what it left, it is that one copy.
 */
export const copyIdOf = (name: string, unheard: readonly string[] = []): string => openingOf(unheard[0] ?? name).replaceAll("-", "");

/** The saves never answered that content has in it, with one more: the last alone of each opening, which has those before it. */
export function unheardWith(unheard: readonly string[] | undefined, name: string): string[] {
  if (!name) return [...(unheard ?? [])];
  return [...(unheard ?? []).filter((one) => openingOf(one) !== openingOf(name)), name].slice(-most);
}
