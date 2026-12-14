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
import type { PowerUpKind } from "./powerups.ts";
import { POWERUP } from "./powerups.ts";
import type { Ball, MatchEvent, PongMatch, Side } from "./rules.ts";
import { BALL, BASE_SPEED, FIELD, MAX_SPEED, PADDLE, SHIELD } from "./rules.ts";

export const BACKGROUND = "#07070D";
const WHITE = "#FFFFFF";
const GLOW = 14; // blur radius around glowing shapes
const TRAIL = { min: 10, max: 28 }; // trail length in frames at BASE_SPEED / MAX_SPEED
const FLASH = { opacity: 0.35, duration: 0.4 }; // point tint, s
const FADE = 2; // s an uncollected power-up takes to fade out at the end of its life
// Power-ups are white with a symbol, so they never read as a player colour.
export const POWER_COLOR = WHITE;
export const KIND_STYLE: Record<PowerUpKind, { symbol: string; label: string }> = {
  speed: { symbol: "»", label: "SPEED" },
  big: { symbol: "▲", label: "BIG PADDLE" },
  small: { symbol: "▼", label: "SMALL PADDLE" },
  multiball: { symbol: "●●", label: "MULTIBALL" },
  shield: { symbol: "▮", label: "SHIELD" },
};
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

const auraSprite = (height: number) =>
  cached(`aura:${height}`, () =>
    glowSprite(PADDLE.width + 8, height + 8, POWER_COLOR, (ctx) => {
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, PADDLE.width + 6, height + 6);
    }),
  );
const shieldSprite = (color: string) =>
  cached(`shield:${color}`, () =>
    glowSprite(SHIELD.width, SHIELD.height, color, (ctx) => {
      ctx.globalAlpha = 0.6;
      ctx.fillRect(0, 0, SHIELD.width, SHIELD.height);
    }),
  );

// A dark disc with a white rim and the kind's symbol.
export const powerUpSprite = (kind: PowerUpKind, radius = POWERUP.radius) =>
  cached(`power:${kind}:${radius}`, () =>
    glowSprite(radius * 2, radius * 2, POWER_COLOR, (ctx) => {
      ctx.beginPath();
      ctx.arc(radius, radius, radius - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "#14141F";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = POWER_COLOR;
      ctx.font = `bold ${Math.round(radius)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(KIND_STYLE[kind].symbol, radius, radius + 1);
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
  const auras: Record<Side, Actor> = {
    left: new Actor({ z: Z.actors }),
    right: new Actor({ z: Z.actors }),
  };
  const shields: Record<Side, Actor> = {
    left: new Actor({ pos: vec(SHIELD.x.left, FIELD.height / 2), z: Z.court }),
    right: new Actor({ pos: vec(SHIELD.x.right, FIELD.height / 2), z: Z.court }),
  };
  shields.left.graphics.use(shieldSprite(colors.left));
  shields.right.graphics.use(shieldSprite(colors.right));
  const power = new Actor({ z: Z.court });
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
    auras.left,
    auras.right,
    shields.left,
    shields.right,
    power,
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

        // White outline while a power-up changes this paddle or its hits.
        const own = match.effects[side];
        const boosted =
          own.big !== undefined ||
          own.speed !== undefined ||
          match.effects[side === "left" ? "right" : "left"].small !== undefined;
        auras[side].graphics.isVisible = boosted;
        auras[side].pos.setTo(x, match.paddleY[side]);
        auras[side].graphics.use(auraSprite(match.paddleHeight(side)));
        shields[side].graphics.isVisible = own.shield !== undefined;
      }

      const p = match.powerUp;
      power.graphics.isVisible = p !== null;
      if (p) {
        power.pos.setTo(p.x, p.y);
        power.graphics.use(powerUpSprite(p.kind));
        power.scale.setTo(1 + 0.08 * Math.sin(p.age * 4), 1 + 0.08 * Math.sin(p.age * 4));
        power.graphics.opacity = Math.min(1, (POWERUP.lifetime - p.age) / FADE);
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
