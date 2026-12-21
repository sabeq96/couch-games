import { describe, expect, it } from "vite-plus/test";
import { writeScene } from "@couch/engine";
import type { SceneGame } from "@couch/engine";
import { Group, Scene } from "three";
import { markSaved, savedScene } from "./saved.ts";

const imported = writeScene(new Scene());
const game = { id: "pong", scene: imported };
// Only `id` and `scene` are read.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const asGame = game as SceneGame;

describe("savedScene", () => {
  it("is the imported scene until the game is saved, then the saved document", () => {
    expect(savedScene(asGame)).toBe(imported);
    const scene = new Scene();
    scene.add(new Group());
    const doc = writeScene(scene);
    markSaved("pong", doc);
    expect(savedScene(asGame)).toBe(doc);
  });
});
