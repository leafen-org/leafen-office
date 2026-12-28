// Files of the person's computer put in My Drive from the office — dropped on a home, or taken in the window to open a
// file —, and where one alone opens.
import { uploadChosen, type OfficeFile } from "./api";
import { openAddress } from "./kinds";

/** Puts the files in My Drive: how many, and where the office opens the one that is alone; null where it doesn't, or there are more. */
export async function putInMyDrive(files: File[]): Promise<{ count: number; only: OfficeFile | null; opens: string | null }> {
  const made: OfficeFile[] = [];
  for (const file of files) made.push(await uploadChosen(file));
  const only = made.length === 1 ? made[0] : null;
  return { count: made.length, only, opens: only && openAddress(only) };
}
