// What is done with a document's table of contents: the lines of the right button's menu over it, and of the button
// beside it (ContentsEdge.tsx).
import type { Do, Line } from "../types";

export const refresh: Do = (doing) => doing.run("references.updateToc");
const options: Line = { label: "toc.options", do: (doing) => doing.chips?.panel("contents") };
const remove: Line = { label: "toc.remove", do: (doing) => doing.run("references.removeToc") };

export const contentsLines: Line[] = [options, { label: "toc.update", do: refresh }, remove];
export const edgeLines: Line[] = [remove, options];
