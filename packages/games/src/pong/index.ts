import { defineCouchGame } from "../couch/index.ts";
import type { Player } from "../couch/index.ts";
import { bloom } from "./bloom.ts";
import scene from "./scene.json";
import { scripts } from "./scripts/index.ts";
import { systems } from "./systems/index.ts";

/** The first player is the left paddle, the second the right. */
export function pongOwner(_player: Player, position: number): string {
  return position === 0 ? "left" : "right";
}

export const pong = defineCouchGame({
  id: "pong",
  name: "Pong",
  minPlayers: 2,
  maxPlayers: 2,
  controller: "tilt",
  owner: pongOwner,
  scene,
  scripts,
  systems,
  maxDt: 1 / 30, // s; a stalled tab resumes without a huge step
  maxStep: 1 / 120, // s; a fast ball can't skip through a paddle
  render: bloom,
});
