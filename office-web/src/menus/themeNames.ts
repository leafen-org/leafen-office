// What a theme is called on the screen. A file keeps the name its theme has, in one language whoever reads it, and the
// screen says that name as it is (a person's own, another program's), with two kinds of its own words: a theme nobody
// has named is the default one — the engines give it their own names, and the files Leafen makes have Leafen's
// (office-editor/ui/own-names.js) —, and those Leafen offers have a word each. The engines and the file go on with
// their English names, which the menus' search finds them by as well.
import { t, type MessageKey } from "../i18n";

const words: Record<string, MessageKey> = {
  Harbor: "theme.harbor", Ember: "theme.ember", Meadow: "theme.meadow", Nocturne: "theme.nocturne", Paper: "theme.paper", "Coral Reef": "theme.coralReef",
  Slate: "theme.slate", Ocean: "theme.ocean", Orchid: "theme.orchid", Graphite: "theme.graphite",
};
/** The name a theme nobody has named has in the files made here. */
export const UNNAMED = "Leafen";
/** Whether a theme has no name but the one it was given for want of one. */
export const unnamed = (name: string): boolean => name === UNNAMED || /^(?:Word|Grid|Deck)?Craft$/u.test(name);

/** Whether two names, of a file or an engine, are one theme's. */
export const sameName = (one: string, other: string): boolean => one === other || (unnamed(one) && unnamed(other));
/** The themes the presentations' engine has to give, by its names for them. */
export const slideThemes = ["DeckCraft", "Harbor", "Ember", "Meadow", "Nocturne", "Paper", "Coral Reef", "Slate"];
/** The word of a theme offered, by its name in an engine or a file. */
export const offeredWord = (name: string): MessageKey | null => (unnamed(name) ? "theme.basic" : words[name] ?? null);
/** What a theme is called: one of those offered (`offered`) by its word, any other as its file has it. */
export const themeCalled = (name: string, offered: boolean): string => {
  const word = offered || unnamed(name) ? offeredWord(name) : null;
  return word ? t(word) : name;
};
/** What the menus' search finds themes offered by: their words, and the names their files have. */
export const themesFound = (offered: string[]): { words: MessageKey[]; names: string[] } => ({
  words: offered.map(offeredWord).filter((word) => word !== null), names: offered.filter((name) => !unnamed(name)),
});
