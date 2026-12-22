/** A name tag on the screen, in pixels. (x, y) is where its bottom middle wants to be. */
export interface Tag {
  x: number;
  y: number;
  w: number;
  h: number;
  shown: boolean;
  /** How far it is moved up to make room. */
  lift: number;
  /** Where `lift` is going. */
  goal: number;
}

const GAP = 3; // px between stacked tags
const EASE = 0.05; // s

export function newTag(): Tag {
  return { x: 0, y: 0, w: 0, h: 0, shown: false, lift: 0, goal: 0 };
}

const order: Array<Tag> = [];

/**
 * Stacks tags that would cover each other: the front wrestler's stays at his head, the ones behind
 * move up. None goes above `top`.
 */
export function placeTags(tags: ReadonlyArray<Tag>, top: number, dt: number): void {
  order.length = 0;
  for (const t of tags) {
    if (t.shown) {
      order.push(t);
    } else {
      t.lift = t.goal = 0;
    }
  }
  order.sort((a, b) => b.y - a.y);
  order.forEach((t, i) => {
    t.goal = 0;
    // Moving up may run into another one, so look again until nothing is in the way.
    for (let moved = true; moved;) {
      moved = false;
      for (let k = 0; k < i; k++) {
        const o = order[k];
        const beside = Math.abs(t.x - o.x) >= (t.w + o.w) / 2 + GAP;
        const low = o.y - o.goal;
        const mine = t.y - t.goal;
        if (!beside && mine > low - o.h - GAP + 0.01 && mine - t.h < low + GAP) {
          t.goal = t.y - (low - o.h - GAP);
          moved = true;
        }
      }
    }
  });
  for (const t of order) {
    t.goal = Math.min(t.goal, t.y - t.h - top);
    t.lift += (t.goal - t.lift) * (1 - Math.exp(-dt / EASE));
  }
}
