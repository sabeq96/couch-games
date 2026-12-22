// How bots get about: ways to roll and walk among the drums.
import { SUMO, angleDelta } from "./sumo.ts";
import type { Vec2 } from "./sumo.ts";

export const gap = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

export const angleTo = (from: Vec2, to: Vec2): number => Math.atan2(to.y - from.y, to.x - from.x);

/**
 * Share of the way after a bounce a bot counts on: it never comes off a drum quite as planned.
 */
const TRUST = 0.7;
/** m from touching a drum in its way at which it starts to walk round it. */
const BYPASS = 1.8;

interface Round {
  pos: Vec2;
  radius: number;
}

/** Where a roll from `from` toward `heading` first meets one of `drums`, and how it leaves it. */
export function bounceAhead(
  from: Vec2,
  heading: number,
  drums: ReadonlyArray<Round>,
): { drum: Round; touch: Vec2; way: number; heading: number } | null {
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  let first: ReturnType<typeof bounceAhead> = null;
  for (const drum of drums) {
    const dx = drum.pos.x - from.x;
    const dy = drum.pos.y - from.y;
    const reach = drum.radius + SUMO.radius;
    const along = dx * ux + dy * uy;
    const inside = reach ** 2 - (dx ** 2 + dy ** 2 - along ** 2);
    if (along <= 0 || inside <= 0) {
      continue;
    }
    const way = Math.max(0, along - Math.sqrt(inside));
    if (!first || way < first.way) {
      const touch = { x: from.x + ux * way, y: from.y + uy * way };
      const normal = angleTo(drum.pos, touch);
      first = { drum, touch, way, heading: 2 * normal + Math.PI - heading };
    }
  }
  return first;
}

/** How far a roll may go before it leaves a floor of radius `floor`, bouncing off a drum once. */
export function roomAhead(
  from: Vec2,
  heading: number,
  floor: number,
  drums: ReadonlyArray<Round>,
): number {
  const bounce = bounceAhead(from, heading, drums);
  if (bounce) {
    // A roll's way grows with the square of its speed, so the way after a bounce counts for what it
    // would take at the speed before it.
    const after = roomAhead(bounce.touch, bounce.heading, floor, []);
    return bounce.way + (TRUST * after) / SUMO.drum.bounce ** 2;
  }
  const along = from.x * Math.cos(heading) + from.y * Math.sin(heading);
  const inside = floor ** 2 - from.x ** 2 - from.y ** 2;
  return Math.sqrt(Math.max(0, along ** 2 + inside)) - along;
}

/** m between a point and the line from `from` to `to`. */
export function offLine(p: Vec2, from: Vec2, to: Vec2): number {
  const length = gap(from, to) || 1;
  const dx = (to.x - from.x) / length;
  const dy = (to.y - from.y) / length;
  const along = (p.x - from.x) * dx + (p.y - from.y) * dy;
  const t = Math.max(0, Math.min(length, along));
  return Math.hypot(p.x - from.x - dx * t, p.y - from.y - dy * t);
}

/** Whether a wrestler can roll from one point to the other without hitting a drum. */
export function isClear(from: Vec2, to: Vec2, drums: ReadonlyArray<Round>): boolean {
  return drums.every((d) => offLine(d.pos, from, to) > d.radius + SUMO.radius);
}

/** Bends `heading` round a drum in the way. */
export function wayRound(
  pos: Vec2,
  heading: number,
  distance: number,
  drums: ReadonlyArray<Round>,
): number {
  for (const d of drums) {
    const to = gap(pos, d.pos);
    const off = angleDelta(heading, angleTo(pos, d.pos));
    const touch = d.radius + SUMO.radius;
    const wide = Math.asin(Math.min(1, (touch + 0.1) / to));
    if (to < touch + BYPASS && to < distance + d.radius && Math.abs(off) < wide) {
      return heading + off + (off > 0 ? -wide : wide);
    }
  }
  return heading;
}

/** Headings it tries per drum, the longest way it takes, and how far off the target may be, m. */
const BANK = { tries: 24, reach: 11, miss: 0.6 };

/** Direction of the shortest way from `from` that bounces off a drum into `to`, or null. */
export function bankShot(from: Vec2, to: Vec2, drums: ReadonlyArray<Round>): number | null {
  let best: number | null = null;
  let shortest = BANK.reach;
  for (const drum of drums) {
    const middle = angleTo(from, drum.pos);
    const wide = Math.asin(Math.min(1, (drum.radius + SUMO.radius) / gap(from, drum.pos)));
    for (let i = 0; i < BANK.tries; i++) {
      const heading = middle + wide * ((2 * i + 1) / BANK.tries - 1);
      const bounce = bounceAhead(from, heading, drums);
      if (bounce?.drum !== drum) {
        continue;
      }
      const { touch, way } = bounce;
      const on = gap(touch, to);
      const end = {
        x: touch.x + Math.cos(bounce.heading) * on,
        y: touch.y + Math.sin(bounce.heading) * on,
      };
      const others = drums.filter((o) => o !== drum);
      if (way + on < shortest && gap(end, to) < BANK.miss && isClear(touch, to, others)) {
        best = heading;
        shortest = way + on;
      }
    }
  }
  return best;
}
