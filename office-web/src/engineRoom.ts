// How the page's commands wait their turn at an engine. An engine has no more than 64 calls waiting for an answer at
// once and turns away one made past them ("… is busy: 64 calls are already waiting for an answer"), which whoever reads
// a refusal as nothing there — a quiet catch, a group of commands sent together (engineCalls.ts) while another group
// waits — took for an empty answer: a chip, a mark or a cell left out with nothing said. The page's calls wait here
// instead: no more than `room` of them at once, sent in the order they were made, each as one before it answers; and
// one the engine still turns away, its other callers having filled it meanwhile, is sent again after a frame, before
// any made after it.
//
// Calls that must be done in one frame — a workbook opened beside the person's and theirs brought in front again
// (menus/carriedCells.ts) — wait till there is room for them all: parted, what came between would be done to whatever
// they had left in front, and the person's keys would go there.
import { drawn, type Call, type Control } from "./engineCalls";

/** Of the 64 an engine takes, the page's: the rest is for what the editor's package asks of it itself. */
export const room = 56;
/** How long a call is sent again while the engine is busy: as long as the engine waits for an answer to one of its own. */
const busyFor = 30_000;

const busy = (error: unknown) => error instanceof Error && error.message.includes("calls are already waiting for an answer");

type Waiting = { order: number; since: number; size: number; send: () => void };
export type Answer = { value?: unknown; failed?: true };
export type Room = Control & {
  /** Sends calls all together, in the frame there is room for them all; each is answered or failed on its own. */
  whole: (calls: Call[]) => Promise<Answer[]>;
};

/** An engine's `execute` whose calls wait their turn, as above. */
export function waitingRoom(execute: Control["execute"]): Room {
  // Sent and not answered yet; how many were made; and whether the engine turned one away this frame.
  let out = 0;
  let made = 0;
  let held = false;
  const line: Waiting[] = [];
  const next = () => {
    while (!held && line.length && (!out || out + line[0].size <= room)) line.shift()!.send();
  };
  const again = (one: Waiting) => {
    const at = line.findIndex(({ order }) => order > one.order);
    line.splice(at < 0 ? line.length : at, 0, one);
    if (held) return;
    held = true;
    void drawn().then(() => ((held = false), next()));
  };
  const waiting = (command: string, parameters: object | undefined, resolve: (answer: unknown) => void, reject: (error: unknown) => void): Waiting => {
    const one: Waiting = { order: made++, since: 0, size: 1, send: () => {
      out++;
      one.since ||= Date.now();
      const answered = (error: unknown, answer?: unknown) => {
        out--;
        if (error === undefined) resolve(answer);
        else if (busy(error) && Date.now() - one.since < busyFor) again(one);
        else reject(error);
        next();
      };
      try {
        execute(command, parameters).then((answer) => answered(undefined, answer), (error: unknown) => answered(error ?? new Error(String(error))));
      } catch (error) {
        answered(error ?? new Error(String(error)));
      }
    } };
    return one;
  };
  return {
    execute: (command, parameters) => new Promise((resolve, reject) => {
      line.push(waiting(command, parameters, resolve, reject));
      next();
    }),
    whole: (calls) => {
      const all: Waiting[] = [];
      const answers = calls.map(([command, parameters]) => new Promise<Answer>((resolve) => {
        all.push(waiting(command, parameters ?? {}, (value) => resolve({ value }), () => resolve({ failed: true })));
      }));
      line.push({ order: all[0].order, since: 0, size: all.length, send: () => all.forEach(({ send }) => send()) });
      next();
      return Promise.all(answers);
    },
  };
}
