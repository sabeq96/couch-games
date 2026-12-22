import { whenLoaded } from "../stl.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { botPlayers, createBots } from "./bots.ts";
import { pickSetting } from "./conditions.ts";
import { createHud } from "./hud.ts";
import { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { paceOf } from "./pace.ts";
import { createRenderer } from "./render.ts";

const MAX_DT = 1 / 20; // s of real time; a stalled tab resumes without a huge step
const FILL_TO = 4; // wrestlers; bots take the free places

/** The match itself, once the models are there. */
function start(ctx: GameContext): GameInstance {
  const setting = pickSetting(Math.random);
  const bots = botPlayers(
    Math.max(0, FILL_TO - ctx.players.length),
    ctx.players.flatMap((p) => [p.color, p.name]),
  );
  const entrants = [...ctx.players, ...bots];
  const people = ctx.players.map((p) => p.id);
  const match = new SumoMatch(entrants.map((e) => e.id));
  const driveBots = createBots(
    match,
    bots.map((b) => b.id),
  );
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colors = Object.fromEntries(entrants.map((e) => [e.id, e.color]));
  const renderer = createRenderer(ctx.container, match, colors, setting, calm);
  const hud = createHud(ctx.container, match, entrants, people, calm);

  /** The final order, with names for the bots. */
  const result = () => ({
    scores: match
      .result()
      .scores.map((s) => ({ ...s, name: bots.find((b) => b.id === s.playerId)?.name })),
  });

  let frame = 0;
  let last: number | null = null;
  let sinceLastOut = Infinity;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const real = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    sinceLastOut += real;
    const dt = real * paceOf(match, people, calm ? Infinity : sinceLastOut);

    driveBots(dt);
    match.update(dt);
    const events = match.takeEvents();
    for (const e of events) {
      if (e.type === "out" && e.last) {
        sinceLastOut = 0;
      }
    }
    renderer.update(events, dt, real);
    hud.update(events, real);
    if (events.some((e) => e.type === "end")) {
      cancelAnimationFrame(frame);
      ctx.end(result());
    }
  };
  frame = requestAnimationFrame(loop);

  return {
    input(playerId, data) {
      match.input(playerId, data);
    },
    stop() {
      cancelAnimationFrame(frame);
      hud.dispose();
      renderer.dispose();
    },
  };
}

export const sumo: GameDefinition = {
  id: "sumo",
  name: "Sumo",
  minPlayers: 1,
  maxPlayers: 6,
  controller: "stick",
  create(ctx): GameInstance {
    const game = whenLoaded(MODELS.load(), () => start(ctx));
    return {
      input(playerId, data) {
        game.made?.input(playerId, data);
      },
      stop() {
        game.stop((made) => made.stop());
      },
    };
  },
};
