import { readFileSync } from "node:fs";
import { Box3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import { MODELS } from "./models.ts";
import { PLAYER } from "./player.ts";
import { createPlayerModel } from "./playerModel.ts";

await MODELS.load(async (url) => new Uint8Array(readFileSync(url)).buffer);

describe("models", () => {
  it("reads every part", () => {
    const assets = Object.keys(MODELS.colors).filter(
      (key): key is keyof typeof MODELS.colors => key in MODELS.colors,
    );
    for (const asset of assets) {
      expect([...MODELS.get(asset).keys()]).toEqual(Object.keys(MODELS.colors[asset]));
    }
  });

  it("stands a beach player as tall as the rules have them, on the sand", () => {
    const { group } = createPlayerModel(MODELS.get("beach_player"), "#ff0000", "left");
    const box = new Box3().setFromObject(group);
    expect(box.max.y - box.min.y).toBeGreaterThan(PLAYER.height * 0.9);
    expect(box.max.y - box.min.y).toBeLessThan(PLAYER.height * 1.1);
    expect(Math.abs(box.min.y)).toBeLessThan(0.05);
  });
});
