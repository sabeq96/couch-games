import { COURT } from "./court.ts";
import type { Spot } from "./court.ts";
import { knockDown } from "./player.ts";
import type { Player } from "./player.ts";

/**
 * It walks `speed` m/s along the middle of a half, `x` m from the net, and trips a player within
 * `radius` m for `trip` s; then it leaves that one alone until `immune` s after the trip. It trips
 * nobody for the first `grace` s of a rally: they stand waiting for the serve.
 */
export const CRAB = { x: 4, speed: 1.2, radius: 0.6, trip: 0.8, immune: 2, grace: 2.5 };

/** Its round, in order: up the left half, under the net, down the right half and back. */
const CORNERS: ReadonlyArray<Spot> = [
  { x: -CRAB.x, z: -COURT.halfWidth },
  { x: -CRAB.x, z: COURT.halfWidth },
  { x: CRAB.x, z: COURT.halfWidth },
  { x: CRAB.x, z: -COURT.halfWidth },
];

export class Crab {
  readonly pos: Spot = { ...CORNERS[0] };
  /** The corner it is walking to. */
  private next = 1;
  /** Seconds each player is still safe from it. */
  private immune = new Map<string, number>();

  /** Walks on, and trips whoever of `players` is on the sand in its way; says who. */
  step(dt: number, players: ReadonlyArray<Player>): Array<string> {
    const way = this.walk(CRAB.speed * dt);
    for (const [id, left] of this.immune) {
      this.immune.set(id, left - dt);
    }
    const tripped = players.filter(
      (p) =>
        (p.mode === "stand" || p.mode === "dive") &&
        (this.immune.get(p.id) ?? 0) <= 1e-9 &&
        Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) <= CRAB.radius,
    );
    for (const p of tripped) {
      knockDown(p, CRAB.trip, way);
      this.immune.set(p.id, CRAB.immune);
    }
    return tripped.map((p) => p.id);
  }

  /** Moves `far` m along the round; says which way it was last going. */
  private walk(far: number): Spot {
    for (;;) {
      const to = CORNERS[this.next];
      const dx = to.x - this.pos.x;
      const dz = to.z - this.pos.z;
      const rest = Math.hypot(dx, dz);
      const way = { x: dx / rest, z: dz / rest };
      if (far < rest) {
        this.pos.x += way.x * far;
        this.pos.z += way.z * far;
        return way;
      }
      Object.assign(this.pos, to);
      this.next = (this.next + 1) % CORNERS.length;
      far -= rest;
    }
  }
}
