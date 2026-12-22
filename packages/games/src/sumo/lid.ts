import { RADIUS, SLICE, onFloor } from "./floor.ts";
import type { Vec2 } from "./sumo.ts";

/**
 * The lid stands `inset` m inside the edge, first after `first` s of fight and `again` s after a
 * tilt. A strike warns for `warn` s, then the platform is down for `tip` s: everyone drifts at
 * `slide` m/s, building up over `ramp` s.
 */
export const LID = {
  radius: 0.9,
  inset: 1.1,
  first: 10,
  again: 15,
  warn: 2.5,
  tip: 5,
  ramp: 0.5,
  slide: 2.5,
};

export interface Tilt {
  /** Which way is down, rad. */
  dir: number;
  /** s of warning left. */
  warn: number;
  /** s of sliding left. */
  left: number;
  /** Who struck the lid. */
  by: string;
}

/** Something a new lid must keep clear of. */
interface Taken {
  pos: Vec2;
  radius: number;
}

export class Lid {
  /** Where it stands; null while there is none. */
  pos: Vec2 | null = null;
  tilt: Tilt | null = null;
  /** s until the next one. */
  private wait = LID.first;

  step(
    dt: number,
    sliced: boolean,
    random: () => number,
    taken: ReadonlyArray<Taken> = [],
  ): Array<"up" | "tip" | "level"> {
    const tilt = this.tilt;
    if (tilt) {
      if (tilt.warn > 0) {
        tilt.warn -= dt;
        return tilt.warn <= 0 ? ["tip"] : [];
      }
      tilt.left -= dt;
      if (tilt.left > 0) {
        return [];
      }
      this.tilt = null;
      this.wait = LID.again;
      return ["level"];
    }
    if (this.pos) {
      // It goes with the slice it stood on.
      if (!onFloor(this.pos, sliced, LID.radius)) {
        this.pos = null;
        this.wait = LID.again;
      }
      return [];
    }
    this.wait -= dt;
    if (this.wait > 0) {
      return [];
    }
    this.place(sliced, random, taken);
    return ["up"];
  }

  /** `by` rolled into it: the side across from it will go down. */
  strike(by: string): void {
    const dir = Math.atan2(this.pos!.y, this.pos!.x) + Math.PI;
    this.tilt = { dir, warn: LID.warn, left: LID.tip, by };
    this.pos = null;
  }

  /** The drift this moment, m/s. */
  push(): Vec2 {
    const tilt = this.tilt;
    if (!tilt || tilt.warn > 0) {
      return { x: 0, y: 0 };
    }
    const speed = LID.slide * Math.min(1, (LID.tip - tilt.left) / LID.ramp);
    return { x: Math.cos(tilt.dir) * speed, y: Math.sin(tilt.dir) * speed };
  }

  /** Puts it away for good: the match is over. */
  stop(): void {
    this.pos = this.tilt = null;
    this.wait = Infinity;
  }

  /** Stands it somewhere on the rim, the first of a few spots that is clear. */
  private place(sliced: boolean, random: () => number, taken: ReadonlyArray<Taken>): void {
    const d = RADIUS - LID.inset;
    // rad to either side of the slice that it keeps off.
    const off = SLICE + Math.asin((LID.radius + 0.2) / d);
    const spot = (): Vec2 => {
      const r = random();
      const angle = sliced ? off + r * 2 * (Math.PI - off) : r * 2 * Math.PI;
      return { x: Math.cos(angle) * d, y: Math.sin(angle) * d };
    };
    const clear = (p: Vec2) =>
      taken.every((t) => Math.hypot(t.pos.x - p.x, t.pos.y - p.y) > t.radius + LID.radius);
    let pos = spot();
    // A crowded stretch will do after that.
    for (let i = 0; i < 8 && !clear(pos); i++) {
      pos = spot();
    }
    this.pos = pos;
  }
}
