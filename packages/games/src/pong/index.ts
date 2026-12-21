import { defineSceneGame } from "@couch/engine";
import { bloom } from "./bloom.ts";
import scene from "./scene.json";
import { scripts } from "./scripts/index.ts";
import { systems } from "./systems/index.ts";

export const pong = defineSceneGame({
  id: "pong",
  name: "Pong",
  minPlayers: 2,
  maxPlayers: 2,
  controller: "tilt",
  scene,
  scripts,
  systems,
  maxDt: 1 / 30, // s; a stalled tab resumes without a huge step
  maxStep: 1 / 120, // s; a fast ball can't skip through a paddle
  render: bloom,
});
