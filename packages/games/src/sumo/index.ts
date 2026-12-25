import { defineGame } from "../game.ts";
import type { Match, Stage } from "../game.ts";
import { pickConditions } from "../home/conditions.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { Vector3 } from "three";
import { botPlayers, createBots } from "./bots.ts";
import { config } from "./config.ts";
import { cueOf } from "./cues.ts";
import { createHud } from "./hud.ts";
import { menu } from "./menu.ts";
import { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { paceOf } from "./pace.ts";
import { createRenderer } from "./render.ts";

function createMatch({
  container,
  entrants,
  botIds,
  picked,
  camera,
  hud: shown,
  play,
}: Stage): Match {
  const match = new SumoMatch(entrants.map((e) => e.id));
  const driveBots = createBots(match, botIds);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(
    container,
    match,
    Object.fromEntries(entrants.map((e) => [e.id, e.color])),
    picked ? conditionsOf(picked) : pickConditions(Math.random),
    calm || camera !== undefined,
    camera,
  );
  const hud = shown ? createHud(container, match, entrants, calm) : null;
  let sinceEnd = Infinity;

  return {
    input: (playerId, data) => match.input(playerId, data),
    update(real) {
      sinceEnd += real;
      const dt = real * paceOf(calm ? Infinity : sinceEnd);
      driveBots(dt);
      match.update(dt);
      const events = match.takeEvents();
      events.forEach((e) => play(cueOf(e)));
      for (const e of events) {
        if (e.type === "win") {
          sinceEnd = 0;
        }
      }
      renderer.update(events, dt, real);
      hud?.update(events, real);
      return !events.some((e) => e.type === "end");
    },
    result: () => match.result(),
    dispose() {
      hud?.dispose();
      renderer.dispose();
    },
  };
}

export const sumo = defineGame({
  id: "sumo",
  name: "Sumo",
  minPlayers: 1,
  maxPlayers: 6,
  controller: "stick",
  ...menu,
  config,
  load: () => MODELS.load(),
  botPlayers,
  choices: CONDITION_CHOICES,
  view: { from: new Vector3(0, 13, 22), fov: 40, nearest: 2.5, farthest: 60 },
  createMatch,
});
