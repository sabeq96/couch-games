import { Vector3 } from "three";
import { defineGame } from "../game.ts";
import type { Match, Stage } from "../game.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { config } from "./config.ts";
import { cueOf } from "./cues.ts";
import { createHud } from "./hud.ts";
import { pickBathroom } from "./look.ts";
import { menu } from "./menu.ts";
import { PirateMatch } from "./match.ts";
import { createRenderer } from "./render.ts";

const AIR = [
  { value: "clear", name: "Clear" },
  { value: "steamy", name: "Steamy" },
];

function createMatch({
  container,
  entrants,
  botIds,
  picked,
  camera,
  hud: shown,
  play,
}: Stage): Match {
  const match = new PirateMatch(entrants.map((e) => e.id));
  const driveBots = createBots(match, botIds);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(
    container,
    match,
    Object.fromEntries(entrants.map((e) => [e.id, e.color])),
    picked
      ? { time: conditionsOf(picked).time, steam: picked.weather === "steamy" }
      : pickBathroom(Math.random),
    calm || camera !== undefined,
    camera,
  );
  const hud = shown ? createHud(container, match, entrants, calm) : null;

  return {
    input: (playerId, data) => match.input(playerId, data),
    update(dt) {
      driveBots(dt);
      match.update(dt);
      const events = match.takeEvents();
      events.forEach((e) => play(cueOf(e)));
      renderer.update(events, dt, dt);
      hud?.update(events, dt);
      return !events.some((e) => e.type === "end");
    },
    result: () => match.result(),
    dispose() {
      hud?.dispose();
      renderer.dispose();
    },
  };
}

export const pirates = defineGame({
  id: "pirates",
  name: "Cork Pirates",
  minPlayers: 1,
  maxPlayers: 6,
  controller: "stick-aim",
  ...menu,
  config,
  botPlayers,
  choices: [CONDITION_CHOICES[0], { id: "weather", name: "Weather", options: AIR }],
  view: { from: new Vector3(0, 26, 34), fov: 40, nearest: 3, farthest: 90 },
  createMatch,
});
