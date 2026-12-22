import { Vector3 } from "three";
import { PLAYER_COLORS } from "../colors.ts";
import { createFreeCamera } from "../freeCamera.ts";
import type { GamePreview, Picked, PreviewScene } from "../preview.ts";
import { VIEW, VIEW_CHOICE } from "../preview.ts";
import { whenLoaded } from "../stl.ts";
import { MODELS } from "./models.ts";
import { createPongRenderer } from "./render.ts";
import { FIELD, PADDLE, PongMatch } from "./rules.ts";

/** Follows the ball well enough for long rallies, off centre so it spins, with some smashes. */
function play(match: PongMatch, time: number): void {
  const { ball } = match;
  for (const side of ["left", "right"] as const) {
    const coming = side === "left" ? ball.vx < 0 : ball.vx > 0;
    const off = Math.sin(time * 3 + (side === "left" ? 0 : 2)) * PADDLE.height * 0.3;
    const y = coming ? ball.y + off : FIELD.height / 2 + off;
    const tilt = ((y - PADDLE.height / 2) / (FIELD.height - PADDLE.height)) * 2 - 1;
    match.setTilt(side, side === "right" ? -tilt : tilt);
    const gap = side === "left" ? ball.x : FIELD.width - ball.x;
    if (coming && gap < PADDLE.inset + 60 && Math.sin(time * 1.7) > 0) {
      match.smash(side);
    }
  }
}

/** The match itself, once the models are there. */
function start(container: HTMLElement, { view }: Picked): PreviewScene {
  const match = new PongMatch();
  const free =
    view === VIEW.game
      ? undefined
      : createFreeCamera(container, {
          from: new Vector3(0, 6, 8),
          fov: 40,
          nearest: 1,
          farthest: 30,
        });
  const colors = { left: PLAYER_COLORS[0], right: PLAYER_COLORS[1] };
  const renderer = createPongRenderer(container, match, colors, free);
  let time = 0;
  return {
    update(dt) {
      time += dt;
      play(match, time);
      match.update(dt);
      free?.update();
      renderer.update(match.takeEvents(), dt);
      return match.winner === null;
    },
    dispose() {
      free?.dispose();
      renderer.dispose();
    },
  };
}

/** The court with a ball that both paddles chase. */
export const pongPreview: GamePreview = {
  id: "pong",
  name: "Pong",
  choices: () => [VIEW_CHOICE],
  create(container, picked) {
    const scene = whenLoaded(MODELS.load(), () => start(container, picked));
    return {
      update: (dt) => scene.made?.update(dt) ?? true,
      dispose: () => scene.stop((made) => made.dispose()),
    };
  },
};
