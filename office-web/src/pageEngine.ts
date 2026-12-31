// The engine as the page asks it, the one way every menu, window and pane does: its calls wait their turn rather than
// be turned away (engineRoom.ts), a protected sheet refuses what Excel's would (protectedSheet.ts), what was said on a
// cell stays under what is said there next (cellComments.ts), a sheet's row is as tall as a title merged along it
// (mergedRows.ts), a note or a box put in a document leaves the words chosen
// (besideWords.ts), a row or a column put in its table looks as the one beside it (newCells.ts), its table of contents
// keeps its title (contentsKept.ts), what the page does as one thing is one undo (oneUndo.ts), a document's fields are
// drawn in fonts with their letters (fieldLetters.ts), a look turned on in a presentation is that of the letters written
// next (nextLetters.ts), and its pictures keep their proportions (slidePictures.ts).
import { besideWords } from "./besideWords";
import { keepingComments } from "./cellComments";
import { contentsKept } from "./contentsKept";
import type { Call, Control, Still } from "./engineCalls";
import type { Kind } from "./engine";
import { waitingRoom, type Room } from "./engineRoom";
import { drawFields, watchTyped, writesFields, type FieldFonts } from "./fieldLetters";
import { mergedRows } from "./mergedRows";
import { newCells } from "./newCells";
import { nextLetters } from "./nextLetters";
import { oneUndo, type OneUndo } from "./oneUndo";
import { guarded, type Guarded } from "./protectedSheet";
import { slidePictures } from "./slidePictures";

/** What is being typed in a presentation, as its package counts it (typed-together.js), told of the commands that finish it. */
type Typing = { looks: (calls: Call[]) => void };

export type Hears = (command: string, parameters: object) => ((answer: Promise<unknown>) => void) | undefined;
export type PageEngine<Raw extends Control = Control> = Raw & OneUndo & Pick<Guarded, "takes"> & {
  /** The engine under what a protected sheet refuses: for commands sent together that must be done in one frame, none of them waiting for that answer. */
  under: Room;
  /** What it told last of its window, and of what is open and chosen in it: a menu opens by it before it is told anew. */
  last: { window?: unknown; document?: unknown };
  /** The word processor's own, from its package (view-kept.js), none of an earlier one's. */
  still?: Still;
  /**
   * Has `hears` told of each command right before the engine is, whoever on the page sends it: what it asks the engine then is
   * answered as it was before the command. What it answers is given the engine's answer to come.
   */
  sends: (hears: Hears) => void;
  /** Things of several steps its package did itself, as words dragged elsewhere (one-step.js), none of an earlier one's: they are undone whole by the engine's undo asked for, and not by its own keys. */
  steps?: { holds: () => boolean };
  /** Has what is typed after a document's field in its text's own font, and a presentation's next letters in the look turned on for them, which `turned` is told of; answers how to stop. */
  typed: (turned?: () => void) => (() => void) | undefined;
};

/** What of the engine is asked for here besides its commands, where its package has it. */
type Asked = Control & { uiInspect?: () => Promise<unknown>; steps?: { holds: () => boolean }; notesIn?: () => Promise<boolean>; typing?: Typing };

/** The engine asked so. `chosen` is told each font a spreadsheet's cells are set in, whose faces its engine is then handed (engine.ts `fonts`). */
export function pageEngine<Raw extends Asked>(engine: Raw, kind: Kind, fields: Promise<FieldFonts | null> | null = null,
  chosen: (font: string) => void = () => undefined): PageEngine<Raw> {
  let hears: Hears | null = null;
  const under = waitingRoom((command, parameters) => {
    if (command === "home.fontName") chosen((parameters as { name: string }).name);
    const told = hears?.(command, parameters ?? {}), answer = engine.execute(command, parameters);
    told?.(answer);
    return answer;
  });
  const next = kind === "pptx" ? nextLetters(under, () => engine.uiInspect?.() ?? Promise.resolve(null), (calls) => engine.typing?.looks(calls)) : null;
  const pictures = next && slidePictures(next);
  const raw: Raw = Object.assign(Object.create(engine) as Raw, { execute: (pictures ?? under).execute });
  const undone = oneUndo(raw, kind), rows = mergedRows();
  // Fields written by commands sent together are drawn once, after the last of them; a copy has them in their own fonts.
  let written = 0;
  const drawn = (control: Control, thing: () => Control): Control => (!fields ? control : { execute: async (command, parameters) => {
    if (command === "edit.copy") {
      const [copied, fonts] = [(await control.execute(command, parameters)) as { html?: string } | null, await fields];
      return copied?.html && fonts ? { ...copied, html: fonts.pageInOwnFonts(copied.html) } : copied;
    }
    if (!writesFields(command, parameters)) return control.execute(command, parameters);
    const mine = ++written, of = thing(), answer = await of.execute(command, parameters), fonts = await fields;
    if (fonts && mine === written) await drawFields(of, command, fonts, parameters).catch(() => undefined);
    return answer;
  } });
  const over = (control: Control, thing: () => Control): Guarded => (kind === "xlsx" ? guarded(keepingComments(rows.over(control, thing), under), raw)
    : { execute: (kind === "docx" ? contentsKept(newCells(besideWords(control))) : control).execute, takes: async () => true });
  const { execute, takes } = over(drawn({ execute: (command, parameters) => raw.execute(command, parameters) }, () => undone.one()), () => undone.one());
  const one = (named?: string) => {
    const thing = undone.one(named);
    return over(drawn(thing, () => thing), () => thing);
  };
  const typed = (turned?: () => void) => (next ? next.watch(turned) : fields ? watchTyped({ execute, one }, fields) : undefined);
  // A look turned on and not yet written in is what was done last: an undo takes only it back, whatever the one before was.
  const step: OneUndo["step"] = async (way) => {
    if (way === "undo" && next?.lets()) return null;
    // Written in a presentation's notes a moment ago, that is what was done last.
    if (kind === "pptx") await engine.notesIn?.();
    await rows.fitted();
    return undone.step(way);
  };
  const last: PageEngine["last"] = {};
  const asked: Control["execute"] = async (command, parameters) => {
    const answer = await execute(command, parameters);
    if (command === "document.inspect") last.document = answer;
    return answer;
  };
  const uiInspect = async () => (last.window = await engine.uiInspect?.());
  return Object.assign(Object.create(engine) as Raw, {
    execute: asked, ...(engine.uiInspect && { uiInspect }), last, takes, under, one, step, sends: (heard: Hears) => void (hears = heard),
    holds: () => undone.holds() || rows.fits() || (pictures?.holds() ?? false) || (engine.steps?.holds() ?? false), typed });
}

/** The engine for one thing done (oneUndo.ts), where the control is the page's; itself where it is none of it. */
export const asOne = (control: Control, under?: string): Control => (control as Partial<OneUndo>).one?.(under) ?? control;
