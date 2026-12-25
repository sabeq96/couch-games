import { BALL } from "./ball.ts";
import { COURT } from "./court.ts";
import type { Team } from "./court.ts";
import { PLAYER, NET_GAP, DIVE, STILL_STICK } from "./config.ts";

export { PLAYER, NET_GAP, DIVE, STILL_STICK };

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
  /** A was pressed for this jump: they swing once the ball is there. */
  armed: boolean;
  /** A was pressed on the sand under their ball: they go up for it once it is time. */
  ready: boolean;
  /** Which way the last dive went; length 1. */
  heading: { x: number; z: number };
  /** Seconds they stay down, once on the sand. */
  downFor: number;
  /** Shaken by a save: cannot jump until the ball has crossed the net. */
  dizzy: boolean;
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
    armed: false,
    ready: false,
    heading: { x: 0, z: 0 },
    downFor: DIVE.missed,
    dizzy: false,
  };
}

export function stepPlayer(p: Player, dt: number): void {
  p.modeFor += dt;
  const still = p.mode === "stand" && Math.hypot(p.stick.x, p.stick.z) < STILL_STICK;
  p.stillFor = still ? p.stillFor + dt : 0;
  if (p.mode === "stand" || p.mode === "air") {
    // Once they have swung, the stick only aims.
    slide(p, p.stick, p.armed ? 0 : (p.mode === "air" ? PLAYER.airSpeed : PLAYER.speed) * dt);
  } else if (p.mode === "dive") {
    slide(p, p.heading, DIVE.speed * Math.min(dt, DIVE.time - p.modeFor + dt));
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
      p.armed = false;
      enter(p, "stand");
    }
  }
}

function enter(p: Player, mode: Mode): void {
  p.mode = mode;
  p.modeFor = 0;
}

/** Takes off, if standing and not dizzy. */
export function jump(p: Player): boolean {
  if (p.mode !== "stand" || p.dizzy) {
    return false;
  }
  enter(p, "air");
  p.ready = false;
  p.vy = PLAYER.jump;
  p.stillFor = 0;
  return true;
}

/** Whether a stick at rest or pointing roughly at `to` may be taken to mean it. */
export function heads(stick: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const push = Math.hypot(stick.x, stick.z);
  const toward = stick.x * to.x + stick.z * to.z;
  return push < STILL_STICK || toward >= DIVE.aim * push * Math.hypot(to.x, to.z);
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
  Object.assign(p, { y: 0, vy: 0, armed: false, ready: false });
  p.downFor = seconds;
  p.heading = { ...way };
  p.stillFor = 0;
}

/** Moves `far` m along `way`, never over to the other side or far off the court. */
export function slide(p: Player, way: { x: number; z: number }, far: number): void {
  const side = p.team === "left" ? -1 : 1;
  const out = (p.pos.x + way.x * far) * side;
  p.pos.x = side * clamp(out, NET_GAP, COURT.halfLength + COURT.chase);
  const depth = COURT.halfWidth + COURT.chase;
  p.pos.z = clamp(p.pos.z + way.z * far, -depth, depth);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** m across the sand from a diving player's body to `spot`, depth counting for less as on foot. */
export function fromBody(p: Player, spot: { x: number; z: number }): number {
  const dx = spot.x - p.pos.x;
  const dz = spot.z - p.pos.z;
  const along = clamp(dx * p.heading.x + dz * p.heading.z, -DIVE.back, DIVE.front);
  return Math.hypot(dx - p.heading.x * along, (dz - p.heading.z * along) / PLAYER.deep);
}
