import { PIRATES } from "./config.ts";

export { PIRATES };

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
  /** Seconds left without steering after a ram. */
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

/** What is known of a ship that others aim at. */
type Foe = Pick<Ship, "pos" | "vel">;

/** The ways in which something as fast as `speed` meets those `foes` nearer than `far`, if they sail on. */
function meetings(from: Vec2, speed: number, foes: ReadonlyArray<Foe>, far: number) {
  return foes.flatMap(({ pos, vel }) => {
    let there = pos;
    let away = 0;
    // Each round corrects for how far the foe gets in the time found by the one before.
    for (let i = 0; i < 4; i++) {
      away = Math.hypot(there.x - from.x, there.y - from.y);
      const time = Math.max(0, away - PIRATES.radius) / speed;
      there = { x: pos.x + vel.x * time, y: pos.y + vel.y * time };
    }
    return away < far ? [{ away, angle: Math.atan2(there.y - from.y, there.x - from.x) }] : [];
  });
}

/** `angle`, or the way to the ship in `ways` closest to it when its side is no further off than `help`. */
function helped(angle: number, ways: ReturnType<typeof meetings>, help: number): number {
  const off = (way: (typeof ways)[number]) =>
    Math.abs(angleDelta(angle, way.angle)) - Math.atan(PIRATES.radius / way.away);
  const [best] = ways.filter((w) => off(w) <= help).sort((a, b) => off(a) - off(b));
  return best ? best.angle : angle;
}

/** The angle closest to `angle` at which the ship can fire: only from its sides. */
function fromSide(ship: Ship, angle: number): number {
  const off = angleDelta(ship.heading, angle);
  const half = PIRATES.shot.arc / 2;
  const size = Math.min(Math.PI / 2 + half, Math.max(Math.PI / 2 - half, Math.abs(off)));
  return ship.heading + (off < 0 ? -size : size);
}

/**
 * The absolute angle a shot leaves at. Dragged, it goes there, or to a ship close to that; else to
 * where the nearest of `foes` that a side can reach will be.
 */
export function fireAngle(ship: Ship, foes: ReadonlyArray<Foe>): number {
  const { speed, range, help } = PIRATES.shot;
  const all = meetings(ship.pos, speed, foes, Infinity).sort((a, b) => a.away - b.away);
  const ways = all.filter(
    (w) =>
      w.away < range + PIRATES.radius &&
      Math.abs(angleDelta(w.angle, fromSide(ship, w.angle))) < 1e-6,
  );
  if (ship.aim) {
    return helped(fromSide(ship, Math.atan2(ship.aim.y, ship.aim.x)), ways, help);
  }
  const nearest = ways.at(0) ?? all.at(0);
  return nearest ? fromSide(ship, nearest.angle) : ship.heading + Math.PI / 2;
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

/** Runs a ship's timers, steers it and moves it for `dt`; it may ram the `foes`. */
export function sail(ship: Ship, dt: number, foes: ReadonlyArray<Foe> = []): void {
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
    steer(ship, dt, foes);
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;
}

/** Turns toward the stick, and pulls the velocity toward the bow as far as the ship grips. */
function steer(ship: Ship, dt: number, foes: ReadonlyArray<Foe>): void {
  const { sail: sailing, ram } = PIRATES;
  const { stick } = ship;
  const push = Math.hypot(stick.x, stick.y);
  let way = push > 0 ? Math.atan2(stick.y, stick.x) : ship.heading;
  if (ship.ramming) {
    const speed = Math.max(sailing.speed, Math.hypot(ship.vel.x, ship.vel.y));
    way = helped(way, meetings(ship.pos, speed, foes, ram.near), ram.help);
  }
  const { turn, grip } = ship.ramming ? ram : sailing;
  const off = angleDelta(ship.heading, way);
  ship.heading += Math.max(-turn * dt, Math.min(turn * dt, off));
  const speed =
    (1 - ship.load) *
    (ship.ramming
      ? sailing.speed + (ram.speed - sailing.speed) * Math.min(1, ship.ramTime / ram.full)
      : sailing.speed * push);
  const dx = Math.cos(ship.heading) * speed - ship.vel.x;
  const dy = Math.sin(ship.heading) * speed - ship.vel.y;
  const share = Math.min(1, (grip * dt) / (Math.hypot(dx, dy) || 1));
  ship.vel.x += dx * share;
  ship.vel.y += dy * share;
}
