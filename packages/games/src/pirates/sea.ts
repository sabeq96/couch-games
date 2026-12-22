import { PIRATES } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

/** m; the middle is (0, 0). */
export const SEA = { width: 56, height: 30 };

export interface Island {
  pos: Vec2;
  radius: number;
}

export const LAYOUT_IDS = ["bath", "tropic", "arctic"] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

const island = (x: number, y: number, radius: number): Island => ({ pos: { x, y }, radius });

export const LAYOUTS: Record<LayoutId, { islands: ReadonlyArray<Island> }> = {
  bath: {
    islands: [
      island(-14, -6.5, 3),
      island(13, -7, 2.5),
      island(-10, 7.5, 2.5),
      island(15, 5.5, 3.2),
      island(-21, 3, 1.6),
      island(3, 8.5, 1.8),
    ],
  },
  tropic: {
    islands: [
      island(-9, -8, 2.4),
      island(9, 8, 2.4),
      island(-17, 4, 3.2),
      island(17, -4, 3.2),
      island(4.5, -8.6, 1.6),
      island(-4.5, 8.6, 1.6),
    ],
  },
  arctic: {
    islands: [
      island(0, -8.5, 2),
      island(-13, -5, 3.4),
      island(-14, 7, 2.2),
      island(12, 7, 3),
      island(19, -4, 2.4),
    ],
  },
};

/**
 * Sends a ship back from a wall like a ball; (nx, ny) = unit normal, away from the wall. Returns
 * whether it bounced: a slow ship only stops there.
 */
export function bounce(ship: Ship, nx: number, ny: number): boolean {
  const { keep, stun, soft } = PIRATES.island;
  const into = -(ship.vel.x * nx + ship.vel.y * ny);
  if (into <= 0) {
    return false;
  }
  if (into < soft) {
    ship.vel.x += into * nx;
    ship.vel.y += into * ny;
    return false;
  }
  ship.vel.x = (ship.vel.x + 2 * into * nx) * keep;
  ship.vel.y = (ship.vel.y + 2 * into * ny) * keep;
  const x = Math.cos(ship.heading);
  const y = Math.sin(ship.heading);
  const facing = -(x * nx + y * ny);
  // Thrown against it backwards, the bow already points away.
  if (facing > 0) {
    ship.heading = Math.atan2(y + 2 * facing * ny, x + 2 * facing * nx);
  }
  ship.stunned = Math.max(ship.stunned, stun);
  return true;
}

/** Puts a ship that is in a wall back outside it. Returns whether it bounced off one. */
export function holdOut(ship: Ship, islands: ReadonlyArray<Island>): boolean {
  const { radius } = PIRATES;
  let bounced = false;
  for (const i of islands) {
    const d = Math.hypot(ship.pos.x - i.pos.x, ship.pos.y - i.pos.y);
    if (d < i.radius + radius) {
      const nx = d > 0 ? (ship.pos.x - i.pos.x) / d : 1;
      const ny = d > 0 ? (ship.pos.y - i.pos.y) / d : 0;
      ship.pos.x = i.pos.x + nx * (i.radius + radius);
      ship.pos.y = i.pos.y + ny * (i.radius + radius);
      bounced = bounce(ship, nx, ny) || bounced;
    }
  }
  const x = SEA.width / 2 - radius;
  const y = SEA.height / 2 - radius;
  if (Math.abs(ship.pos.x) > x) {
    ship.pos.x = Math.sign(ship.pos.x) * x;
    bounced = bounce(ship, -Math.sign(ship.pos.x), 0) || bounced;
  }
  if (Math.abs(ship.pos.y) > y) {
    ship.pos.y = Math.sign(ship.pos.y) * y;
    bounced = bounce(ship, 0, -Math.sign(ship.pos.y)) || bounced;
  }
  return bounced;
}
