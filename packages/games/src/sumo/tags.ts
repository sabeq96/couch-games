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

/** Whether two tags will be closer than `GAP` once they are where they are going. */
function overlap(a: Tag, b: Tag): boolean {
  const low = a.y - a.goal;
  const other = b.y - b.goal;
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + GAP &&
    low > other - b.h - GAP + 0.01 &&
    low - a.h < other + GAP - 0.01
  );
}

/**
 * Stacks tags that would cover each other: the front wrestler's stays at his head, the ones behind
 * move up. None goes above `top`: where there is no room left, the rest moves down.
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
        if (overlap(t, o)) {
          t.goal = t.y - (o.y - o.goal - o.h - GAP);
          moved = true;
        }
      }
    }
  });
  order.sort((a, b) => a.y - a.goal - (b.y - b.goal));
  order.forEach((t, i) => {
    t.goal = Math.min(t.goal, t.y - t.h - top);
    for (let moved = true; moved;) {
      moved = false;
      for (let k = 0; k < i; k++) {
        const low = order[k].y - order[k].goal;
        if (overlap(t, order[k])) {
          t.goal = t.y - t.h - (low + GAP);
          moved = true;
        }
      }
    }
  });
  for (const t of order) {
    t.lift += (t.goal - t.lift) * (1 - Math.exp(-dt / EASE));
  }
}
