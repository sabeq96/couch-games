import { COURT } from "./court.ts";
import type { Spot } from "./court.ts";
import { knockDown } from "./player.ts";
import type { Player } from "./player.ts";
import { CRAB } from "./config.ts";

export { CRAB };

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
