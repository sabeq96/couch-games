import { describe, expect, it } from "vite-plus/test";
import { RINGS } from "./arena.ts";
import { stepRing } from "./stageMotion.ts";
import { SUMO } from "./sumo.ts";

const { dropAt, warning } = SUMO.platform;

describe("the falling section", () => {
  it("heats up through the warning", () => {
    const look = { crack: 0, fall: 0 };
    stepRing(look, 0, { radius: RINGS[0], cracking: 0, time: dropAt - warning / 2 }, 0.1);
    expect(look.crack).toBeCloseTo(0.5);
  });

  it("falls once the platform is smaller than it", () => {
    const look = { crack: 0.9, fall: 0 };
    stepRing(look, 0, { radius: RINGS[1], cracking: null, time: dropAt }, 0.1);
    expect(look).toEqual({ crack: 1, fall: 0.1 });
  });
});
