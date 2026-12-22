import { BALL } from "./ball.ts";
import { COURT } from "./court.ts";
import type { Team } from "./court.ts";

/** `reach` m across the sand, `bumpHeight` m up: how near the ball has to come. */
export const PLAYER = { speed: 5, jump: 5, height: 1.6, reach: 0.9, bumpHeight: 1.6 };
/** How near the net a player may stand. */
export const NET_GAP = 0.5;
/** A stick pushed less than this is at rest. */
export const STILL_STICK = 0.2;

export type Mode = "stand" | "air" | "dive" | "down";

export interface Player {
  id: string;
  team: Team;
  pos: { x: number; z: number };
  y: number;
  vy: number;
  /** Latest input. */
  stick: { x: number; z: number };
  mode: Mode;
  /** Seconds spent in the mode. */
  modeFor: number;
  /** Seconds they have stood with the stick at rest. */
  stillFor: number;
}

export function newPlayer(id: string, team: Team): Player {
  return {
    id,
    team,
    pos: { x: ((team === "left" ? -1 : 1) * COURT.halfLength) / 2, z: 0 },
    y: 0,
    vy: 0,
    stick: { x: 0, z: 0 },
    mode: "stand",
    modeFor: 0,
    stillFor: 0,
  };
}

export function stepPlayer(p: Player, dt: number): void {
  p.modeFor += dt;
  const still = p.mode === "stand" && Math.hypot(p.stick.x, p.stick.z) < STILL_STICK;
  p.stillFor = still ? p.stillFor + dt : 0;
  if (p.mode === "stand" || p.mode === "air") {
    walk(p, dt);
  }
  if (p.mode === "air") {
    p.y += p.vy * dt - (BALL.gravity * dt * dt) / 2;
    p.vy -= BALL.gravity * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.mode = "stand";
      p.modeFor = 0;
    }
  }
}

/** Takes off, if standing. */
export function jump(p: Player): boolean {
  if (p.mode !== "stand") {
    return false;
  }
  p.mode = "air";
  p.modeFor = 0;
  p.vy = PLAYER.jump;
  p.stillFor = 0;
  return true;
}

/** Moves along the stick, never over to the other side or far off the court. */
function walk(p: Player, dt: number): void {
  const side = p.team === "left" ? -1 : 1;
  const out = (p.pos.x + p.stick.x * PLAYER.speed * dt) * side;
  p.pos.x = side * clamp(out, NET_GAP, COURT.halfLength + COURT.chase);
  const depth = COURT.halfWidth + COURT.chase;
  p.pos.z = clamp(p.pos.z + p.stick.z * PLAYER.speed * dt, -depth, depth);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));
