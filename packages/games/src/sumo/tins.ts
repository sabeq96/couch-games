import { findSpot } from "./arena.ts";
import { RADIUS, onFloor } from "./floor.ts";
import { radiusOf } from "./sumo.ts";
import type { Vec2, Wrestler } from "./sumo.ts";

/**
 * At most `max` tins, first after `first` s of fight and `again` s after one is gone. A new one
 * stands `margin` m inside the edge and `clear` m from everything else.
 */
export const TIN = { radius: 0.7, max: 2, first: 5, again: 10, clear: 2.5, margin: 1 };
export const ANCHOVY = { speed: 14, radius: 0.5, meter: 0.15 };

export interface Tin {
  id: number;
  pos: Vec2;
}

export interface Anchovy {
  id: number;
  /** Who opened the tin. */
  by: string;
  /** Whom it was thrown at. */
  target: string;
  pos: Vec2;
  vel: Vec2;
}

/** Whom an anchovy can be aimed at and can hit. */
const aimable = (w: Wrestler): boolean =>
  w.mode !== "out" && w.mode !== "held" && w.mode !== "thrown";

export class Tins {
  tins: Array<Tin> = [];
  anchovies: Array<Anchovy> = [];
  /** s until each missing tin. */
  private waits = Array.from({ length: TIN.max }, () => TIN.first);
  private made = 0;

  step(
    dt: number,
    sliced: boolean,
    taken: ReadonlyArray<{ pos: Vec2 }>,
    random: () => number,
  ): void {
    const free = (pos: Vec2) => onFloor(pos, sliced, TIN.margin);
    // One whose floor is gone goes with it.
    this.tins = this.tins.filter((b) => {
      const stands = free(b.pos);
      if (!stands) {
        this.waits.push(TIN.again);
      }
      return stands;
    });
    this.waits = this.waits.flatMap((wait) => {
      if (wait > dt) {
        return [wait - dt];
      }
      const gaps = [...taken, ...this.tins].map((t) => ({ pos: t.pos, gap: TIN.clear }));
      const pos = findSpot(random, RADIUS - TIN.margin, gaps, free);
      if (!pos) {
        return [0]; // no room: try again next step
      }
      this.tins.push({ id: ++this.made, pos });
      return [];
    });
  }

  /** Bursts `tin` and fires its anchovy at someone other than `by`, if there is anyone. */
  open(
    tin: Tin,
    by: string,
    others: ReadonlyArray<Wrestler>,
    random: () => number,
  ): Anchovy | null {
    this.tins = this.tins.filter((b) => b !== tin);
    this.waits.push(TIN.again);
    const targets = others.filter((w) => w.id !== by && aimable(w));
    if (targets.length === 0) {
      return null;
    }
    const { id: target, pos } = targets[Math.floor(random() * targets.length)];
    const dx = pos.x - tin.pos.x;
    const dy = pos.y - tin.pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const vel = { x: (dx / d) * ANCHOVY.speed, y: (dy / d) * ANCHOVY.speed };
    const anchovy = { id: tin.id, by, target, pos: { ...tin.pos }, vel };
    this.anchovies.push(anchovy);
    return anchovy;
  }

  /** Moves the anchovy straight on; returns those that reached someone, who is then gone with them. */
  fly(dt: number, standing: ReadonlyArray<Wrestler>): Array<{ anchovy: Anchovy; hit: Wrestler }> {
    const hits: Array<{ anchovy: Anchovy; hit: Wrestler }> = [];
    this.anchovies = this.anchovies.filter((anchovy) => {
      anchovy.pos.x += anchovy.vel.x * dt;
      anchovy.pos.y += anchovy.vel.y * dt;
      const hit = standing.find(
        (w) =>
          w.id !== anchovy.by &&
          aimable(w) &&
          Math.hypot(w.pos.x - anchovy.pos.x, w.pos.y - anchovy.pos.y) <=
            ANCHOVY.radius + radiusOf(w),
      );
      if (hit) {
        hits.push({ anchovy, hit });
        return false;
      }
      return Math.hypot(anchovy.pos.x, anchovy.pos.y) <= RADIUS + 2;
    });
    return hits;
  }
}
