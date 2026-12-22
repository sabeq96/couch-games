import { keepOff, sliceGap } from "./floor.ts";

export interface Vec2 {
  x: number;
  y: number;
}

export type Mode =
  | "walk"
  | "charge"
  | "roll"
  | "recover"
  | "slap"
  | "stunned"
  | "grab"
  | "held"
  | "thrown"
  | "out";

export interface Wrestler {
  id: string;
  pos: Vec2;
  vel: Vec2;
  /** 0 = right on the TV, growing toward down. */
  heading: number;
  mode: Mode;
  /** Seconds spent in the mode. */
  modeTime: number;
  /** 0…1: charge so far, or the roll's launch charge. */
  power: number;
  /** Latest input. */
  stick: Vec2;
  dash: boolean;
  /** 0…1: how much he has taken; the fuller, the further every hit sends him. */
  meter: number;
  /** Seconds of poor grip left after a shove. */
  knocked: number;
  /** 0 on the platform, negative once falling. */
  height: number;
  fallSpeed: number;
  /** The other one of a grab: on both while held, on the thrown one while he flies. */
  partner: string | null;
  /** Who gets the credit if he falls, and for how many more seconds. */
  touchedBy: string | null;
  touchedLeft: number;
  /** How he was one step ago; only for drawing. */
  before: Moment;
}

/** What is drawn of a wrestler's motion; (x, y) is his position. */
export interface Moment {
  x: number;
  y: number;
  height: number;
  heading: number;
  power: number;
}

// Metres, seconds, radians. A wrestler's mass is 1; the `mass` values multiply it.
export const SUMO = {
  step: 1 / 120,
  countdown: 3,
  /** `time` = s of fight; `final` = s shown after it; sudden death gives up after `suddenLimit`. */
  match: { time: 240, respawn: 3, suddenLimit: 60, final: 2.5 },
  radius: 1.2,
  startRadius: 7.2,
  /** Any speed after a shove or a bounce. */
  maxSpeed: 22,
  walk: { speed: 4, turn: 10 },
  /** `full` = s to full power; held past `dizzyAfter` he is stunned. */
  charge: { creep: 0.6, turn: 5, full: 1, dizzyAfter: 1.5 },
  launch: { min: 8, max: 18 },
  roll: { drag: 11, endSpeed: 3.5 },
  recover: 0.45,
  /** `mass` = how hard a stunned wrestler is to push. */
  stun: { time: 2, mass: 0.6 },
  /**
   * `hit` = what the hardest hit adds. A hit sends him `base` + `gain` × meter times as fast; a full
   * meter stuns and drops to `after`.
   */
  meter: { hit: 0.3, base: 0.8, gain: 1.2, after: 0.5 },
  /**
   * In the first `window` s of a charge, hits from within `angle` of his heading are blocked and
   * whoever rolled into him is stunned.
   */
  guard: { angle: (70 * Math.PI) / 180, window: 0.4, mass: 8, bounce: 0.5 },
  /**
   * A tap shorter than `tap` s. It reaches `reach` m beyond the two bodies and `angle` to either
   * side, sends at `speed`, adds `meter`, and keeps the slapper busy for `time`.
   */
  slap: { tap: 0.2, reach: 1.2, angle: Math.PI / 3, speed: 5, meter: 0.06, time: 0.35 },
  /**
   * A grabber holds for `time` s, swinging the victim `spins` times round at `hold` of their two
   * radii, then throws `far` + `farMeter` × meter metres in `flight` s.
   */
  grab: { time: 1, spins: 2, hold: 0.8, flight: 0.6, far: 9, farMeter: 9 },
  /** How fast (m/s²) feet can change the velocity: normally, after a shove. */
  grip: { walk: 30, knocked: 8.5 },
  /** Contacts slower than `minSpeed` only push. `bounce` = share of the speed that comes back. */
  shove: { minSpeed: 1, bounce: 0.2 },
  /** Walking stops this far inside the edge. */
  rim: 0.3,
  fall: { gravity: 25, gone: -30 },
  credit: 4,
  /** A roll leaves a mushroom `bounce` times as fast; anyone else who walks into one, at `kick` m/s. */
  mushroom: { radius: 1.05, bounce: 1.35, kick: 6, turn: 0.35 },
  /** When the outer section falls, and how long before that it warns. */
  platform: { dropAt: 180, warning: 3 },
};

export function newWrestler(id: string): Wrestler {
  return {
    id,
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    heading: 0,
    mode: "walk",
    modeTime: 0,
    power: 0,
    stick: { x: 0, y: 0 },
    dash: false,
    meter: 0,
    knocked: 0,
    height: 0,
    fallSpeed: 0,
    partner: null,
    touchedBy: null,
    touchedLeft: 0,
    before: { x: 0, y: 0, height: 0, heading: 0, power: 0 },
  };
}

export function radiusOf(_w: Wrestler): number {
  return SUMO.radius;
}

/** Keeps how `w` is now as the moment before the next step. */
export function remember(w: Wrestler): void {
  w.before.x = w.pos.x;
  w.before.y = w.pos.y;
  w.before.height = w.height;
  w.before.heading = w.heading;
  w.before.power = w.power;
}

export function setMode(w: Wrestler, mode: Mode): void {
  w.mode = mode;
  w.modeTime = 0;
  if (mode !== "roll") {
    w.power = 0;
  }
}

/** Free to start a charge: a shove or another move prevents it. */
export function canCharge(w: Wrestler): boolean {
  return w.mode === "walk" && w.knocked === 0;
}

export function launch(w: Wrestler): void {
  const speed = SUMO.launch.min + (SUMO.launch.max - SUMO.launch.min) * w.power;
  w.vel = { x: Math.cos(w.heading) * speed, y: Math.sin(w.heading) * speed };
  w.knocked = 0; // nothing left of an earlier shove
  setMode(w, "roll");
}

