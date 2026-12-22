export interface Vec2 {
  x: number;
  y: number;
}

export type Mode = "walk" | "charge" | "roll" | "recover" | "dizzy" | "out";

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
  /** Seconds of poor grip left after a shove. */
  knocked: number;
  /** Seconds left. */
  giant: number;
  spikes: number;
  /** 0 on the platform, negative once falling. */
  height: number;
  fallSpeed: number;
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

export interface Stats {
  knockouts: number;
  /** Bounces off drums. */
  drums: number;
  /** Falls nobody gets credit for. */
  selfOuts: number;
  pickups: number;
  /** Hits stopped with a front guard or spikes. */
  blocked: number;
}

// Metres, seconds, radians. A wrestler's mass is 1; the `mass` values multiply it.
export const SUMO = {
  step: 1 / 120,
  countdown: 3,
  roundEnd: 2.5,
  wins: 3,
  radius: 1.2,
  startRadius: 5.75,
  /** Any speed after a shove or a bounce. */
  maxSpeed: 22,
  walk: { speed: 4, turn: 10 },
  /** `full` = s to full power; held past `dizzyAfter` he gets dizzy. */
  charge: { creep: 0.6, turn: 5, full: 1, dizzyAfter: 1.5 },
  launch: { min: 8, max: 18 },
  roll: { drag: 11, endSpeed: 3.5 },
  recover: 0.45,
  dizzy: 1.2,
  dizzyMass: 0.6,
  /** Hits from within `angle` of a charging wrestler's heading are blocked. */
  guard: { angle: (70 * Math.PI) / 180, mass: 8, bounce: 0.5 },
  /** How fast (m/s²) feet can change the velocity: normally, after a shove, on ice. */
  grip: { walk: 30, knocked: 8.5, ice: 4 },
  /** Contacts slower than `minSpeed` only push. `bounce` = share of the speed that comes back. */
  shove: { minSpeed: 1, bounce: 0.2 },
  /** Walking stops this far inside the edge. */
  rim: 0.3,
  fall: { gravity: 25, gone: -30 },
  credit: 4,
  drum: { radius: 1.05, bounce: 1.15, turn: 0.35 },
  /** Ring drop times, warning before each, then how long the core takes to crumble away. */
  platform: { drops: [15, 27, 39], warning: 3, crumble: 15 },
  /** `margin` keeps a new pickup off the edge, `clear` away from wrestlers. */
  pickup: { every: 8, max: 2, radius: 0.6, margin: 1, clear: 2.5 },
  giant: { time: 5, scale: 1.3, mass: 2.5, turn: 0.4 },
  spikes: { time: 4, mass: 1000, bounce: 0.6 },
  ice: { time: 6, radius: 2.7 },
  /** Push speed next to the blast and at its edge. */
  shockwave: { radius: 5.6, near: 11, far: 5 },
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
    knocked: 0,
    giant: 0,
    spikes: 0,
    height: 0,
    fallSpeed: 0,
    touchedBy: null,
    touchedLeft: 0,
    before: { x: 0, y: 0, height: 0, heading: 0, power: 0 },
  };
}

export function radiusOf(w: Wrestler): number {
  return SUMO.radius * (w.giant > 0 ? SUMO.giant.scale : 1);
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

/** Free to start a charge: a shove, spikes or another move prevents it. */
export function canCharge(w: Wrestler): boolean {
  return w.mode === "walk" && w.knocked === 0 && w.spikes === 0;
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
  return w.spikes > 0 || (w.mode === "charge" && facing >= Math.cos(SUMO.guard.angle));
}

/** How hard `w` is to push; `guarding` as told by `guards`. */
export function massOf(w: Wrestler, guarding: boolean): number {
  if (guarding && w.spikes > 0) {
    return SUMO.spikes.mass;
  }
  return (
    (w.giant > 0 ? SUMO.giant.mass : 1) *
    (w.mode === "dizzy" ? SUMO.dizzyMass : 1) *
    (guarding ? SUMO.guard.mass : 1)
  );
}

/** Applies a shove: caps the speed, breaks an unguarded charge, and takes his grip while he slides. */
export function shove(w: Wrestler, dvx: number, dvy: number, guarding: boolean): void {
  w.vel.x += dvx;
  w.vel.y += dvy;
  capSpeed(w);
  if (w.mode === "charge" && !guarding) {
    setMode(w, "walk");
  }
  if (w.mode !== "roll" && w.spikes === 0) {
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

/**
 * Moves a wrestler on the platform for `dt`. `steered` = he obeys the stick (only during a fight),
 * `limit` = how far from the centre his own power may take him, `held` = also in a roll.
 */
export function drive(
  w: Wrestler,
  dt: number,
  limit: number,
  onIce: boolean,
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
    walk(w, dt, onIce, steered);
  }

  w.pos.x += w.vel.x * dt;
  w.pos.y += w.vel.y * dt;
  if (held || (w.mode !== "roll" && w.knocked === 0)) {
    holdInside(w, limit);
  }
}

/** Turns toward the stick, and pulls the velocity toward what the feet want, as far as they grip. */
function walk(w: Wrestler, dt: number, onIce: boolean, steered: boolean): void {
  const move = w.mode === "walk" ? SUMO.walk : w.mode === "charge" ? SUMO.charge : null;
  let want = 0;
  if (move && steered && (w.stick.x !== 0 || w.stick.y !== 0)) {
    want = move === SUMO.walk ? SUMO.walk.speed : SUMO.charge.creep;
    const turn = move.turn * (w.giant > 0 ? SUMO.giant.turn : 1) * dt;
    const off = angleDelta(w.heading, Math.atan2(w.stick.y, w.stick.x));
    w.heading += Math.max(-turn, Math.min(turn, off));
  }
  const knocked = w.knocked > 0;
  const grip = onIce ? SUMO.grip.ice : knocked ? SUMO.grip.knocked : SUMO.grip.walk;
  const dx = w.stick.x * want - w.vel.x;
  const dy = w.stick.y * want - w.vel.y;
  const off = Math.hypot(dx, dy);
  const share = off <= grip * dt ? 1 : (grip * dt) / off;
  w.vel.x += dx * share;
  w.vel.y += dy * share;
  // Ice stretches the slide, so it stretches the time without grip as well.
  w.knocked = Math.max(0, w.knocked - (dt * grip) / (knocked ? SUMO.grip.knocked : grip));
}

/** Puts a wrestler further out than `limit` back on it and takes away his outward speed. */
export function holdInside(w: Wrestler, limit: number): void {
  const d = Math.hypot(w.pos.x, w.pos.y);
  if (d <= limit) {
    return;
  }
  const nx = w.pos.x / d;
  const ny = w.pos.y / d;
  w.pos = { x: nx * limit, y: ny * limit };
  const outward = Math.max(0, w.vel.x * nx + w.vel.y * ny);
  w.vel.x -= outward * nx;
  w.vel.y -= outward * ny;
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
