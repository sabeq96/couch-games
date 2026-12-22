import { describe, expect, it } from "vite-plus/test";
import { BARREL, Barrels, FISH } from "./barrels.ts";
import { SUMO, newWrestler, setMode } from "./sumo.ts";

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

function at(id: string, x: number, y: number) {
  return Object.assign(newWrestler(id), { pos: { x, y } });
}

function filled(taken: Array<{ pos: { x: number; y: number } }> = []) {
  const barrels = new Barrels();
  barrels.step(BARREL.first + 0.01, 15, taken, seeded(5));
  return barrels;
}

/** One fish thrown from the middle at whoever stands 6 m to the right. */
function thrown() {
  const barrels = filled();
  const barrel = barrels.barrels[0];
  barrel.pos = { x: 0, y: 0 };
  const target = at("b", 6, 0);
  barrels.open(barrel, "a", [at("a", -2, 0), target], () => 0);
  return { barrels, target };
}

/** Flies for a second; returns everyone hit. */
function fly(barrels: Barrels, standing: Array<ReturnType<typeof at>>) {
  return Array.from({ length: 120 }, () => barrels.fly(SUMO.step, standing, 15)).flat();
}

describe("barrels", () => {
  it("are two at most, inside the edge and clear of what is taken", () => {
    const taken = [{ pos: { x: 0, y: 0 } }, { pos: { x: 6, y: 6 } }];
    const barrels = filled(taken);
    barrels.step(100, 15, taken, seeded(6));
    expect(barrels.barrels).toHaveLength(BARREL.max);
    for (const { pos } of barrels.barrels) {
      expect(Math.hypot(pos.x, pos.y)).toBeLessThanOrEqual(15 - BARREL.margin);
      for (const t of taken) {
        expect(Math.hypot(pos.x - t.pos.x, pos.y - t.pos.y)).toBeGreaterThan(BARREL.clear);
      }
    }
  });

  it("fire at another wrestler, never the roller", () => {
    const { barrels } = thrown();
    expect(barrels.fish).toHaveLength(1);
    expect(barrels.fish[0].vel).toEqual({ x: FISH.speed, y: 0 });
  });

  it("hit whoever the fish reaches, once", () => {
    const { barrels, target } = thrown();
    expect(fly(barrels, [target]).map((h) => h.hit)).toEqual([target]);
    expect(barrels.fish).toEqual([]);
  });

  it("miss one who stepped out of the way, and lose the fish off the edge", () => {
    const { barrels, target } = thrown();
    target.pos = { x: 6, y: 4 };
    expect(fly(barrels, [target])).toEqual([]);
    for (let i = 0; i < 120; i++) {
      barrels.fly(SUMO.step, [target], 15);
    }
    expect(barrels.fish).toEqual([]);
  });

  it("fire nothing when nobody else can be hit", () => {
    const barrels = filled();
    const gone = at("b", 3, 0);
    setMode(gone, "out");
    const [barrel] = barrels.barrels;
    expect(barrels.open(barrel, "a", [at("a", 0, 0), gone], () => 0)).toBeNull();
    expect(barrels.barrels).not.toContain(barrel);
  });

  it("put up another a while after one is used", () => {
    const { barrels } = thrown();
    const count = barrels.barrels.length;
    barrels.step(BARREL.again - 0.1, 15, [], seeded(7));
    expect(barrels.barrels).toHaveLength(count);
    barrels.step(0.2, 15, [], seeded(7));
    expect(barrels.barrels).toHaveLength(count + 1);
  });

  it("lose a barrel when the edge falls under it", () => {
    const barrels = filled();
    barrels.barrels[0].pos = { x: 13, y: 0 };
    barrels.step(0.1, 11, [], seeded(8));
    expect(barrels.barrels.every((b) => Math.hypot(b.pos.x, b.pos.y) <= 10)).toBe(true);
  });
});
