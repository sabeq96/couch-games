import type { ItemKind } from "./kart.ts";
import { ITEM } from "./config.ts";

export { ITEM };

const KINDS: ReadonlyArray<ItemKind> = ["banana", "bomb", "shield", "speed", "rocket"];

/** Rolls a box item: every kind is equally likely. */
export function rollItem(random: () => number): ItemKind {
  return KINDS[Math.floor(random() * KINDS.length)];
}
