import { expect, it } from "vite-plus/test";
import { scatter } from "./chests.ts";
import { LAYOUTS, LAYOUT_IDS, SEA } from "./sea.ts";
import type { Island } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import type { Vec2 } from "./ship.ts";
import { seeded } from "./testing.ts";

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

it("lands every chest where a ship can reach it, from anywhere", () => {
  const random = seeded(3);
  const x = SEA.width / 2 - PIRATES.radius;
  const y = SEA.height / 2 - PIRATES.radius;
  const beside = ({ pos, radius }: Island): Vec2 => {
    const a = random() * 7;
    const d = radius + PIRATES.radius;
    return { x: pos.x + Math.cos(a) * d, y: pos.y + Math.sin(a) * d };
  };
  let bad = 0;
  for (let i = 0; i < 1000; i++) {
    const { islands } = LAYOUTS[LAYOUT_IDS[Math.floor(i / 3) % 3]];
    const from = [
      { x: random() < 0.5 ? x : -x, y: random() < 0.5 ? y : -y },
      beside(islands[i % islands.length]),
      { x: (random() * 2 - 1) * x, y: (random() * 2 - 1) * y },
    ][i % 3];
    const spots = scatter(from, 3, islands, [], random);
    expect(spots).toHaveLength(3);
    for (const p of spots) {
      const open =
        Math.abs(p.x) <= SEA.width / 2 - 3 &&
        Math.abs(p.y) <= SEA.height / 2 - 3 &&
        islands.every((o) => apart(o.pos, p) >= o.radius + 2);
      if (!open || apart(p, from) < 7 - 1e-9 || apart(p, from) > 14 + 1e-9) {
        bad++;
      }
    }
  }
  expect(bad).toBe(0);
});

it("keeps chests too far apart to sweep up together in open sea", () => {
  for (let seed = 0; seed < 200; seed++) {
    const taken = [{ x: 9, y: 0 }];
    const spots = scatter({ x: 0, y: 0 }, 2, [], taken, seeded(seed));
    const all = [...taken, ...spots];
    all.forEach((p, i) => {
      for (const q of all.slice(i + 1)) {
        expect(apart(p, q)).toBeGreaterThanOrEqual(8);
      }
    });
  }
});
