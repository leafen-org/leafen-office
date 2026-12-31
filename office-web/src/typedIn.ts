// What is typed in a document or a presentation, on this device from the key it was typed by (typedLooks.ts), by the kind
// of its engine: a workbook's cells are kept as they are entered (enteredCells.ts).
import type { EngineControl, Kind } from "./engine";
import { typedInDocument } from "./typedInDocument";
import { typedOnSlide } from "./typedOnSlide";
import { typedLooks, type TypedLooks } from "./typedLooks";

const texts = { docx: typedInDocument, pptx: typedOnSlide };

export type TypedIn = Omit<TypedLooks, "again" | "watch"> & { again: (control: EngineControl) => Promise<void>; watch: (control: EngineControl) => Promise<void> };

export function keepTyped(kind: Kind, user: string, file: () => string, clean: () => boolean): TypedIn | undefined {
  if (!(kind in texts)) return undefined;
  const looks = typedLooks(user, file, clean), of = texts[kind as keyof typeof texts];
  // Asked past what the page does itself with what it asks.
  return { ...looks, again: (control) => looks.again(of(control.under)) };
}
