import { Vector3 } from "three";
import { defineGame } from "../game.ts";
import type { Match, Stage } from "../game.ts";
import { TIMES } from "../home/conditions.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { config } from "./config.ts";
import { cueOf } from "./cues.ts";
import { createHud } from "./hud.ts";
import { FlipsideMatch } from "./match.ts";
import { menu } from "./menu.ts";
import { MODELS } from "./models.ts";
import { createRenderer } from "./render.ts";

const CHEER = 4; // s the winner is shown before the match ends

function createMatch({
  container,
  entrants,
  botIds,
  picked,
  camera,
  hud: shown,
  play,
}: Stage): Match {
  const match = new FlipsideMatch(entrants.map((e) => e.id));
  const driveBots = createBots(match, botIds);
  const time = picked ? conditionsOf(picked).time : TIMES[Math.floor(Math.random() * TIMES.length)];
  const colors = Object.fromEntries(entrants.map((e) => [e.id, e.color]));
  const renderer = createRenderer(container, match, colors, time, camera);
  const hud = shown ? createHud(container, match, entrants, botIds, renderer) : null;
  let cheer = 0;

  return {
    input: (playerId, data) => match.input(playerId, data),
    update(dt) {
      driveBots(dt);
      match.update(dt);
      const events = match.takeEvents();
      events.forEach((e) => play(cueOf(e)));
      renderer.update(events, dt);
      hud?.update();
      cheer += match.phase === "over" ? dt : 0;
      return cheer < CHEER;
    },
    result: () => match.result(),
    dispose() {
      hud?.dispose();
      renderer.dispose();
    },
  };
}

export const flipside = defineGame({
  id: "flipside",
  name: "Flipside",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "stick-aim-bx",
  ...menu,
  config,
  load: () => MODELS.load(),
  botPlayers,
  choices: [CONDITION_CHOICES[0]],
  view: { from: new Vector3(0, 40, 42), fov: 40, nearest: 4, farthest: 120 },
  createMatch,
});
