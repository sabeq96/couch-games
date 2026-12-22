import type { Vec2 } from "./sumo.ts";

/**
 * The gong stands `inset` m inside the edge, first after `first` s of fight and `again` s after a
 * tilt. A strike warns for `warn` s, then the platform is down for `tip` s: everyone drifts at
 * `slide` m/s, building up over `ramp` s.
 */
export const GONG = {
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
  /** Who struck the gong. */
  by: string;
}

/** Something a new gong must keep clear of. */
interface Taken {
  pos: Vec2;
  radius: number;
}

export class Gong {
  /** Where it stands; null while there is none. */
  pos: Vec2 | null = null;
  tilt: Tilt | null = null;
  private angle = 0;
  /** s until the next one. */
  private wait = GONG.first;

  step(
    dt: number,
    radius: number,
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
      this.wait = GONG.again;
      return ["level"];
    }
    if (this.pos) {
      // The edge has fallen under it: it moves in, to a stretch that is clear.
      if (Math.abs(Math.hypot(this.pos.x, this.pos.y) - (radius - GONG.inset)) > 1e-6) {
        this.place(radius, random, taken);
      }
      return [];
    }
    this.wait -= dt;
    if (this.wait > 0) {
      return [];
    }
    this.angle = 2 * Math.PI * random();
    this.place(radius, random, taken);
    return ["up"];
  }

  /** `by` rolled into it: the side across from it will go down. */
  strike(by: string): void {
    const dir = Math.atan2(this.pos!.y, this.pos!.x) + Math.PI;
    this.tilt = { dir, warn: GONG.warn, left: GONG.tip, by };
    this.pos = null;
  }

  /** The drift this moment, m/s. */
  push(): Vec2 {
    const tilt = this.tilt;
    if (!tilt || tilt.warn > 0) {
      return { x: 0, y: 0 };
    }
    const speed = GONG.slide * Math.min(1, (GONG.tip - tilt.left) / GONG.ramp);
    return { x: Math.cos(tilt.dir) * speed, y: Math.sin(tilt.dir) * speed };
  }

  /** Puts it away for good: the match is over. */
  stop(): void {
    this.pos = this.tilt = null;
    this.wait = Infinity;
  }

  /** Stands it at its angle, or the next of a few others, whichever is clear first. */
  private place(radius: number, random: () => number, taken: ReadonlyArray<Taken>): void {
    const clear = (p: Vec2) =>
      taken.every((t) => Math.hypot(t.pos.x - p.x, t.pos.y - p.y) > t.radius + GONG.radius);
    // A crowded stretch will do after that.
    for (let i = 0; i < 8 && !clear(this.at(radius)); i++) {
      this.angle = 2 * Math.PI * random();
    }
    this.pos = this.at(radius);
  }

  private at(radius: number): Vec2 {
    const d = radius - GONG.inset;
    return { x: Math.cos(this.angle) * d, y: Math.sin(this.angle) * d };
  }
}
