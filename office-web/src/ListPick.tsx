// The browser's own list to pick one from, with the office's caret at its end. One in the office's outlined box is of the class "select".
import type { ComponentProps } from "react";
import { CaretDownIcon } from "@leafen/shared-web/icons";
import { ListPick as Shared } from "@leafen/shared-web/listPick";

export const ListPick = (list: ComponentProps<"select">) => <Shared {...list} mark={<CaretDownIcon size={16} />} />;
