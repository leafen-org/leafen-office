// A document's table of contents made anew keeps the title it has, and one another program wrote is taken away as one
// made here is. The engine gives each it makes a title in the place of the one there, an English word where it is told
// none; and asked to take away what another program wrote, it leaves that as it is and says nothing. It is done on the
// one way the page asks its engine anything (pageEngine.ts), so that the menus, the side sheet of the table of contents
// and the menus' search have it alike.
import { aside, together, type Call, type Control } from "./engineCalls";
import { contentsOf, type Contents } from "./menus/contents/contents";
import { looksOf, suggesting, untracked } from "./newCells";

type Props = Record<string, unknown>;
type Title = { text?: string; props?: Props; runs?: { len?: number; props?: Props }[] };

/** The one there, as the engine keeps its own: what another program wrote is brought up to date first, the title over it taken in where it is one. */
async function own(control: Control): Promise<Contents | null> {
  const there = await contentsOf(control);
  if (!there || there.own) return there;
  await control.execute("references.updateToc");
  return contentsOf(control);
}

/** What is written in place of a paragraph's objects, the field itself among them. */
const object = "\uFFFC";
const bytes = (text: string) => new TextEncoder().encode(text);

/** Made anew, its title as it was and looking as it did; the engine suggests none of it but that the title look otherwise. */
async function made(control: Control, parameters: Props): Promise<unknown> {
  const there = await own(control);
  if (!there) return control.execute("references.toc", { title: "", ...parameters });
  const path = [there.held[0]];
  const { paragraph = {} } = (await control.execute("document.paragraph", { path })) as { paragraph?: Title };
  const { text = "", props = {}, runs = [] } = paragraph, title = text.replaceAll(object, "");
  const suggested = await suggesting(control);
  const answer = (await together(control, untracked(suggested, [["references.toc", { ...parameters, title: parameters.title || title }]]))).at(suggested ? 1 : 0);
  if (!title || parameters.title) return answer;
  const whole = bytes(text);
  const place = (off: number) => ({ pos: { story: "body", path, off } });
  let from = 0, at = 0;
  const looks = runs.flatMap(({ len = 0, props: look = {} }): Call[] => {
    const letters = new TextDecoder().decode(whole.slice(from, (from += len))).replaceAll(object, "");
    const [start, end] = [at, (at += bytes(letters).length)], its = looksOf(look);
    return start === end || !Object.keys(its).length ? [] : [["caret.set", place(start)], ["caret.set", { ...place(end), extend: true }], ["format.set", { props: its }]];
  });
  await aside(control, [untracked(suggested, [["caret.set", place(0)], ["para.set", { props }], ...looks])]);
  return answer;
}

export const contentsKept = (control: Control): Control => ({
  execute: async (command, parameters) => {
    if (command === "references.toc") return made(control, { ...parameters });
    if (command === "references.removeToc") await own(control);
    return control.execute(command, parameters);
  },
});