/** Whether `w` holds off a hit coming from unit direction (nx, ny), seen from him. */
export function guards(w: Wrestler, nx: number, ny: number): boolean {
  const facing = Math.cos(w.heading) * nx + Math.sin(w.heading) * ny;
  const fresh = w.mode === "charge" && w.modeTime <= SUMO.guard.window;
  return fresh && facing >= Math.cos(SUMO.guard.angle);
}

/** How hard `w` is to push; `guarding` as told by `guards`. */
export function massOf(w: Wrestler, guarding: boolean): number {
  return (w.mode === "stunned" ? SUMO.stun.mass : 1) * (guarding ? SUMO.guard.mass : 1);
}

/** Applies a shove: caps the speed, breaks an unguarded charge, and takes his grip while he slides. */
export function shove(w: Wrestler, dvx: number, dvy: number, guarding: boolean): void {
  w.vel.x += dvx;
  w.vel.y += dvy;
  capSpeed(w);
  if (w.mode === "charge" && !guarding) {
    setMode(w, "walk");
  }
  if (w.mode !== "roll") {
    w.knocked = Math.hypot(w.vel.x, w.vel.y) / SUMO.grip.knocked;
  }
}

export function capSpeed(w: Wrestler): void {
  const speed = Math.hypot(w.vel.x, w.vel.y);
  if (speed > SUMO.maxSpeed) {
    w.vel.x *= SUMO.maxSpeed / speed;
    w.vel.y *= SUMO.maxSpeed / speed;
  }
}

/** How far a wrestler's own power may take him. */
export interface Limit {
  /** m from the centre. */
  reach: number;
  /** m he keeps from the slice; -Infinity while it is there. */
  gap: number;
}

/**
 * Moves a wrestler on the platform for `dt`. `steered` = he obeys the stick (only during a fight),
 * `limit` = where his own power may take him, `held` = also in a roll.
 */
export function drive(
  w: Wrestler,
  dt: number,
  limit: Limit,
  steered: boolean,
  held: boolean,
): void {
  if (w.mode === "roll") {
    const speed = Math.hypot(w.vel.x, w.vel.y);
    const slower = Math.max(0, speed - SUMO.roll.drag * dt);
    if (speed > 0) {
      w.vel.x *= slower / speed;
      w.vel.y *= slower / speed;
      w.heading = Math.atan2(w.vel.y, w.vel.x);
    }
    if (slower < SUMO.roll.endSpeed) {
      setMode(w, "recover");
    }
  } else {
    walk(w, dt, steered);
  }

  w.pos.x += w.vel.x * dt;
  w.pos.y += w.vel.y * dt;
  // Sliding with nobody to thank for it is their own walk into a mushroom: the edge still holds them.
  if (held || (w.mode !== "roll" && (w.knocked === 0 || w.touchedBy === null))) {
    holdInside(w, limit);
  }
}

/** Turns toward the stick, and pulls the velocity toward what the feet want, as far as they grip. */
function walk(w: Wrestler, dt: number, steered: boolean): void {
  const move = w.mode === "walk" ? SUMO.walk : w.mode === "charge" ? SUMO.charge : null;
  let want = 0;
  if (move && steered && (w.stick.x !== 0 || w.stick.y !== 0)) {
    want = move === SUMO.walk ? SUMO.walk.speed : SUMO.charge.creep;
    const turn = move.turn * dt;
    const off = angleDelta(w.heading, Math.atan2(w.stick.y, w.stick.x));
    w.heading += Math.max(-turn, Math.min(turn, off));
  }
  const knocked = w.knocked > 0;
  const grip = knocked ? SUMO.grip.knocked : SUMO.grip.walk;
  const dx = w.stick.x * want - w.vel.x;
  const dy = w.stick.y * want - w.vel.y;
  const off = Math.hypot(dx, dy);
  const share = off <= grip * dt ? 1 : (grip * dt) / off;
  w.vel.x += dx * share;
  w.vel.y += dy * share;
  w.knocked = Math.max(0, w.knocked - dt);
}

/** Puts a wrestler who is past `limit` back within it and takes away his speed that way. */
export function holdInside(w: Wrestler, { reach, gap }: Limit): void {
  const d = Math.hypot(w.pos.x, w.pos.y);
  if (d > reach) {
    const nx = w.pos.x / d;
    const ny = w.pos.y / d;
    w.pos = { x: nx * reach, y: ny * reach };
    stopToward(w, nx, ny);
  }
  if (sliceGap(w.pos) < gap) {
    const held = keepOff(w.pos, gap);
    const dx = w.pos.x - held.x;
    const dy = w.pos.y - held.y;
    const back = Math.hypot(dx, dy) || 1;
    w.pos = held;
    stopToward(w, dx / back, dy / back);
  }
}

/** Takes away what of his speed goes along the unit vector (nx, ny). */
function stopToward(w: Wrestler, nx: number, ny: number): void {
  const along = Math.max(0, w.vel.x * nx + w.vel.y * ny);
  w.vel.x -= along * nx;
  w.vel.y -= along * ny;
}

/** Drops a wrestler who is out; once clearly gone he stays put. */
export function fall(w: Wrestler, dt: number): void {
  if (w.height <= SUMO.fall.gone) {
    return;
  }
  w.fallSpeed += SUMO.fall.gravity * dt;
  w.height -= w.fallSpeed * dt;
  w.pos.x += w.vel.x * dt;
  w.pos.y += w.vel.y * dt;
}

/** Shortest turn from angle `a` to angle `b`. */
export function angleDelta(a: number, b: number): number {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}
