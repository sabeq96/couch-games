import { Script } from "@couch/engine";
import type { Effects } from "../powerups.ts";
import { POWERUP } from "../powerups.ts";
import type { Side } from "../rules.ts";
import { SERVE_DELAY, WIN_SCORE } from "../rules.ts";

/** The match state on the root node: score, effects and the match's timers. */
export class Match extends Script {
  score: Record<Side, number> = { left: 0, right: 0 };
  effects: Record<Side, Effects> = { left: {}, right: {} };
  serveTimer = SERVE_DELAY; // s until the ball is served
  sinceServe = 0; // s since the serve; the ball speeds up with it
  spawnTimer = POWERUP.firstDelay; // s until the next power-up appears (ticks during play)
  endIn: number | null = null; // s until the game ends, once there is a winner

  get winner(): Side | null {
    if (this.score.left >= WIN_SCORE) {
      return "left";
    }
    if (this.score.right >= WIN_SCORE) {
      return "right";
    }
    return null;
  }

  /** Nothing moves but the paddles: the match is won, or the ball waits to be served. */
  get paused(): boolean {
    return this.winner !== null || this.serveTimer > 0;
  }
}
