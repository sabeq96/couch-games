import { Vector3 } from "three";
import { defineGame } from "../game.ts";
import type { Match, Stage } from "../game.ts";
import { pickConditions } from "../home/conditions.ts";
import { CONDITION_CHOICES, conditionsOf } from "../home/preview.ts";
import { botPlayers, createBots } from "./bots.ts";
import { config } from "./config.ts";
import { cueOf } from "./cues.ts";
import { createHud } from "./hud.ts";
import { menu } from "./menu.ts";
import { VolleyMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { createPacer } from "./pace.ts";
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
  const match = new VolleyMatch(entrants.map((e) => e.id));
  const driveBots = createBots(match, botIds);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(
    container,
    match,
    Object.fromEntries(entrants.map((e) => [e.id, e.color])),
    picked ? conditionsOf(picked) : pickConditions(Math.random),
    camera,
    Object.fromEntries(entrants.map((e) => [e.id, e.name])),
  );
  const hud = shown ? createHud(container, match, entrants, calm) : null;
  const pace = createPacer(match, calm);

  return {
    input: (playerId, data) => match.input(playerId, data),
    update(real) {
      const dt = pace.step(real);
      driveBots(dt);
      match.update(dt);
      const events = match.takeEvents();
      events.forEach((e) => play(cueOf(e)));
      renderer.update(events, dt);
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

export const volley = defineGame({
  id: "volley",
  name: "Beach Volley",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "stick-aim",
  ...menu,
  config,
  load: () => MODELS.load(),
  botPlayers,
  choices: CONDITION_CHOICES,
  view: { from: new Vector3(0, 10, 18), fov: 40, nearest: 3, farthest: 60 },
  createMatch,
});
