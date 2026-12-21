import type { Vec2 } from "./track.ts";

export type ItemKind = "banana" | "bomb" | "rocket" | "shield" | "speed";

export interface Controls {
  tilt: number;
  gas: boolean;
  brake: boolean;
}

export interface Kart {
  id: string;
  pos: Vec2;
  heading: number;
  /** Signed, m/s, + forward. */
  speed: number;
  /** Bump velocity, decays. */
  push: Vec2;
  controls: Controls;
  /** Seconds of spin-out left; controls ignored while > 0. */
  spin: number;
  /** Seconds of boost left, from a speed item or a boost pad. */
  boost: number;
  /** Seconds of shield left. */
  shield: number;
  /** Places behind the leader; each one raises top speed on the road (kept by Race). */
  behind: number;
  item: ItemKind | null;
  /** Seconds left airborne after a ramp; no steering or speed change while > 0. */
  air: number;
  /** Seconds left of being thrown by a bomb; controls ignored while > 0. Still on the ground for the rules. */
  hop: number;
  /** Seconds left of a fall into a hole; > 0 while falling. */
  fall: number;
  /** Track position after the last race step (kept by Race). */
  along: number;
  lateral: number;
  lap: number;
  nextCheckpoint: number;
  finishedAt: number | null;
}

export const KART = {
  radius: 1,
  maxSpeed: 24,
  /** Extra top speed per place behind the leader, as a fraction of maxSpeed. */
  catchUp: 0.04,
  /** Places back beyond which catch-up grows no more. */
  catchUpPlaces: 3,
  accel: 18,
  brake: 30,
  reverseMax: 6,
  drag: 8,
  offRoadMax: 12,
  turnLow: 2.4,
  turnHigh: 1.3,
  deadZone: 0.08,
  boostMax: 36,
  spinDrag: 30,
  pushDecay: 6,
};

/** Flight seconds per m/s at launch, fall duration, respawn distance after a hole (m). */
export const JUMP = { airPerSpeed: 0.083, fallTime: 1, respawnAhead: 4 };

/** A bomb hit: push (m/s, travels push / pushDecay metres), speed kept, seconds and height of the hop. */
export const BLAST = { push: 30, keep: 0.25, hopTime: 0.7, hopHeight: 2.2 };

/**
 * On the road: neither airborne nor falling. Ramps, holes, traps and kart bumps act only on
 * grounded karts. Exceptions, which leave out only falling karts: rockets hit airborne karts,
 * airborne karts collect boxes, and items can be used in the air.
 */
export function grounded(k: Kart): boolean {
  return k.air === 0 && k.fall === 0;
}

export function newKart(id: string, pos: Vec2, heading: number): Kart {
  return {
    id,
    pos: { x: pos.x, y: pos.y },
    heading,
    speed: 0,
    push: { x: 0, y: 0 },
    controls: { tilt: 0, gas: false, brake: false },
    spin: 0,
    boost: 0,
    shield: 0,
    behind: 0,
    item: null,
    air: 0,
    hop: 0,
    fall: 0,
    along: 0,
    lateral: 0,
    lap: 0,
    // Karts start just behind the line: crossing it at the start is not a lap.
    nextCheckpoint: 1,
    finishedAt: null,
  };
}

function toward(value: number, target: number, step: number): number {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

function nextSpeed(k: Kart, dt: number): number {
  const { gas, brake } = k.controls;
  if (k.spin > 0) {
    return toward(k.speed, 0, KART.spinDrag * dt);
  }
  if (k.hop > 0) {
    return k.speed;
  }
  if (gas) {
    if (k.speed < 0) {
      return toward(k.speed, 0, KART.brake * dt);
    }
    return k.speed + KART.accel * dt;
  }
  if (brake) {
    return Math.max(-KART.reverseMax, k.speed - KART.brake * dt);
  }
  return toward(k.speed, 0, KART.drag * dt);
}

/** Advances one kart by `dt` seconds of driving. Mutates `k`. */
export function driveKart(k: Kart, dt: number, offRoad: boolean): void {
  if (k.air > 0) {
    // Airborne: the kart keeps its speed and heading.
    k.air = Math.max(0, k.air - dt);
  } else {
    const top = KART.maxSpeed * (1 + KART.catchUp * Math.min(k.behind, KART.catchUpPlaces));
    const cap = k.boost > 0 ? KART.boostMax : offRoad ? KART.offRoadMax : top;
    const speed = nextSpeed(k, dt);
    // Above the cap the kart slows toward it at least at brake rate.
    k.speed = speed > cap ? Math.max(cap, Math.min(speed, k.speed - KART.brake * dt)) : speed;

    if (k.spin <= 0 && k.hop <= 0) {
      const tilt = Math.abs(k.controls.tilt) < KART.deadZone ? 0 : k.controls.tilt;
      const s = Math.abs(k.speed);
      const rate = KART.turnLow + (KART.turnHigh - KART.turnLow) * Math.min(1, s / KART.maxSpeed);
      k.heading += tilt * rate * Math.min(1, s / 4) * Math.sign(k.speed) * dt;
    }
  }

  k.pos.x += (Math.cos(k.heading) * k.speed + k.push.x) * dt;
  k.pos.y += (Math.sin(k.heading) * k.speed + k.push.y) * dt;
  const decay = Math.exp(-KART.pushDecay * dt);
  k.push.x *= decay;
  k.push.y *= decay;

  k.spin = Math.max(0, k.spin - dt);
  k.hop = Math.max(0, k.hop - dt);
  k.boost = Math.max(0, k.boost - dt);
  k.shield = Math.max(0, k.shield - dt);
}
