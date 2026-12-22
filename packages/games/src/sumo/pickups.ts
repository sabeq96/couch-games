import type { Drum } from "./arena.ts";
import { SUMO, radiusOf } from "./sumo.ts";
import type { Vec2, Wrestler } from "./sumo.ts";

export type PickupKind = "giant" | "shockwave" | "spikes" | "ice";

export interface Pickup {
  id: number;
  kind: PickupKind;
  pos: Vec2;
}

export interface IcePatch {
  pos: Vec2;
  radius: number;
  /** Seconds until it melts. */
  left: number;
}

const KINDS: ReadonlyArray<PickupKind> = ["giant", "shockwave", "spikes", "ice"];
const TRIES = 20;

/** Rolls a pickup: every kind is equally likely. */
export function rollKind(random: () => number): PickupKind {
  return KINDS[Math.floor(random() * KINDS.length)];
}

/** A random free spot on a platform of radius `platform`, or null if there seems to be none. */
export function findSpot(
  random: () => number,
  platform: number,
  drums: ReadonlyArray<Drum>,
  wrestlers: ReadonlyArray<Wrestler>,
): Vec2 | null {
  const reach = platform - SUMO.pickup.margin;
  for (let i = 0; i < TRIES && reach > 0; i++) {
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * reach; // sqrt: even over the area
    const pos = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
    const free = (p: Vec2, gap: number) => Math.hypot(p.x - pos.x, p.y - pos.y) > gap;
    if (
      drums.every((d) => free(d.pos, d.radius + SUMO.pickup.radius)) &&
      wrestlers.every((w) => w.mode === "out" || free(w.pos, SUMO.pickup.clear))
    ) {
      return pos;
    }
  }
  return null;
}

/** The nearest wrestler touching the pickup, so nobody gains from his place in the list. */
export function takerOf(p: Pickup, wrestlers: ReadonlyArray<Wrestler>): Wrestler | null {
  let taker: Wrestler | null = null;
  let nearest = Infinity;
  for (const w of wrestlers) {
    const gap = Math.hypot(w.pos.x - p.pos.x, w.pos.y - p.pos.y) - radiusOf(w);
    if (w.mode !== "out" && gap < SUMO.pickup.radius && gap < nearest) {
      taker = w;
      nearest = gap;
    }
  }
  return taker;
}
