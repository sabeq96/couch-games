import { Canvas } from "excalibur";
import type { Engine } from "excalibur";
import type { PowerUpKind } from "./powerups.ts";
import { POWERUP } from "./powerups.ts";
import { KIND_STYLE, POWER_COLOR, Z, fieldActor } from "./render.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";
import { FIELD } from "./rules.ts";

const BANNER_TIME = 1.2; // s
const GAP = 40; // from the centre line to the names and badges
const KINDS: Array<PowerUpKind> = ["speed", "big", "small", "multiball", "shield"];

export interface PongHud {
  update(events: Array<MatchEvent>, dt: number): void;
}

export function createPongHud(
  engine: Engine,
  match: PongMatch,
  players: Record<Side, { name: string; color: string }>,
): PongHud {
  let banner: { text: string; color: string; left: number } | null = null;

  // One badge per active effect: the kind's symbol, then a dot per hit, filled while unused.
  function badges(ctx: CanvasRenderingContext2D, side: Side): void {
    const dir = side === "left" ? -1 : 1; // badges grow away from the centre line
    let x = FIELD.width / 2 + dir * GAP;
    const y = 150;
    for (const kind of KINDS) {
      const left = match.effects[side][kind];
      if (left === undefined) {
        continue;
      }
      const width = 28 + POWERUP.hits * 12;
      const start = side === "left" ? x - width : x;
      ctx.strokeStyle = POWER_COLOR;
      ctx.fillStyle = "#14141F";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(start + 12, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = POWER_COLOR;
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(KIND_STYLE[kind].symbol, start + 12, y + 1);
      for (let i = 0; i < POWERUP.hits; i++) {
        ctx.beginPath();
        ctx.arc(start + 34 + i * 12, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = i < left ? players[side].color : "rgba(255,255,255,0.15)";
        ctx.fill();
      }
      x += dir * (width + 10);
    }
  }

  const hud = fieldActor(Z.hud);
  hud.graphics.use(
    new Canvas({
      width: FIELD.width,
      height: FIELD.height,
      cache: false,
      draw(ctx) {
        ctx.clearRect(0, 0, FIELD.width, FIELD.height);
        ctx.textBaseline = "middle";

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 64px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${match.score.left} : ${match.score.right}`, FIELD.width / 2, 62);

        ctx.font = "bold 20px sans-serif";
        ctx.fillStyle = players.left.color;
        ctx.textAlign = "right";
        ctx.fillText(players.left.name, FIELD.width / 2 - GAP, 116);
        ctx.fillStyle = players.right.color;
        ctx.textAlign = "left";
        ctx.fillText(players.right.name, FIELD.width / 2 + GAP, 116);

        badges(ctx, "left");
        badges(ctx, "right");

        if (banner) {
          ctx.globalAlpha = Math.min(1, banner.left / 0.3); // fade out over the last 0.3 s
          ctx.fillStyle = banner.color;
          ctx.font = "bold 28px sans-serif";
          ctx.textAlign = "center";
          ctx.shadowColor = banner.color;
          ctx.shadowBlur = 12;
          ctx.fillText(banner.text, FIELD.width / 2, FIELD.height - 40);
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      },
    }),
  );
  engine.add(hud);

  return {
    update(events, dt) {
      for (const event of events) {
        if (event.type === "pickup") {
          const player = players[event.side];
          banner = {
            text: `${KIND_STYLE[event.kind].label} → ${player.name}`,
            color: player.color,
            left: BANNER_TIME,
          };
        }
      }
      if (banner) {
        banner.left -= dt;
        if (banner.left <= 0) {
          banner = null;
        }
      }
    },
  };
}
