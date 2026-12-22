import { describe, expect, it } from "vite-plus/test";
import { SETTINGS } from "./conditions.ts";
import type { DecorKind } from "./decor.ts";
import { FOOTPRINT, TREE_KINDS, decorFor, nearGorge } from "./decor.ts";
import { FENCE, locate } from "./track.ts";

const LANDMARKS: Record<(typeof SETTINGS)[number], Array<DecorKind>> = {
  meadow: [
    "balloon",
    "windmill",
    "stones",
    "church",
    "house",
    "barn",
    "haystack",
    "bush",
    "flowers",
    "rock",
  ],
  desert: ["balloon", "pyramid", "obelisk", "adobe", "mesa", "cactus", "palm", "scrub", "boulder"],
  snow: ["ice", "cabin", "snowman", "snowpine", "snowrock"],
  city: ["statue", "fountain", "tower", "shop", "car", "round", "bush", "flowers"],
};

const EVERYWHERE: Array<DecorKind> = ["tyres", "chevronL", "chevronR", "flag", "fans", "stall"];

describe.each(SETTINGS)("%s scenery", (setting) => {
  const decor = decorFor(setting);
  const count = (kind: DecorKind) => decor.filter((d) => d.kind === kind).length;

  it("stays outside the fence by its own size, and trees out of the chase camera's way", () => {
    for (const d of decor) {
      const { along, lateral } = locate(d.pos);
      const clear = Math.abs(lateral);
      expect(nearGorge(along, lateral, (FOOTPRINT[d.kind] ?? 0) * d.scale), d.kind).toBe(false);
      if (d.kind === "grandstand") {
        expect(clear).toBeGreaterThanOrEqual(FENCE.offset + 5);
      } else if (d.kind !== "gantry") {
        const radius = (FOOTPRINT[d.kind] ?? 0) * d.scale;
        expect(clear, d.kind).toBeGreaterThanOrEqual(FENCE.offset + 2 + radius);
      }
      if (TREE_KINDS.includes(d.kind)) {
        expect(clear).toBeGreaterThanOrEqual(FENCE.offset + 6);
      }
      expect(d.tint).toBeGreaterThanOrEqual(0);
      expect(d.tint).toBeLessThanOrEqual(1);
    }
  });

  it("has its landmarks, one start gantry and one grandstand", () => {
    expect(count("gantry")).toBe(1);
    expect(count("grandstand")).toBe(1);
    for (const kind of [...EVERYWHERE, ...LANDMARKS[setting]]) {
      expect(count(kind), kind).toBeGreaterThan(0);
    }
  });

  it("fills the world without flooding it", () => {
    expect(decor.length).toBeGreaterThan(900);
    expect(decor.length).toBeLessThan(2000);
  });
});

it("the city has at least 35 tower blocks", () => {
  expect(decorFor("city").filter((d) => d.kind === "tower").length).toBeGreaterThanOrEqual(35);
});
