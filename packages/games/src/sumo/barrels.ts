import { findSpot } from "./arena.ts";
import { radiusOf } from "./sumo.ts";
import type { Vec2, Wrestler } from "./sumo.ts";

/**
 * At most `max` barrels, first after `first` s of fight and `again` s after one is gone. A new one
 * stands `margin` m inside the edge and `clear` m from everything else.
 */
export const BARREL = { radius: 0.7, max: 2, first: 5, again: 10, clear: 2.5, margin: 1 };
export const FISH = { speed: 14, radius: 0.5, meter: 0.15 };

export interface Barrel {
  id: number;
  pos: Vec2;
}

export interface Fish {
  id: number;
  /** Who opened the barrel. */
  by: string;
  /** Whom it was thrown at. */
  target: string;
  pos: Vec2;
  vel: Vec2;
}

/** Whom a fish can be aimed at and can hit. */
const aimable = (w: Wrestler): boolean =>
  w.mode !== "out" && w.mode !== "held" && w.mode !== "thrown";

export class Barrels {
  barrels: Array<Barrel> = [];
  fish: Array<Fish> = [];
  /** s until each missing barrel. */
  private waits = Array.from({ length: BARREL.max }, () => BARREL.first);
  private made = 0;

  step(
    dt: number,
    radius: number,
    taken: ReadonlyArray<{ pos: Vec2 }>,
    random: () => number,
  ): void {
    const inside = radius - BARREL.margin;
    // One whose floor is gone goes with it.
    this.barrels = this.barrels.filter((b) => {
      const stands = Math.hypot(b.pos.x, b.pos.y) <= inside;
      if (!stands) {
        this.waits.push(BARREL.again);
      }
      return stands;
    });
    this.waits = this.waits.flatMap((wait) => {
      if (wait > dt) {
        return [wait - dt];
      }
      const gaps = [...taken, ...this.barrels].map((t) => ({ pos: t.pos, gap: BARREL.clear }));
      const pos = findSpot(random, inside, gaps);
      if (!pos) {
        return [0]; // no room: try again next step
      }
      this.barrels.push({ id: ++this.made, pos });
      return [];
    });
  }

  /** Bursts `barrel` and fires its fish at someone other than `by`, if there is anyone. */
  open(
    barrel: Barrel,
    by: string,
    others: ReadonlyArray<Wrestler>,
    random: () => number,
  ): Fish | null {
    this.barrels = this.barrels.filter((b) => b !== barrel);
    this.waits.push(BARREL.again);
    const targets = others.filter((w) => w.id !== by && aimable(w));
    if (targets.length === 0) {
      return null;
    }
    const { id: target, pos } = targets[Math.floor(random() * targets.length)];
    const dx = pos.x - barrel.pos.x;
    const dy = pos.y - barrel.pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const vel = { x: (dx / d) * FISH.speed, y: (dy / d) * FISH.speed };
    const fish = { id: barrel.id, by, target, pos: { ...barrel.pos }, vel };
    this.fish.push(fish);
    return fish;
  }

  /** Moves the fish straight on; returns those that reached someone, who is then gone with them. */
  fly(
    dt: number,
    standing: ReadonlyArray<Wrestler>,
    radius: number,
  ): Array<{ fish: Fish; hit: Wrestler }> {
    const hits: Array<{ fish: Fish; hit: Wrestler }> = [];
    this.fish = this.fish.filter((fish) => {
      fish.pos.x += fish.vel.x * dt;
      fish.pos.y += fish.vel.y * dt;
      const hit = standing.find(
        (w) =>
          w.id !== fish.by &&
          aimable(w) &&
          Math.hypot(w.pos.x - fish.pos.x, w.pos.y - fish.pos.y) <= FISH.radius + radiusOf(w),
      );
      if (hit) {
        hits.push({ fish, hit });
        return false;
      }
      return Math.hypot(fish.pos.x, fish.pos.y) <= radius + 2;
    });
    return hits;
  }
}
