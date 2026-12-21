export type PowerUpKind = "speed" | "big" | "small" | "multiball" | "shield";
export const KINDS: Array<PowerUpKind> = ["speed", "big", "small", "multiball", "shield"];

export const POWERUP = {
  hits: 3, // how many hits an effect lasts
  speedFactor: 1.5,
  bigFactor: 1.6,
  smallFactor: 0.6,
  bonusFactor: 0.7, // multiball's second ball speed relative to the main ball
  radius: 28,
  lifetime: 8, // s an uncollected power-up stays on the court
  firstDelay: 5, // s after a serve
  minGap: 6, // s between power-ups
  maxGap: 10,
};

// Remaining hits per active effect; a missing key means inactive.
export type Effects = Partial<Record<PowerUpKind, number>>;

// Uses up one hit of an effect; returns whether it was active.
export function spendHit(effects: Effects, kind: PowerUpKind): boolean {
  const left = effects[kind];
  if (left === undefined) {
    return false;
  }
  if (left <= 1) {
    delete effects[kind];
  } else {
    effects[kind] = left - 1;
  }
  return true;
}
