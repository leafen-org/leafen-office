import { sidesOf } from "@leafen/shared-web/readingSides";

const EDGE = 8;

/**
 * How far across the window a box so wide begins under what in the head opened it, from its start or, `end`, to its end:
 * whole in the window, 8 left at either side. In a window with no room for its width it is as wide as that (its own rule's max).
 */
export function underHead(opener: DOMRect, wide: number, end = false): number {
  const { start, end: ends } = sidesOf(opener);
  return Math.max(EDGE, Math.min(end ? ends - wide : start, window.innerWidth - wide - EDGE));
}
