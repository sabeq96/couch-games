// Helps a roll find what it was meant for: nobody aims a thumb to the degree.
import { angleTo, gap, isClear, offLine } from "./botSteering.ts";
import { SUMO, angleDelta } from "./sumo.ts";
import type { Vec2 } from "./sumo.ts";

/** Something worth rolling into; `vel` if it moves. */
export interface Mark {
  pos: Vec2;
  vel?: Vec2;
}

/**
 * Which way a roll from `from` at `speed` goes when let go toward `heading`: at the mark, where it
 * will be by then, that it would hit most squarely or miss by the least; straight on if none is near.
 * A roll square into a mushroom stays one: somebody may well mean to bounce.
 */
export function aimed(
  from: Vec2,
  heading: number,
  speed: number,
  marks: ReadonlyArray<Mark>,
  mushrooms: Parameters<typeof isClear>[2],
): number {
  const { angle, reach } = SUMO.assist;
  const end = { x: from.x + Math.cos(heading) * reach, y: from.y + Math.sin(heading) * reach };
  if (mushrooms.some((m) => offLine(m.pos, from, end) < m.radius)) {
    return heading;
  }
  let best = heading;
  let least = angle;
  for (const { pos, vel = { x: 0, y: 0 } } of marks) {
    const time = gap(from, pos) / speed;
    const then = { x: pos.x + vel.x * time, y: pos.y + vel.y * time };
    const way = angleTo(from, then);
    const far = gap(from, then);
    // Up close he is wide: this much off the middle of him still touches.
    const wide = Math.atan2(2 * SUMO.radius, far);
    const off = Math.abs(angleDelta(heading, way)) - wide;
    if (off < least && far < reach && isClear(from, then, mushrooms)) {
      best = way;
      least = off;
    }
  }
  return best;
}
