import {
  Actor,
  Canvas,
  Color,
  EmitterType,
  ParticleEmitter,
  ParticleTransform,
  Rectangle,
  vec,
} from "excalibur";
import type { Engine } from "excalibur";
import type { Ball, MatchEvent, PongMatch, Side } from "./rules.ts";
import { BALL, BASE_SPEED, FIELD, MAX_SPEED, PADDLE } from "./rules.ts";

export const BACKGROUND = "#07070D";
const WHITE = "#FFFFFF";
const GLOW = 14; // blur radius around glowing shapes
const TRAIL = { min: 10, max: 28 }; // trail length in frames at BASE_SPEED / MAX_SPEED
const FLASH = { opacity: 0.35, duration: 0.4 }; // point tint, s
export const Z = { background: 0, trail: 1, court: 2, actors: 3, sparks: 4, flash: 5, hud: 6 };

type Draw = (ctx: CanvasRenderingContext2D) => void;

// A shape drawn once with a soft glow in its own colour.
export function glowSprite(width: number, height: number, color: string, draw: Draw): Canvas {
  return new Canvas({
    width: width + 2 * GLOW,
    height: height + 2 * GLOW,
    cache: true,
    draw(ctx) {
      ctx.translate(GLOW, GLOW);
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = GLOW;
      draw(ctx); // twice: one pass of shadow is faint
      draw(ctx);
    },
  });
}

const memo = new Map<string, Canvas>();
function cached(key: string, make: () => Canvas): Canvas {
  let sprite = memo.get(key);
  if (!sprite) {
    sprite = make();
    memo.set(key, sprite);
  }
  return sprite;
}

const paddleSprite = (height: number, color: string) =>
  cached(`paddle:${color}:${height}`, () =>
    glowSprite(PADDLE.width, height, color, (ctx) => ctx.fillRect(0, 0, PADDLE.width, height)),
  );
const ballSprite = (color: string) =>
  cached(`ball:${color}`, () =>
    glowSprite(BALL.size, BALL.size, color, (ctx) => {
      ctx.beginPath();
      ctx.arc(BALL.size / 2, BALL.size / 2, BALL.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
const ringSprite = (color: string) =>
  cached(`ring:${color}`, () =>
    glowSprite(BALL.size, BALL.size, color, (ctx) => {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(BALL.size / 2, BALL.size / 2, BALL.size / 2 - 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }),
  );

function background(): Canvas {
  return new Canvas({
    width: FIELD.width,
    height: FIELD.height,
    cache: true,
    draw(ctx) {
      ctx.fillStyle = BACKGROUND;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 40) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, FIELD.height);
      }
      for (let y = 0; y <= FIELD.height; y += 40) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(FIELD.width, y + 0.5);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 12]);
      ctx.beginPath();
      ctx.moveTo(FIELD.width / 2, 0);
      ctx.lineTo(FIELD.width / 2, FIELD.height);
      ctx.stroke();
    },
  });
}

// An actor centred on the field, for full-field graphics.
export function fieldActor(z: number): Actor {
  return new Actor({ pos: vec(FIELD.width / 2, FIELD.height / 2), z });
}

interface Trail {
  points: Array<{ x: number; y: number }>;
  color: string;
}

export interface PongRenderer {
  update(events: Array<MatchEvent>, dt: number): void;
}

