import { beyond } from "./board.ts";
import type { Tile } from "./board.ts";

/**
 * The cheapest way from `from` to `to`, without `from` itself, over hexes that are `free`. `to` need
 * not be free. Null if there is none.
 */
export function findWay(
  from: Tile,
  to: Tile,
  free: (t: Tile) => boolean,
  cost: (t: Tile) => number,
): Array<Tile> | null {
  const best = new Map<Tile, { sum: number; back: Tile | null }>([[from, { sum: 0, back: null }]]);
  const todo = [from];
  while (todo.length > 0) {
    let at = 0;
    for (let i = 1; i < todo.length; i++) {
      if (best.get(todo[i])!.sum < best.get(todo[at])!.sum) {
        at = i;
      }
    }
    const [tile] = todo.splice(at, 1);
    if (tile === to) {
      break;
    }
    const { sum } = best.get(tile)!;
    for (let i = 0; i < 6; i++) {
      const n = beyond(tile, i);
      if (!n || (n !== to && !free(n))) {
        continue;
      }
      const next = sum + cost(n);
      const was = best.get(n);
      if (!was || next < was.sum - 1e-9) {
        best.set(n, { sum: next, back: tile });
        if (!todo.includes(n)) {
          todo.push(n);
        }
      }
    }
  }
  if (!best.has(to)) {
    return null;
  }
  const way: Array<Tile> = [];
  for (let t = to; t !== from; t = best.get(t)!.back!) {
    way.unshift(t);
  }
  return way;
}

export const wayCost = (roads: boolean) => (t: Tile) =>
  t.ground === "desert" ? 1.5 : roads && (t.ground === "road" || t.bridge) ? 0.7 : 1;
