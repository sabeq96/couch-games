// Ways to roll and walk among the mushrooms: how bots get about, and how a roll is aimed.
import { RADIUS, toSlice } from "./floor.ts";
import { SUMO, angleDelta } from "./sumo.ts";
import type { Vec2 } from "./sumo.ts";

export const gap = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

export const angleTo = (from: Vec2, to: Vec2): number => Math.atan2(to.y - from.y, to.x - from.x);

/**
 * Share of the way after a bounce a bot counts on: it never comes off a mushroom quite as planned.
 */
const TRUST = 0.7;
/** m from touching a mushroom in its way at which it starts to walk round it. */
const BYPASS = 1.8;

interface Round {
  pos: Vec2;
  radius: number;
}

/** Where a roll from `from` toward `heading` first meets one of `mushrooms`, and how it leaves it. */
export function bounceAhead(
  from: Vec2,
  heading: number,
  mushrooms: ReadonlyArray<Round>,
): { mushroom: Round; touch: Vec2; way: number; heading: number } | null {
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  let first: ReturnType<typeof bounceAhead> = null;
  for (const mushroom of mushrooms) {
    const dx = mushroom.pos.x - from.x;
    const dy = mushroom.pos.y - from.y;
    const reach = mushroom.radius + SUMO.radius;
    const along = dx * ux + dy * uy;
    const inside = reach ** 2 - (dx ** 2 + dy ** 2 - along ** 2);
    if (along <= 0 || inside <= 0) {
      continue;
    }
    const way = Math.max(0, along - Math.sqrt(inside));
    if (!first || way < first.way) {
      const touch = { x: from.x + ux * way, y: from.y + uy * way };
      const normal = angleTo(mushroom.pos, touch);
      first = { mushroom, touch, way, heading: 2 * normal + Math.PI - heading };
    }
  }
  return first;
}

/**
 * How far a roll may go before it leaves the floor, bouncing off a mushroom once; `sliced` = the slice
 * counts as gone.
 */
export function roomAhead(
  from: Vec2,
  heading: number,
  sliced: boolean,
  mushrooms: ReadonlyArray<Round>,
): number {
  const along = from.x * Math.cos(heading) + from.y * Math.sin(heading);
  const inside = RADIUS ** 2 - from.x ** 2 - from.y ** 2;
  const rim = Math.sqrt(Math.max(0, along ** 2 + inside)) - along;
  const edge = sliced ? Math.min(rim, toSlice(from, heading)) : rim;
  const bounce = bounceAhead(from, heading, mushrooms);
  if (bounce && bounce.way < edge) {
    // A roll's way grows with the square of its speed, so the way after a bounce counts for what it
    // would take at the speed before it.
    const after = roomAhead(bounce.touch, bounce.heading, sliced, []);
    return bounce.way + (TRUST * after) / SUMO.mushroom.bounce ** 2;
  }
  return edge;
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

/** Whether a wrestler can roll from one point to the other without hitting a mushroom. */
export function isClear(from: Vec2, to: Vec2, mushrooms: ReadonlyArray<Round>): boolean {
  return mushrooms.every((d) => offLine(d.pos, from, to) > d.radius + SUMO.radius);
}

/** Bends `heading` round a mushroom in the way. */
export function wayRound(
  pos: Vec2,
  heading: number,
  distance: number,
  mushrooms: ReadonlyArray<Round>,
): number {
  for (const d of mushrooms) {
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

/** Headings it tries per mushroom, the longest way it takes, and how far off the target may be, m. */
const BANK = { tries: 24, reach: 11, miss: 0.6 };

/** Direction of the shortest way from `from` that bounces off a mushroom into `to`, or null. */
export function bankShot(from: Vec2, to: Vec2, mushrooms: ReadonlyArray<Round>): number | null {
  let best: number | null = null;
  let shortest = BANK.reach;
  for (const mushroom of mushrooms) {
    const middle = angleTo(from, mushroom.pos);
    // Only square into it: the aim help takes a roll that grazes it elsewhere.
    const wide = Math.asin(Math.min(1, mushroom.radius / gap(from, mushroom.pos)));
    for (let i = 0; i < BANK.tries; i++) {
      const heading = middle + wide * ((2 * i + 1) / BANK.tries - 1);
      const bounce = bounceAhead(from, heading, mushrooms);
      if (bounce?.mushroom !== mushroom) {
        continue;
      }
      const { touch, way } = bounce;
      const on = gap(touch, to);
      const end = {
        x: touch.x + Math.cos(bounce.heading) * on,
        y: touch.y + Math.sin(bounce.heading) * on,
      };
      const others = mushrooms.filter((o) => o !== mushroom);
      if (way + on < shortest && gap(end, to) < BANK.miss && isClear(touch, to, others)) {
        best = heading;
        shortest = way + on;
      }
    }
  }
  return best;
}
