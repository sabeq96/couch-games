export interface Vec2 {
  x: number;
  y: number;
}

export interface Ship {
  id: string;
  pos: Vec2;
  vel: Vec2;
  /** 0 = right on the TV, growing toward down. */
  heading: number;
  health: number;
  /** The ram bar, 0…1. */
  ram: number;
  ramming: boolean;
  /** Seconds into this ram. */
  ramTime: number;
  /** Seconds left without steering after a bump. */
  stunned: number;
  /** Seconds left until it can fire again. */
  reload: number;
  /** Seconds until it returns, 0 = afloat. */
  sunk: number;
  /** Seconds left in the air. */
  air: number;
  /** Share of its speed the chests on board take. */
  load: number;
  /** Latest input. */
  stick: Vec2;
  /** Where a held A is dragged, null = not dragged. */
  aim: Vec2 | null;
  aiming: boolean;
  /** How it was one step ago; only for drawing. */
  before: { x: number; y: number; heading: number };
}

const DEG = Math.PI / 180;

// Metres, seconds, radians.
export const PIRATES = {
  step: 1 / 120,
  countdown: 3,
  /** Points that fill the bar. */
  goal: 300,
  /** s a chest hops before it can be taken. */
  land: 1.6,
  radius: 1.2,
  health: 6,
  /** Until a sunk ship is back. */
  return: 2,
  /** Any speed after a bump. */
  maxSpeed: 22,
  /** `grip` = how fast (m/s²) the velocity follows the bow: less slides more. */
  sail: { speed: 8, turn: 3.5, grip: 11 },
  /** `least` = share of the bar a press takes, `full` = s a full bar lasts, `refill` = s to fill it. */
  ram: {
    least: 0.25,
    full: 2,
    refill: 6,
    speed: 18,
    turn: 1.8,
    /** A ram hits what is this close to the bow, either way. */
    bow: 60 * DEG,
    /** Speed at which the rammer goes back. */
    bounce: 7,
  },
  /** `arc` = how wide each side fires. */
  shot: {
    reload: 1.5,
    speed: 14,
    range: 14,
    radius: 0.35,
    damage: 1,
    push: 3,
    stun: 0.1,
    arc: 90 * DEG,
  },
  /** What a ram does, from sailing speed to full ram speed; `damageAt` = m/s for 2 and for 3. */
  hit: { push: [6, 14], stun: [0.25, 0.5], damageAt: [11, 15] },
  /** `keep` = share of the speed left after a bounce; slower than `soft` into it does not bounce. */
  island: { keep: 0.9, stun: 0.2, soft: 3 },
  current: { speed: 4 },
  /** Comes `every` s; `push` = how fast it carries what is on the `width` m behind its front. */
  wave: { every: 30, warning: 3, speed: 14, width: 5, push: 8 },
  /** Comes after a while within `every`; `ahead` = chance that it waits where a ship is going. */
  whale: { every: [12, 20], warning: 2, radius: 3.2, air: 1, ahead: 0.6 },
};

export function newShip(id: string): Ship {
  return {
    id,
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    heading: 0,
    health: PIRATES.health,
    ram: 1,
    ramming: false,
    ramTime: 0,
    stunned: 0,
    reload: 0,
    sunk: 0,
    air: 0,
    load: 0,
    stick: { x: 0, y: 0 },
    aim: null,
    aiming: false,
    before: { x: 0, y: 0, heading: 0 },
  };
}

/** Keeps how `ship` is now as the moment before the next step. */
export function remember(ship: Ship): void {
  ship.before = { x: ship.pos.x, y: ship.pos.y, heading: ship.heading };
}

/** Shortest turn from angle `a` to angle `b`. */
export function angleDelta(a: number, b: number): number {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

/** The absolute angle a shot leaves at; `nearest` = the nearest other ship, for a tap. */
export function fireAngle(ship: Ship, nearest: Vec2 | null): number {
  const toward = ship.aim ?? (nearest && { x: nearest.x - ship.pos.x, y: nearest.y - ship.pos.y });
  const off = toward ? angleDelta(ship.heading, Math.atan2(toward.y, toward.x)) : 0;
  const side = off < 0 ? -1 : 1;
  const half = PIRATES.shot.arc / 2;
  const size = ship.aim
    ? Math.min(Math.PI / 2 + half, Math.max(Math.PI / 2 - half, Math.abs(off)))
    : Math.PI / 2;
  return ship.heading + side * size;
}

export function ramDamage(speed: number): 1 | 2 | 3 {
  const [two, three] = PIRATES.hit.damageAt;
  return speed < two ? 1 : speed < three ? 2 : 3;
}

/** Takes the least a ram costs; without that much in the bar nothing happens. */
export function startRam(ship: Ship): void {
  if (ship.ram >= PIRATES.ram.least) {
    ship.ram -= PIRATES.ram.least;
    ship.ramming = true;
    ship.ramTime = 0;
  }
}

/** Runs a ship's timers, steers it and moves it for `dt`. */
export function sail(ship: Ship, dt: number): void {
  const { ram } = PIRATES;
  ship.reload = Math.max(0, ship.reload - dt);
  ship.air = Math.max(0, ship.air - dt);
  if (ship.ramming) {
    ship.ramTime += dt;
    // The press has already paid for the first part.
    if (ship.ramTime > ram.least * ram.full) {
      ship.ram = Math.max(0, ship.ram - dt / ram.full);
      ship.ramming = ship.ram > 0;
    }
  } else {
    ship.ram = Math.min(1, ship.ram + dt / ram.refill);
  }

  if (ship.stunned > 0) {
    ship.stunned = Math.max(0, ship.stunned - dt);
  } else if (ship.air === 0) {
    steer(ship, dt);
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;
}

/** Turns toward the stick, and pulls the velocity toward the bow as far as the ship grips. */
function steer(ship: Ship, dt: number): void {
  const { sail: sailing, ram } = PIRATES;
  const { stick } = ship;
  const push = Math.hypot(stick.x, stick.y);
  if (push > 0) {
    const turn = (ship.ramming ? ram.turn : sailing.turn) * dt;
    const off = angleDelta(ship.heading, Math.atan2(stick.y, stick.x));
    ship.heading += Math.max(-turn, Math.min(turn, off));
  }
  const speed =
    (1 - ship.load) *
    (ship.ramming
      ? sailing.speed + (ram.speed - sailing.speed) * Math.min(1, ship.ramTime / ram.full)
      : sailing.speed * push);
  const dx = Math.cos(ship.heading) * speed - ship.vel.x;
  const dy = Math.sin(ship.heading) * speed - ship.vel.y;
  const share = Math.min(1, (sailing.grip * dt) / (Math.hypot(dx, dy) || 1));
  ship.vel.x += dx * share;
  ship.vel.y += dy * share;
}
