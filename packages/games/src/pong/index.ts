import { NO_COLOR } from "../colors.ts";
import { whenLoaded } from "../stl.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { createPongHud } from "./hud.ts";
import { MODELS } from "./models.ts";
import { createPongRenderer } from "./render.ts";
import type { Side } from "./rules.ts";
import { PongMatch } from "./rules.ts";

const MAX_DT = 1 / 30; // s; avoids the ball tunnelling through a paddle after a stall
const END_DELAY = 1000; // ms the final score stays visible

/** The match itself, once the models are there. */
function start(ctx: GameContext): GameInstance {
  const match = new PongMatch();
  const sides: Record<string, Side> = {};
  const [left, right] = ctx.players;
  if (left) {
    sides[left.id] = "left";
  }
  if (right) {
    sides[right.id] = "right";
  }

  const players = {
    left: { name: left?.name ?? "", color: left?.color ?? NO_COLOR },
    right: { name: right?.name ?? "", color: right?.color ?? NO_COLOR },
  };
  const renderer = createPongRenderer(ctx.container, match, {
    left: players.left.color,
    right: players.right.color,
  });
  const hud = createPongHud(ctx.container, match, players);

  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let last: number | null = null;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    match.update(dt);
    const events = match.takeEvents();
    renderer.update(events, dt);
    hud.update(events, dt);

    const winner = match.winner;
    if (winner && endTimer === undefined) {
      const order: Array<Side> = winner === "left" ? ["left", "right"] : ["right", "left"];
      endTimer = setTimeout(() => {
        ctx.end({
          scores: order.flatMap((side) => {
            const player = side === "left" ? left : right;
            return player ? [{ playerId: player.id, score: match.score[side] }] : [];
          }),
        });
      }, END_DELAY);
    }
  };
  frame = requestAnimationFrame(loop);

  return {
    input(playerId, data) {
      const side = sides[playerId];
      if (!side || typeof data !== "object" || data === null) {
        return;
      }
      if ("tilt" in data && typeof data.tilt === "number") {
        match.setTilt(side, data.tilt);
      } else if ("button" in data && data.button === "a" && "down" in data && data.down === true) {
        match.smash(side);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
      clearTimeout(endTimer);
      hud.dispose();
      renderer.dispose();
    },
  };
}

export const pong: GameDefinition = {
  id: "pong",
  name: "Pong",
  minPlayers: 2,
  maxPlayers: 2,
  controller: "tilt",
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
