import type { System } from "@couch/engine";
import { couch } from "../../couch/index.ts";
import type { Side } from "../rules.ts";
import { Match } from "../scripts/Match.ts";

const END_DELAY = 1; // s the final score stays visible

/** Once there is a winner, ends the game after END_DELAY with scores winner first. */
export const ending: System = (world, dt) => {
  const match = world.first(Match);
  const winner = match.winner;
  if (winner === null) {
    return;
  }
  if (match.endIn === null) {
    match.endIn = END_DELAY;
    return;
  }
  match.endIn -= dt;
  if (match.endIn > 0) {
    return;
  }
  const [left, right] = couch(world).players;
  const order: Array<Side> = winner === "left" ? ["left", "right"] : ["right", "left"];
  couch(world).end({
    scores: order.flatMap((side) => {
      const player = side === "left" ? left : right;
      return player ? [{ playerId: player.id, score: match.score[side] }] : [];
    }),
  });
};
