// A document's pages one to a row in its editor. WordCraft left its own way
// puts as many in a row as the window takes, as Word does: two side by side
// zoomed out, or in a wide window, the first of them under the sidebar down the
// left. Asked for one to a row (view.onePagePerRow) it stands the page in the
// middle alone, or together with a column beside it, where the cards of its
// comments and suggestions stand (EditorMargin.tsx) in place of the engine's
// own. A document with any has the column from the first, comments all resolved
// too, as it is drawn before its editor comes (firstLook.ts); one that
// gets its first card has it from then on, one being written too, until the
// last of them goes; hidden cards let go of it. The column comes and goes
// along with the canvas's move that keeps the page clear of the sidebar
// (menus/pageClear.ts), so that the page goes from where it was to where it
// stops at once. A page fitted to the window has its cards' room taken off the
// canvas there.
import { drawn, together, type Call, type Control } from "./engineCalls";

/** What the engine's window shows, as far as where its pages stand goes: each in view, as left, top, width and height. */
export type Shown = {
  pages?: number[][];
  canvasRect?: number[];
  view?: { zoom?: number; fit?: string; multiPage?: boolean; singleColumn?: boolean; commentsBeside?: boolean; readMode?: boolean; showMarkup?: boolean };
};
/** How pages are to be laid out: one to a row, with room for the column of their cards beside them or alone. */
export type Row = { comments: boolean };

/** Whether the document has any card to show beside its pages now; and whether it was opened with comments all resolved, and has had none since. */
let carded = false, settled = false;
export const cardsBeside = (any: boolean): void => void ([carded, settled] = [any, settled && !any]);
/** Whether cards show beside the pages: the document has some, and the person hasn't hidden them. */
export const cardsShow = ({ view = {} }: Shown): boolean => carded && view.showMarkup !== false;

/** How the pages shown are to be laid out instead, null where they are as they should be, or where the person has them fitted to the window. */
export function rowFor(shown: Shown): Row | null {
  const { view = {} } = shown, comments = cardsShow(shown) || (settled && view.showMarkup !== false);
  if (view.fit || view.multiPage) return null;
  return view.singleColumn && Boolean(view.commentsBeside) === comments ? null : { comments };
}

const laid = ({ comments }: Row): Call => ["view.onePagePerRow", { value: true, comments }];

/** Lays the pages out so, at the size they are: a view, not a change to the file. Done once it is drawn: what the engine says of its pages before that is of neither. */
export const layRows = (control: Control, row: Row): Promise<unknown> => together(control, [laid(row)]).then(drawn, () => undefined);

/** A document just opened, at 100% as every one is, and its pages one to a row before they are seen, with none of the engine's own cards beside them. */
export async function openInRow(control: Control & { uiInspect: () => Promise<unknown> }): Promise<void> {
  const [seen, said, changes] = await Promise.all([control.uiInspect() as Promise<Shown>,
    control.execute("review.comments") as Promise<{ parent: number | null; resolved: boolean }[] | null>, control.execute("review.changes") as Promise<unknown[] | null>]);
  const { fit, zoom = 1 } = seen.view ?? {};
  const comments = Boolean(said?.length || changes?.length);
  carded = Boolean(changes?.length || said?.some(({ parent, resolved }) => parent === null && !resolved));
  settled = comments && !carded;
  const row = seen.view?.singleColumn && Boolean(seen.view.commentsBeside) === comments ? null : { comments };
  const calls: Call[] = [["review.trackingOptions", { balloons: "inline", comments: true }], ...(row ? [laid(row)] : []), ...(fit || zoom !== 1 ? [["view.zoom", { value: 100 }] as Call] : [])];
  if (calls.length) await together(control, calls).then(drawn);
}
