import type { ItemKind } from "./kart.ts";

export const ITEM = {
  boxRadius: 1.2,
  boxRespawn: 4,
  trapRadius: 0.8,
  trapBack: 2.5,
  maxTraps: 12,
  grace: 1,
  spin: 1,
  shield: 8,
  boost: 1.5,
  rocketSpeed: 40,
  rocketTurn: 3,
  rocketLife: 4,
  rocketRadius: 1,
};

const KINDS: ReadonlyArray<ItemKind> = ["banana", "bomb", "shield", "speed", "rocket"];

/** Rolls a box item: every kind is equally likely. */
export function rollItem(random: () => number): ItemKind {
  return KINDS[Math.floor(random() * KINDS.length)];
}
