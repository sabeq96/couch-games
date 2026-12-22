import { SUMO, angleDelta, radiusOf } from "./sumo.ts";
import type { Wrestler } from "./sumo.ts";

/** Who `by`'s slap lands on: whoever stands close in front. */
export function slapTargets(by: Wrestler, standing: ReadonlyArray<Wrestler>): Array<Wrestler> {
  const { reach, angle } = SUMO.slap;
  return standing.filter((w) => {
    if (w === by || w.mode === "out") {
      return false;
    }
    const dx = w.pos.x - by.pos.x;
    const dy = w.pos.y - by.pos.y;
    return (
      Math.hypot(dx, dy) <= radiusOf(by) + reach + radiusOf(w) &&
      Math.abs(angleDelta(by.heading, Math.atan2(dy, dx))) <= angle
    );
  });
}
