import { describe, expect, it } from "vite-plus/test";
import { TIN, Tins, ANCHOVY } from "./tins.ts";
import { onFloor } from "./floor.ts";
import { SUMO, newWrestler, setMode } from "./sumo.ts";

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

function at(id: string, x: number, y: number) {
  return Object.assign(newWrestler(id), { pos: { x, y } });
}

function filled(taken: Array<{ pos: { x: number; y: number } }> = []) {
  const tins = new Tins();
  tins.step(TIN.first + 0.01, false, taken, seeded(5));
  return tins;
}

/** One anchovy thrown from the middle at whoever stands 6 m to the right. */
function thrown() {
  const tins = filled();
  const tin = tins.tins[0];
  tin.pos = { x: 0, y: 0 };
  const target = at("b", 6, 0);
  tins.open(tin, "a", [at("a", -2, 0), target], () => 0);
  return { tins, target };
}

/** Flies for a second; returns everyone hit. */
function fly(tins: Tins, standing: Array<ReturnType<typeof at>>) {
  return Array.from({ length: 120 }, () => tins.fly(SUMO.step, standing)).flat();
}

describe("tins", () => {
  it("are two at most, inside the edge and clear of what is taken", () => {
    const taken = [{ pos: { x: 0, y: 0 } }, { pos: { x: 6, y: 6 } }];
    const tins = filled(taken);
    tins.step(100, false, taken, seeded(6));
    expect(tins.tins).toHaveLength(TIN.max);
    for (const { pos } of tins.tins) {
      expect(Math.hypot(pos.x, pos.y)).toBeLessThanOrEqual(15 - TIN.margin);
      for (const t of taken) {
        expect(Math.hypot(pos.x - t.pos.x, pos.y - t.pos.y)).toBeGreaterThan(TIN.clear);
      }
    }
  });

  it("fire at another wrestler, never the roller", () => {
    const { tins } = thrown();
    expect(tins.anchovies).toHaveLength(1);
    expect(tins.anchovies[0].vel).toEqual({ x: ANCHOVY.speed, y: 0 });
  });

  it("hit whoever the anchovy reaches, once", () => {
    const { tins, target } = thrown();
    expect(fly(tins, [target]).map((h) => h.hit)).toEqual([target]);
    expect(tins.anchovies).toEqual([]);
  });

  it("miss one who stepped out of the way, and lose the anchovy off the edge", () => {
    const { tins, target } = thrown();
    target.pos = { x: 6, y: 4 };
    expect(fly(tins, [target])).toEqual([]);
    for (let i = 0; i < 120; i++) {
      tins.fly(SUMO.step, [target]);
    }
    expect(tins.anchovies).toEqual([]);
  });

  it("fire nothing when nobody else can be hit", () => {
    const tins = filled();
    const gone = at("b", 3, 0);
    setMode(gone, "out");
    const [tin] = tins.tins;
    expect(tins.open(tin, "a", [at("a", 0, 0), gone], () => 0)).toBeNull();
    expect(tins.tins).not.toContain(tin);
  });

  it("put up another a while after one is used", () => {
    const { tins } = thrown();
    const count = tins.tins.length;
    tins.step(TIN.again - 0.1, false, [], seeded(7));
    expect(tins.tins).toHaveLength(count);
    tins.step(0.2, false, [], seeded(7));
    expect(tins.tins).toHaveLength(count + 1);
  });

  it("lose a tin on the slice, and put none there", () => {
    const tins = filled();
    tins.tins[0].pos = { x: 8, y: 0 };
    tins.step(0.1, true, [], seeded(8));
    tins.step(100, true, [], seeded(9));
    expect(tins.tins.length).toBeGreaterThan(0);
    expect(tins.tins.every((b) => onFloor(b.pos, true, TIN.margin))).toBe(true);
  });
});
