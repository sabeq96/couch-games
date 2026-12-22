// What is under the pizza: a small stand on the kitchen counter, far below. Only the looks: the
// rules know the pizza alone.

/** The pizza is this thick, m; its top is where everyone stands. */
export const THICK = 1.8;
/** The stand's plate, narrow enough that every edge of the pizza hangs in the air. */
export const PLATE = { radius: 2.5, top: -THICK };
/** The height of the counter. */
export const COUNTER = -12;

/** The height at which something that fell off the pizza comes to rest. */
export function landing(x: number, z: number): number {
  return Math.hypot(x, z) < PLATE.radius ? PLATE.top : COUNTER;
}
