import { whenLoaded } from "../stl.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { botPlayers, createBots } from "./bots.ts";
import { createHud } from "./hud.ts";
import { VolleyMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { PACE, isDeciding, paceOf } from "./pace.ts";
import { createRenderer } from "./render.ts";

const MAX_DT = 1 / 20; // s of real time; a stalled tab resumes without a huge step
const FILL_TO = 4; // two a side; bots take the free places

function start(ctx: GameContext): GameInstance {
  const bots = botPlayers(
    Math.max(0, FILL_TO - ctx.players.length),
    ctx.players.flatMap((p) => [p.color, p.name]),
  );
  const entrants = [...ctx.players, ...bots];
  const match = new VolleyMatch(entrants.map((e) => e.id));
  const driveBots = createBots(
    match,
    bots.map((b) => b.id),
  );
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = createRenderer(
    ctx.container,
    match,
    Object.fromEntries(entrants.map((e) => [e.id, e.color])),
    calm,
    undefined,
    Object.fromEntries(entrants.map((e) => [e.id, e.name])),
  );
  const hud = createHud(ctx.container, match, entrants, calm);

  /** The final order, with names for the bots. */
  const result = () => ({
    scores: match
      .result()
      .scores.map((s) => ({ ...s, name: bots.find((b) => b.id === s.playerId)?.name })),
  });

  let frame = 0;
  let last: number | null = null;
  let sinceBig = Infinity;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const real = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    sinceBig += real;
    if (sinceBig >= PACE.slowFor && isDeciding(match)) {
      sinceBig = 0;
    }
    const dt = real * paceOf(calm ? Infinity : sinceBig);

    driveBots(dt);
    match.update(dt);
    const events = match.takeEvents();
    renderer.update(events, dt);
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

export const volley: GameDefinition = {
  id: "volley",
  name: "Beach Volley",
  minPlayers: 1,
  maxPlayers: 4,
  controller: "stick-aim",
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
