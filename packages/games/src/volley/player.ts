import { BALL } from "./ball.ts";
import { COURT } from "./court.ts";
import type { Team } from "./court.ts";

/** `reach` m across the sand, `bumpHeight` m up: how near the ball has to come. */
export const PLAYER = { speed: 5, jump: 5, height: 1.6, reach: 0.9, bumpHeight: 1.6 };
/** How near the net a player may stand. */
export const NET_GAP = 0.5;
/**
 * A dive moves at `speed` m/s for `time` s and plays a ball within `reach` m across the sand, which
 * then flies `lob` s. It ends on the sand: `missed` s without the ball, `saved` s with it.
 */
export const DIVE = { speed: 9, time: 0.35, reach: 1.4, missed: 0.8, saved: 0.3, lob: 1.9 };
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
  /** Seconds left in which a press of A in the air still hits. */
  armed: number;
  /** Which way the last dive went; length 1. */
  heading: { x: number; z: number };
  /** Seconds they stay down, once on the sand. */
  downFor: number;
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
    armed: 0,
    heading: { x: 0, z: 0 },
    downFor: DIVE.missed,
  };
}

export function stepPlayer(p: Player, dt: number): void {
  p.modeFor += dt;
  const still = p.mode === "stand" && Math.hypot(p.stick.x, p.stick.z) < STILL_STICK;
  p.stillFor = still ? p.stillFor + dt : 0;
  if (p.mode === "stand" || p.mode === "air") {
    move(p, p.stick, PLAYER.speed * dt);
  } else if (p.mode === "dive") {
    move(p, p.heading, DIVE.speed * Math.min(dt, DIVE.time - p.modeFor + dt));
    if (p.modeFor >= DIVE.time - 1e-9) {
      enter(p, "down");
    }
  } else if (p.modeFor >= p.downFor - 1e-9) {
    enter(p, "stand");
  }
  if (p.mode === "air") {
    p.y += p.vy * dt - (BALL.gravity * dt * dt) / 2;
    p.vy -= BALL.gravity * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.armed = 0;
      enter(p, "stand");
    }
  }
}

function enter(p: Player, mode: Mode): void {
  p.mode = mode;
  p.modeFor = 0;
}

/** Takes off, if standing. */
export function jump(p: Player): boolean {
  if (p.mode !== "stand") {
    return false;
  }
  enter(p, "air");
  p.vy = PLAYER.jump;
  p.stillFor = 0;
  return true;
}

/** Dives toward `to`, a direction of any length, if standing. */
export function dive(p: Player, to: { x: number; z: number }): boolean {
  const length = Math.hypot(to.x, to.z);
  if (p.mode !== "stand" || length === 0) {
    return false;
  }
  enter(p, "dive");
  p.heading = { x: to.x / length, z: to.z / length };
  p.downFor = DIVE.missed;
  p.stillFor = 0;
  return true;
}

/** Puts them on the sand for `seconds`, lying along `way`, a direction of length 1. */
export function knockDown(p: Player, seconds: number, way: { x: number; z: number }): void {
  enter(p, "down");
  p.downFor = seconds;
  p.heading = { ...way };
  p.stillFor = 0;
}

/** Moves `far` m along `way`, never over to the other side or far off the court. */
function move(p: Player, way: { x: number; z: number }, far: number): void {
  const side = p.team === "left" ? -1 : 1;
  const out = (p.pos.x + way.x * far) * side;
  p.pos.x = side * clamp(out, NET_GAP, COURT.halfLength + COURT.chase);
  const depth = COURT.halfWidth + COURT.chase;
  p.pos.z = clamp(p.pos.z + way.z * far, -depth, depth);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));
