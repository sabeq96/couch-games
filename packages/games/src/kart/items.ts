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
const FRONT = [35, 35, 20, 10, 0];
const BACK = [5, 5, 15, 40, 35];

/** Rolls a box item; rank 0 = first of `count` karts. Back markers get better items. */
export function rollItem(rank: number, count: number, random: () => number): ItemKind {
  const f = count > 1 ? rank / (count - 1) : 0;
  const weights = FRONT.map((w, i) => w + (BACK[i] - w) * f);
  let x = random() * weights.reduce((a, b) => a + b, 0);
  let last = 0;
  for (let i = 0; i < KINDS.length; i++) {
    if (x < weights[i]) {
      return KINDS[i];
    }
    x -= weights[i];
    last = weights[i] > 0 ? i : last;
  }
  // Rounding left x just past the total: take the last kind that could be rolled.
  return KINDS[last];
}
