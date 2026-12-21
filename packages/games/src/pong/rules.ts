import type { GameEvent } from "@couch/engine";
import type { Effects, PowerUpKind } from "./powerups.ts";
import { POWERUP } from "./powerups.ts";

export type Side = "left" | "right";

export type MatchEvent =
  | { type: "hit"; side: Side; x: number; y: number }
  | { type: "point"; side: Side }
  | { type: "pickup"; side: Side; kind: PowerUpKind }
  | { type: "shieldSave"; side: Side; x: number; y: number }
  | { type: "wall"; wall: "top" | "bottom" }; // the main ball bounced off a wall

const MATCH_EVENTS = new Set(["hit", "point", "pickup", "shieldSave", "wall"]);
export const isMatchEvent = (e: GameEvent): e is MatchEvent => MATCH_EVENTS.has(e.type);

export const FIELD = { width: 800, height: 450 };
// maxSpeed in units/s; smoothing is the time constant (s) of the paddle easing toward its target,
// which filters tilt-sensor noise and the ~30/s input steps.
export const PADDLE = { width: 12, height: 80, inset: 24, maxSpeed: 1200, smoothing: 0.06 };
export const BALL = { size: 12 };
// Shield power-up: a bar on the owner's goal line, a quarter of the court tall, centred.
// x is the bar's centre per side.
export const SHIELD = {
  width: 6,
  height: FIELD.height / 4,
  x: { left: 6, right: FIELD.width - 6 } as Record<"left" | "right", number>,
};
export const WIN_SCORE = 5;
export const SERVE_DELAY = 1; // s
export const BASE_SPEED = 300; // units/s
export const SPEED_UP_PER_SECOND = 20; // units/s per s since serve
export const MAX_SPEED = 900;

export const BALL_HALF = BALL.size / 2;
const PADDLE_HALF = PADDLE.height / 2;
export const other = (side: Side): Side => (side === "left" ? "right" : "left");

export function ballSpeed(secondsSinceServe: number): number {
  return Math.min(BASE_SPEED + SPEED_UP_PER_SECOND * secondsSinceServe, MAX_SPEED);
}

export function tiltToPaddleY(tilt: number): number {
  const t = Math.max(-1, Math.min(1, tilt));
  const min = PADDLE_HALF;
  const max = FIELD.height - PADDLE_HALF;
  return min + ((t + 1) / 2) * (max - min);
}

// A paddle's height with its own big and the opponent's small effect.
export function paddleHeight(effects: Record<Side, Effects>, side: Side): number {
  const big = effects[side].big !== undefined ? POWERUP.bigFactor : 1;
  const small = effects[other(side)].small !== undefined ? POWERUP.smallFactor : 1;
  return PADDLE.height * big * small;
}

// World units per field unit; the field's centre is the world origin, field y runs along world z.
export const S = 0.01;
export const toWorldX = (x: number) => (x - FIELD.width / 2) * S;
export const toWorldZ = (y: number) => (y - FIELD.height / 2) * S;
export const fromWorldX = (x: number) => x / S + FIELD.width / 2;
export const fromWorldZ = (z: number) => z / S + FIELD.height / 2;
