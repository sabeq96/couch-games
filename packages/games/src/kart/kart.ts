import type { Vec2 } from "./track.ts";
import { angleDelta } from "./track.ts";
import { KART, DRIFT, BRAKE, HELP, JUMP, BLAST } from "./config.ts";

export { KART, DRIFT, BRAKE, HELP, JUMP, BLAST };

export type ItemKind = "banana" | "bomb" | "rocket" | "shield" | "speed";

export interface Controls {
  /** −1…1, + turns right. */
  steer: number;
  gas: boolean;
  brake: boolean;
}

export interface Kart {
  id: string;
  pos: Vec2;
  /** The way it goes, rad. */
  heading: number;
  /** Signed, m/s, + forward. */
  speed: number;
  /** The side it is drifting to; 0 while its wheels grip. */
  drift: -1 | 0 | 1;
  /** Rad its nose points further into the turn than it goes: only drawn. */
  slip: number;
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
  /** Seconds the current flight lasts in all. */
  flight: number;
  /** Seconds left of being thrown by a bomb; controls ignored while > 0. Still on the ground for the rules. */
  hop: number;
  /** Seconds left of a fall into a hole; > 0 while falling. */
  fall: number;
  /** Track position after the last race step (kept by Race). */
  along: number;
  lateral: number;
  /** Metres along the shortcut board; null on the road (kept by Race). */
  cut: number | null;
  lap: number;
  nextCheckpoint: number;
  finishedAt: number | null;
}

/**
 * On the road: neither airborne nor falling. Ramps, the hole, traps, the paw and kart bumps act only
 * on grounded karts. Exceptions, which leave out only falling karts: rockets hit airborne karts,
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
    drift: 0,
    slip: 0,
    push: { x: 0, y: 0 },
    controls: { steer: 0, gas: false, brake: false },
    spin: 0,
    boost: 0,
    shield: 0,
    behind: 0,
    item: null,
    air: 0,
    flight: 0,
    hop: 0,
    fall: 0,
    along: 0,
    lateral: 0,
    cut: null,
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
  if (gas && k.drift !== 0) {
    return k.speed - DRIFT.slow * dt;
  }
  if (gas) {
    if (k.speed < 0) {
      return toward(k.speed, 0, KART.brake * dt);
    }
    return k.speed + KART.accel * dt;
  }
  if (brake) {
    const slow = k.speed > 0 ? BRAKE.slow : KART.brake;
    return Math.max(-KART.reverseMax, k.speed - slow * dt);
  }
  return toward(k.speed, 0, KART.drag * dt);
}

function nextDrift(k: Kart): Kart["drift"] {
  const { steer, brake } = k.controls;
  if (!brake || Math.abs(steer) < DRIFT.on || k.spin > 0 || k.hop > 0) {
    return 0;
  }
  const side = steer > 0 ? 1 : -1;
  return k.speed >= (side === k.drift ? DRIFT.end : DRIFT.speed) ? side : 0;
}

/** Rad/s a kart turns at full stick, by its speed: gentler when fast. */
export function turnRate(speed: number): number {
  const s = Math.abs(speed);
  const rate = KART.turnLow + (KART.turnHigh - KART.turnLow) * Math.min(1, s / KART.maxSpeed);
  return rate * Math.min(1, s / 4) * Math.sign(speed);
}

/** How much of its turn a kart gets with a player's help, on a road that goes `way` rad. */
export function helpedTurn(k: Kart, way: number): number {
  const off = angleDelta(way, k.heading);
  const wide = k.cut === null ? HELP.wide : HELP.boardWide;
  return off * k.controls.steer > 0 && Math.abs(off) > wide ? HELP.share : 1;
}

/** Straightens a kart whose player steers nowhere along the road, which goes `way` rad. */
export function straighten(k: Kart, way: number, dt: number): void {
  const off = angleDelta(k.heading, way);
  const idle = Math.abs(k.controls.steer) < KART.deadZone && k.spin <= 0 && k.hop <= 0;
  if (idle && grounded(k) && k.speed > 0 && Math.abs(off) < HELP.within) {
    k.heading += Math.max(-HELP.turn * dt, Math.min(HELP.turn * dt, off));
  }
}

/** Advances one kart by `dt` seconds of driving, turning `turn` times as hard. Mutates `k`. */
export function driveKart(k: Kart, dt: number, offRoad: boolean, turn = 1): void {
  if (k.air > 0) {
    // Airborne: the kart keeps its speed and heading.
    k.air = Math.max(0, k.air - dt);
  } else {
    const top = KART.maxSpeed * (1 + KART.catchUp * Math.min(k.behind, KART.catchUpPlaces));
    const cap = k.boost > 0 ? KART.boostMax : offRoad ? KART.offRoadMax : top;
    const speed = nextSpeed(k, dt);
    // Above the cap the kart slows toward it at least at brake rate.
    k.speed = speed > cap ? Math.max(cap, Math.min(speed, k.speed - KART.brake * dt)) : speed;

    k.drift = nextDrift(k);
    k.slip = toward(k.slip, k.drift * DRIFT.slip, (DRIFT.slip / DRIFT.ease) * dt);
    if (k.spin <= 0 && k.hop <= 0) {
      const steer = Math.abs(k.controls.steer) < KART.deadZone ? 0 : k.controls.steer;
      k.heading += steer * turnRate(k.speed) * (k.drift === 0 ? 1 : DRIFT.turn) * turn * dt;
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
