import type { Ground, Tile } from "./board.ts";
import { FLIPSIDE } from "./config.ts";
import type { Kind } from "./config.ts";
import { apart } from "./hex.ts";
import type { Vec2 } from "./hex.ts";

export type Order =
  | { type: "follow" }
  | { type: "sent"; at: Vec2 }
  | { type: "guard"; at: Vec2; tile: Tile };

export interface Unit {
  id: number;
  owner: string;
  kind: Kind;
  pos: Vec2;
  /** Where it was a step ago. */
  before: Vec2;
  health: number;
  order: Order;
  /** s until its next blow, since it was last in a fight, and left of a call back. */
  wait: number;
  calm: number;
  recall: number;
  /** In its king's boat. */
  aboard: boolean;
  /** Its way to somewhere far, as last looked up. */
  way: { from: Tile; to: Tile; version: number; next: Tile | null } | null;
}

export const BEATS: Record<Kind, Kind> = {
  spearman: "cavalry",
  cavalry: "archer",
  archer: "spearman",
};

/** What a blow takes; `ground` is what the one hit stands on. */
export function damage(by: Kind, to: Kind, ground: Ground): number {
  const { blow, good, bad } = FLIPSIDE.unit;
  const cover =
    by === "archer" && to === "spearman" && ground === "woods" ? FLIPSIDE.ground.woods : 1;
  return blow * (BEATS[by] === to ? good : BEATS[to] === by ? bad : 1) * cover;
}

/** m from which it can hit another unit, standing on `ground`. */
export const reach = (kind: Kind, ground: Ground): number =>
  kind === "archer"
    ? FLIPSIDE.arrow.range + (ground === "hills" ? FLIPSIDE.ground.hills : 0)
    : FLIPSIDE.unit.reach;

/** m a second it walks on `ground`. */
export function pace(kind: Kind, ground: Ground): number {
  const { road, desert } = FLIPSIDE.ground;
  const by = ground === "desert" ? desert : ground === "road" && kind === "cavalry" ? road : 1;
  return FLIPSIDE.speed[kind] * by;
}

/** The unit it goes for: the closest in sight and on its leash, for cavalry archers first. */
export function pickFoe(
  unit: Pick<Unit, "kind" | "pos">,
  foes: ReadonlyArray<Unit>,
  anchor: Vec2,
  ground: Ground,
): Unit | null {
  const sight = Math.max(FLIPSIDE.unit.sight, reach(unit.kind, ground));
  let best: Unit | null = null;
  let far = Infinity;
  for (const foe of foes) {
    const d = apart(unit.pos, foe.pos);
    if (d > sight || apart(anchor, foe.pos) > FLIPSIDE.unit.leash) {
      continue;
    }
    const rank = d + (unit.kind === "cavalry" && foe.kind !== "archer" ? 100 : 0);
    if (rank < far) {
      best = foe;
      far = rank;
    }
  }
  return best;
}
