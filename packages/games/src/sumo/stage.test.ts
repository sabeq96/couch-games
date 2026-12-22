import { readFileSync } from "node:fs";
import { Scene } from "three";
import type { Object3D } from "three";
import { expect, it } from "vite-plus/test";
import { SumoMatch } from "./match.ts";
import { createStage } from "./stage.ts";
import { MODELS } from "./models.ts";

await MODELS.load(async (url) => new Uint8Array(readFileSync(url)).buffer);

it("takes a leftover pickup away at once when a new round starts", () => {
  const scene = new Scene();
  const match = new SumoMatch(["a", "b"], () => 0.5);
  const stage = createStage(scene, match, "sunset");
  const at = { x: 1.25, y: -2.5 };
  /** Holders shown where the pickup lies. */
  const shown = () => {
    const found: Array<Object3D> = [];
    scene.traverse((o) => {
      if (o.position.x === at.x && o.position.z === at.y && o.visible) {
        found.push(o);
      }
    });
    return found.length;
  };
  match.pickups = [{ id: 1, kind: "giant", pos: at }];
  for (let i = 0; i < 60; i++) {
    stage.update([], 1 / 60);
  }
  expect(shown()).toBe(1);
  match.pickups = [];
  stage.update([{ type: "round", round: 2, layout: "cross" }], 1 / 60);
  expect(shown()).toBe(0);
  stage.dispose();
});
