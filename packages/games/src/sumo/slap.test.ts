import { describe, expect, it } from "vite-plus/test";
import { slapTargets } from "./slap.ts";
import { SUMO, newWrestler, setMode } from "./sumo.ts";

const reach = SUMO.radius + SUMO.slap.reach + SUMO.radius;

function at(id: string, x: number, y: number) {
  return Object.assign(newWrestler(id), { pos: { x, y } });
}

describe("slap", () => {
  it("reaches someone just in front, and nobody behind, aside or too far", () => {
    const by = at("a", 0, 0);
    const front = at("front", reach - 0.05, 0);
    const far = at("far", reach + 0.05, 0);
    const behind = at("behind", -2.5, 0);
    // Its angle goes a little past a right angle.
    const aside = at("aside", -0.8, 2.5);
    expect(slapTargets(by, [by, front, far, behind, aside])).toEqual([front]);
  });

  it("leaves the fallen alone", () => {
    const gone = at("b", 2.5, 0);
    setMode(gone, "out");
    expect(slapTargets(at("a", 0, 0), [gone])).toEqual([]);
  });
});
