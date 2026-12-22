// Where things are drawn under the pizza. Only the looks: the rules know the pizza alone.

/** The pizza is this thick, m; its top is where everyone stands. */
export const THICK = 1.8;
export const STONE = { radius: 18, top: -THICK, bottom: -THICK - 1 };
export const TABLE = { radius: 24, top: STONE.bottom };
/** The height of the grass round the table. */
export const LAWN = -12;

/** The height at which something that fell off the pizza comes to rest; over the lawn, never. */
export function landing(x: number, z: number): number {
  const d = Math.hypot(x, z);
  if (d < STONE.radius) {
    return STONE.top;
  }
  return d < TABLE.radius ? TABLE.top : -Infinity;
}
