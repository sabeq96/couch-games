// Where there is floor to stand on: the round platform, less the quarter that goes late on.
import type { Vec2 } from "./sumo.ts";

/** The platform's radius, m. */
export const RADIUS = 15;

/**
 * The quarter that goes is the one to the right, by the cat: the wedge between the two lines at 45°
 * to either side of that way, meeting in the middle.
 */
export const SLICE = Math.PI / 4;
const HALF = Math.SQRT1_2;

/** Whether `p` is over the slice. */
export const inSlice = (p: Vec2): boolean => Math.abs(p.y) < p.x;

/** m from `p` to the slice; below zero inside it. */
export function sliceGap({ x, y }: Vec2): number {
  const side = Math.abs(y);
  // Behind the middle the nearest of it is the point where its two lines meet.
  return x + side <= 0 ? Math.hypot(x, side) : (side - x) * HALF;
}

/** Whether `p`, or something `reach` m round it, stands wholly on floor; `sliced` = the slice is gone. */
export const onFloor = (p: Vec2, sliced: boolean, reach = 0): boolean =>
  Math.hypot(p.x, p.y) + reach <= RADIUS && (!sliced || sliceGap(p) >= reach);

/** How far a way from `from` toward `heading` goes before it is over the slice; Infinity if never. */
export function toSlice(from: Vec2, heading: number): number {
  const dx = Math.cos(heading);
  const dy = Math.sin(heading);
  let enters = 0;
  let leaves = Infinity;
  // Inside is where both x − y and x + y are above zero.
  for (const [at, rate] of [
    [from.x - from.y, dx - dy],
    [from.x + from.y, dx + dy],
  ]) {
    if (rate > 1e-12) {
      enters = Math.max(enters, -at / rate);
    } else if (rate < -1e-12) {
      leaves = Math.min(leaves, -at / rate);
    } else if (at <= 0) {
      return Infinity;
    }
  }
  return enters < leaves - 1e-9 ? enters : Infinity;
}

/** `p`, or the nearest spot to it at least `gap` m from the slice. */
export function keepOff(p: Vec2, gap: number): Vec2 {
  const short = gap - sliceGap(p);
  if (short <= 0) {
    return p;
  }
  const side = p.y < 0 ? -1 : 1;
  if (p.x + Math.abs(p.y) <= 0) {
    const d = Math.hypot(p.x, p.y);
    return d > 0 ? { x: (p.x * gap) / d, y: (p.y * gap) / d } : { x: -gap, y: 0 };
  }
  // Straight away from the nearer of its two lines.
  return { x: p.x - short * HALF, y: p.y + side * short * HALF };
}