export function createPongRenderer(
  engine: Engine,
  match: PongMatch,
  colors: Record<Side, string>,
): PongRenderer {
  const ballColor = (b: Ball) => (b.hitter ? colors[b.hitter] : WHITE);

  const bg = fieldActor(Z.background);
  bg.graphics.use(background());

  const mainTrail: Trail = { points: [], color: WHITE };
  const bonusTrail: Trail = { points: [], color: WHITE };
  const fx = fieldActor(Z.trail);
  fx.graphics.use(
    new Canvas({
      width: FIELD.width,
      height: FIELD.height,
      cache: false,
      draw(ctx) {
        ctx.clearRect(0, 0, FIELD.width, FIELD.height);
        for (const trail of [mainTrail, bonusTrail]) {
          const n = trail.points.length;
          ctx.fillStyle = trail.color;
          trail.points.forEach((p, i) => {
            const t = (i + 1) / (n + 1); // older points are smaller and fainter
            ctx.globalAlpha = 0.75 * t;
            ctx.beginPath();
            ctx.arc(p.x, p.y, (BALL.size / 2) * t, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        ctx.globalAlpha = 1;
      },
    }),
  );

  const paddles: Record<Side, Actor> = {
    left: new Actor({ z: Z.actors }),
    right: new Actor({ z: Z.actors }),
  };
  const ball = new Actor({ z: Z.actors });
  const bonus = new Actor({ z: Z.actors });

  const flash = fieldActor(Z.flash);
  const flashRect = new Rectangle({ width: FIELD.width, height: FIELD.height, color: Color.White });
  flash.graphics.use(flashRect);
  flash.graphics.opacity = 0;
  let flashLeft = 0;

  const sparks: Record<Side, ParticleEmitter> = {
    left: sparkEmitter(colors.left),
    right: sparkEmitter(colors.right),
  };

  for (const actor of [
    bg,
    fx,
    paddles.left,
    paddles.right,
    ball,
    bonus,
    flash,
    ...Object.values(sparks),
  ]) {
    engine.add(actor);
  }

  function follow(trail: Trail, b: Ball | null): void {
    if (!b || (b.vx === 0 && b.vy === 0)) {
      trail.points.length = 0; // waiting to serve, or gone
      return;
    }
    const last = trail.points.at(-1);
    if (last && Math.hypot(b.x - last.x, b.y - last.y) > 100) {
      trail.points.length = 0; // jumped (new ball)
    }
    trail.color = ballColor(b);
    trail.points.push({ x: b.x, y: b.y });
    const speed = Math.hypot(b.vx, b.vy);
    const t = Math.max(0, Math.min(1, (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
    const length = Math.round(TRAIL.min + (TRAIL.max - TRAIL.min) * t);
    trail.points.splice(0, Math.max(0, trail.points.length - length));
  }

  return {
    update(events, dt) {
      for (const side of ["left", "right"] as const) {
        const x =
          side === "left"
            ? PADDLE.inset + PADDLE.width / 2
            : FIELD.width - PADDLE.inset - PADDLE.width / 2;
        paddles[side].pos.setTo(x, match.paddleY[side]);
        paddles[side].graphics.use(paddleSprite(match.paddleHeight(side), colors[side]));
      }

      ball.pos.setTo(match.ball.x, match.ball.y);
      ball.graphics.use(ballSprite(ballColor(match.ball)));
      follow(mainTrail, match.ball);

      const b = match.bonus;
      bonus.graphics.isVisible = b !== null;
      if (b) {
        bonus.pos.setTo(b.x, b.y);
        bonus.graphics.use(ringSprite(ballColor(b)));
      }
      follow(bonusTrail, b);

      for (const event of events) {
        if (event.type === "hit" || event.type === "shieldSave") {
          sparks[event.side].pos.setTo(event.x, event.y); // shield sparks in the shield owner's colour
          sparks[event.side].emitParticles(16);
        } else if (event.type === "point") {
          flashRect.color = Color.fromHex(colors[event.side]);
          flashLeft = FLASH.duration;
        }
      }
      flashLeft = Math.max(0, flashLeft - dt);
      flash.graphics.opacity = FLASH.opacity * (flashLeft / FLASH.duration);
    },
  };
}

function sparkEmitter(color: string): ParticleEmitter {
  const c = Color.fromHex(color);
  return new ParticleEmitter({
    z: Z.sparks,
    emitterType: EmitterType.Circle,
    radius: 2,
    isEmitting: false,
    particle: {
      transform: ParticleTransform.Global,
      beginColor: c,
      endColor: c,
      fade: true,
      life: 300,
      minSpeed: 80,
      maxSpeed: 280,
      minAngle: 0,
      maxAngle: Math.PI * 2,
      startSize: 4,
      endSize: 0,
    },
  });
}
