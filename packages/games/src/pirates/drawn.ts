import type { Chest, ChestKind } from "./chests.ts";
import type { PirateMatch } from "./match.ts";
import { LAYOUTS, SEA, behindWave } from "./sea.ts";
import { PIRATES, angleDelta } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

export interface Drawn {
  x: number;
  y: number;
  heading: number;
  /** m above the water. */
  height: number;
}

/** Chests are drawn this much bigger than their models, to be told apart from the sofa. */
export const CHEST_SCALE: Record<ChestKind, number> = { small: 2.6, medium: 2.2, big: 2 };
/** m each takes up in a stack. */
const CHEST_HEIGHT: Record<ChestKind, number> = {
  small: 0.4 * CHEST_SCALE.small,
  medium: 0.6 * CHEST_SCALE.medium,
  big: 0.8 * CHEST_SCALE.big,
};
const TOP = 2.1; // m above the water where a stack begins: over the sails, which would hide it
const HOP = 4; // m a ship flies up when the whale throws it, and a chest when it scatters
const HOP_FAR = 0.12; // m a chest flies higher per m it goes

/** How high the chests of ship `id` are stacked, m; only those bigger than `above` if given. */
export function stackHeight({ chests }: PirateMatch, id: string, above?: Chest): number {
  const from = above ? chests.indexOf(above) + 1 : 0;
  return chests
    .slice(from)
    .reduce((sum, c) => sum + (c.holder === id ? CHEST_HEIGHT[c.kind] : 0), 0);
}

/** Where `chest` is to be drawn now; on top of its holder when it has one, biggest at the bottom. */
export function chestAt(match: PirateMatch, chest: Chest, out: Drawn): void {
  const holder = match.ships.find((s) => s.id === chest.holder);
  if (holder) {
    drawnAt(match, holder, out);
    out.height += TOP + stackHeight(match, holder.id, chest);
    return;
  }
  const k = 1 - chest.landing / PIRATES.land;
  out.x = chest.from.x + (chest.pos.x - chest.from.x) * k;
  out.y = chest.from.y + (chest.pos.y - chest.from.y) * k;
  out.heading = 0;
  const far = Math.hypot(chest.pos.x - chest.from.x, chest.pos.y - chest.from.y);
  out.height = TOP * (1 - k) + (HOP + HOP_FAR * far) * 4 * k * (1 - k);
}

/** The shape of the wave, m: it rises from `ahead` of its front to its `peak`, and is flat by `end`. */
export const SWELL = { crest: 1.7, ahead: 0.8, peak: 1.2, end: 7 };

const smooth = (from: number, to: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

/** How high the wave lifts what is at `at`. */
function swell({ wave }: PirateMatch, at: Vec2): number {
  if (!wave || wave.warning > 0) {
    return 0;
  }
  const behind = behindWave(wave, at);
  const { crest, ahead, peak, end } = SWELL;
  return crest * smooth(-ahead, peak, behind) * (1 - smooth(peak, end, behind));
}

/** m above the water a cork is after this share of its way. */
export const shotHeight = (flown: number): number =>
  0.36 + 1.1 * Math.sin(Math.PI * Math.min(1, flown));

/** m from `at` to the edge of the sea, going `way` along one axis. */
const edge = (at: number, way: number, half: number): number =>
  way === 0 ? Infinity : Math.max(0, (Math.sign(way) * half - at) / way);

export interface ShotEnd {
  far: number;
  ship: Ship | null;
}

/** How far (m) a cork fired by `by` at `angle` would fly as things are now, and the ship it would hit. */
export function shotEnd(match: PirateMatch, by: Ship, angle: number): ShotEnd {
  const { range, radius } = PIRATES.shot;
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  const from = { x: by.pos.x + x * PIRATES.radius, y: by.pos.y + y * PIRATES.radius };
  /** m until it meets a circle, if it does. */
  const meets = (pos: Vec2, size: number): number => {
    const along = (pos.x - from.x) * x + (pos.y - from.y) * y;
    const off = (pos.x - from.x) * y - (pos.y - from.y) * x;
    const deep = size ** 2 - off ** 2;
    return along > 0 && deep > 0 ? Math.max(0, along - Math.sqrt(deep)) : Infinity;
  };
  let far = Math.min(
    range,
    edge(from.x, x, SEA.width / 2),
    edge(from.y, y, SEA.height / 2),
    ...LAYOUTS[match.layout].islands.map((i) => meets(i.pos, i.radius + radius)),
  );
  let ship: Ship | null = null;
  for (const other of match.ships) {
    if (other !== by && other.sunk === 0 && other.air === 0) {
      const until = meets(other.pos, PIRATES.radius + radius);
      if (until < far) {
        far = until;
        ship = other;
      }
    }
  }
  return { far, ship };
}

/**
 * Puts into `out` where `ship` is to be drawn now: between its last two steps. The match moves in
 * whole steps, so its real position stands still in some frames and jumps in others.
 */
export function drawnAt(match: PirateMatch, ship: Ship, out: Drawn): void {
  const { before, pos, heading } = ship;
  const k = match.fraction;
  out.x = before.x + (pos.x - before.x) * k;
  out.y = before.y + (pos.y - before.y) * k;
  const air = ship.air > 0 ? (ship.air + (1 - k) * PIRATES.step) / PIRATES.whale.air : 0;
  out.height = Math.max(swell(match, out), HOP * 4 * air * (1 - air));
  out.heading = heading - angleDelta(before.heading, heading) * (1 - k);
}
