import type { SumoMatch } from "./match.ts";
import { angleDelta } from "./sumo.ts";
import type { Moment, Wrestler } from "./sumo.ts";

export const newDrawn = (): Moment => ({ x: 0, y: 0, height: 0, heading: 0, power: 0 });

/**
 * Puts into `out` how `w` is to be drawn now: between his last two steps. The match moves in whole
 * steps, so his real position stands still in some frames and jumps in others.
 */
export function drawnAt(match: SumoMatch, w: Wrestler, out: Moment): Moment {
  const { before } = w;
  const k = match.fraction;
  out.x = before.x + (w.pos.x - before.x) * k;
  out.y = before.y + (w.pos.y - before.y) * k;
  out.height = before.height + (w.height - before.height) * k;
  out.heading = w.heading - angleDelta(before.heading, w.heading) * (1 - k);
  out.power = before.power + (w.power - before.power) * k;
  return out;
}
