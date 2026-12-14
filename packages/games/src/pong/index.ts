import { Color, DisplayMode, Engine, Font, Label, TextAlign, vec } from "excalibur";
import { NO_COLOR } from "../colors.ts";
import type { GameDefinition, GameInstance } from "../types.ts";
import { BACKGROUND, createPongRenderer } from "./render.ts";
import type { Side } from "./rules.ts";
import { FIELD, PongMatch } from "./rules.ts";

const MAX_DT = 1 / 30; // s; avoids the ball tunnelling through a paddle after a stall
const END_DELAY = 1000; // ms the final score stays visible

export const pong: GameDefinition = {
  id: "pong",
  name: "Pong",
  minPlayers: 2,
  maxPlayers: 2,
  controller: "tilt",
  create(ctx): GameInstance {
    const canvas = document.createElement("canvas");
    ctx.container.append(canvas);

    const engine = new Engine({
      canvasElement: canvas,
      width: FIELD.width,
      height: FIELD.height,
      displayMode: DisplayMode.FitContainer,
      backgroundColor: Color.fromHex(BACKGROUND),
    });

    const match = new PongMatch();
    const sides: Record<string, Side> = {};
    const [left, right] = ctx.players;
    if (left) {
      sides[left.id] = "left";
    }
    if (right) {
      sides[right.id] = "right";
    }

    const renderer = createPongRenderer(engine, match, {
      left: left?.color ?? NO_COLOR,
      right: right?.color ?? NO_COLOR,
    });
    const scoreLabel = new Label({
      text: "0 : 0",
      pos: vec(FIELD.width / 2, 70),
      color: Color.White,
      font: new Font({ size: 64, bold: true, textAlign: TextAlign.Center }),
    });
    scoreLabel.z = 6;
    engine.add(scoreLabel);

    let endTimer: ReturnType<typeof setTimeout> | undefined;
    engine.on("preupdate", ({ elapsed }) => {
      const dt = Math.min(elapsed / 1000, MAX_DT);
      match.update(dt);
      renderer.update(match.takeEvents(), dt);
      scoreLabel.text = `${match.score.left} : ${match.score.right}`;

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
    });

    let stopped = false;
    engine
      .start()
      .catch((error: unknown) => {
        console.error("Pong failed to start", error);
      })
      .finally(() => {
        // stop() may have run before start resolved; make sure the engine is not left running.
        if (stopped) {
          engine.stop();
        }
      });

    return {
      input(playerId, data) {
        const side = sides[playerId];
        if (
          side &&
          typeof data === "object" &&
          data !== null &&
          "tilt" in data &&
          typeof data.tilt === "number"
        ) {
          match.setTilt(side, data.tilt);
        }
      },
      stop() {
        stopped = true;
        clearTimeout(endTimer);
        engine.stop();
        engine.dispose();
        canvas.remove();
      },
    };
  },
};
