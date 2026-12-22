import { Quaternion, Vector3 } from "three";
import { SUMO } from "./sumo.ts";
import type { Mode } from "./sumo.ts";

/**
 * How a wrestler holds himself, drawn only. Wrestler space: forward +x, up +y, right +z, the floor
 * at y = 0. Angles in radians: `lean`, `curl`, `nod` tip forward, the `tilt`s to his right, the
 * `twist`s turn left. Hands and feet are targets; the limbs bend to reach them.
 */
export interface Pose {
  /** Hips, off their standing place. */
  hipX: number;
  hipY: number;
  hipZ: number;
  lean: number;
  tilt: number;
  twist: number;
  /** Chest against the hips. */
  curl: number;
  chestTilt: number;
  chestTwist: number;
  /** Belly size, 1 = normal. */
  puff: number;
  /** Head against the chest. */
  headX: number;
  headY: number;
  nod: number;
  headTilt: number;
  footLX: number;
  footLY: number;
  footLZ: number;
  footRX: number;
  footRY: number;
  footRZ: number;
  /** Toes down > 0. */
  toeL: number;
  toeR: number;
  handLX: number;
  handLY: number;
  handLZ: number;
  handRX: number;
  handRY: number;
  handRZ: number;
  /** Whole body about its middle, head first. */
  tumble: number;
}

/** A mode, or sliding after a shove. */
export type PoseKind = Mode | "skid";

export interface PoseInput {
  modeTime: number;
  power: number;
  /** Where in the walk cycle he is, see `walkPhase`; and how much he walks, 0…1. */
  phase: number;
  stride: number;
  /** Seconds, for whatever goes on regardless of movement. */
  clock: number;
  /** Slide in wrestler space, 1 = fast. */
  slideX: number;
  slideZ: number;
}

/** Metres per walk cycle: two steps. */
export const WALK_CYCLE = 2.5;
const TURN = 2 * Math.PI;
/** Falling back up to this far (rad) looks better than nearly a whole turn forward. */
const ROLL_BACK = 0.6 * Math.PI;

const WALK = { lift: 0.24, reach: 0.34, sway: 0.13, rock: 0.15, dip: 0.07 };
/** Shake at full power (m) and its speed (rad/s). */
const SHAKE = { size: 0.032, rate: 52 };
const DIZZY_RATE = 5.2; // rad/s of the stagger
const FLAIL_RATE = 15; // rad/s of the arms

const STAND: Pose = {
  hipX: 0,
  hipY: 0,
  hipZ: 0,
  lean: 0,
  tilt: 0,
  twist: 0,
  curl: 0,
  chestTilt: 0,
  chestTwist: 0,
  puff: 1,
  headX: 0,
  headY: 0,
  nod: 0,
  headTilt: 0,
  footLX: 0.02,
  footLY: 0,
  footLZ: -0.42,
  footRX: 0.02,
  footRY: 0,
  footRZ: 0.42,
  toeL: 0,
  toeR: 0,
  handLX: 0.2,
  handLY: 0.86,
  handLZ: -0.9,
  handRX: 0.2,
  handRY: 0.86,
  handRZ: 0.9,
  tumble: 0,
};
const KEYS = Object.keys(STAND).filter((k): k is keyof Pose => k in STAND);

export function newPose(): Pose {
  return { ...STAND };
}

export function newPoseInput(): PoseInput {
  return { modeTime: 0, power: 0, phase: 0, stride: 0, clock: 0, slideX: 0, slideZ: 0 };
}

export function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Writes the pose `t` of the way from `from` to `to` into `out`, which may be either of them. */
export function blendPose(from: Pose, to: Pose, t: number, out: Pose): Pose {
  for (const k of KEYS) {
    out[k] = from[k] * (1 - t) + to[k] * t;
  }
  return out;
}

/** The walk phase (rad, 0…2π) after `distance` more metres; the right foot swings in its first half. */
export function walkPhase(phase: number, distance: number): number {
  const next = (phase + (distance / WALK_CYCLE) * TURN) % TURN;
  return next < 0 ? next + TURN : next;
}

/** Writes the pose of `kind` into `out`. */
export function poseFor(kind: PoseKind, input: PoseInput, out: Pose): Pose {
  Object.assign(out, STAND);
  POSES[kind](out, input);
  return out;
}

function hands(p: Pose, x: number, y: number, z: number): void {
  p.handLX = p.handRX = x;
  p.handLY = p.handRY = y;
  p.handLZ = -z;
  p.handRZ = z;
}

function feet(p: Pose, x: number, y: number, z: number): void {
  p.footLX = p.footRX = x;
  p.footLY = p.footRY = y;
  p.footLZ = -z;
  p.footRZ = z;
}

const POSES: Record<PoseKind, (p: Pose, i: PoseInput) => void> = {
  walk(p, { phase, stride, clock }) {
    // Breathing, fading out as he gets going.
    const breath = Math.sin(clock * 2.3) * (1 - stride);
    p.puff = 1 + 0.03 * breath;
    p.hipY = 0.01 * breath - 0.02;
    p.headY = 0.012 * breath;
    p.handLY += 0.025 * breath;
    p.handRY += 0.025 * breath;

    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const right = Math.max(0, s);
    const left = Math.max(0, -s);
    // His whole weight goes over the standing foot, and drops as the other one lands.
    p.hipZ = -WALK.sway * s * stride;
    p.tilt = -WALK.rock * s * stride;
    p.hipY += (WALK.dip * Math.abs(s) - 0.05) * stride;
    p.lean = 0.07 * stride;
    p.twist = -0.2 * c * stride;
    p.chestTwist = 0.34 * c * stride;
    p.chestTilt = 0.07 * s * stride;
    p.headTilt = 0.1 * s * stride;
    p.nod = 0.05 * Math.abs(c) * stride;
    p.footRX -= WALK.reach * c * stride;
    p.footLX += WALK.reach * c * stride;
    p.footRY = WALK.lift * right * stride;
    p.footLY = WALK.lift * left * stride;
    p.footRZ += 0.06 * right * stride;
    p.footLZ -= 0.06 * left * stride;
    p.toeR = 0.5 * right * c * stride;
    p.toeL = -0.5 * left * c * stride;
    p.handRX += 0.32 * c * stride;
    p.handLX -= 0.32 * c * stride;
    p.handRY += (0.08 - 0.06 * s) * stride;
    p.handLY += (0.08 + 0.06 * s) * stride;
  },

  charge(p, { power, clock }) {
    // Down into the crouch at once, then sinking back like a spring being pressed.
    const shake = SHAKE.size * power * power;
    p.hipX = -0.06 - 0.16 * power;
    p.hipY = -0.17 - 0.1 * power + 0.5 * shake * Math.sin(clock * SHAKE.rate * 1.3);
    p.hipZ = shake * Math.sin(clock * SHAKE.rate);
    p.lean = 0.42 + 0.16 * power;
    p.curl = 0.1;
    p.tilt = 0.7 * shake * Math.sin(clock * SHAKE.rate * 0.7);
    p.puff = 1 + 0.07 * power;
    p.headY = -0.03 * power;
    p.nod = -0.5 - 0.1 * power;
    feet(p, -0.06, 0, 0.62);
    hands(p, 1.1, 0.86 - 0.12 * power, 0.44);
    p.handLY += shake * Math.sin(clock * SHAKE.rate * 1.1);
    p.handRY += shake * Math.cos(clock * SHAKE.rate * 1.1);
  },

  roll(p) {
    p.hipX = -0.04;
    p.hipY = 0.1;
    p.lean = 0.3;
    p.curl = 0.5;
    // Head back, so the face looks out of the ball and the topknot lies along it.
    p.headX = 0.04;
    p.headY = -0.1;
    p.nod = -0.7;
    feet(p, 0.72, 0.16, 0.34);
    p.toeL = p.toeR = -1.1;
    hands(p, 0.72, 0.8, 0.52);
  },

  recover(p, { modeTime, clock }) {
    // Hands on the knees, a heave, a little too far, and up.
    const t = Math.min(1, modeTime / SUMO.recover);
    const up = smooth(t);
    p.hipY = -0.27 * (1 - up) + 0.05 * Math.sin(Math.PI * smooth(t * 1.4 - 0.4));
    p.hipX = -0.14 * (1 - up);
    p.lean = 0.55 * (1 - up) - 0.12 * Math.sin(Math.PI * smooth(t * 1.4 - 0.4));
    p.nod = 0.3 * (1 - up);
    p.headTilt = 0.22 * Math.sin(clock * 22) * (1 - t);
    feet(p, 0.02, 0, 0.56 - 0.14 * up);
    hands(p, 0.42 - 0.22 * up, 0.5 + 0.36 * up, 0.62 + 0.28 * up);
  },

  slap(p, { modeTime }) {
    // The right palm drives out and comes back.
    const out = Math.sin(Math.PI * Math.min(1, modeTime / SUMO.slap.time));
    p.lean = 0.3 * out;
    p.hipX = 0.12 * out;
    p.chestTwist = -0.5 * out;
    feet(p, 0.02, 0, 0.52);
    p.handRX = 0.2 + 1.1 * out;
    p.handRY = 1.15;
    p.handRZ = 0.9 - 0.6 * out;
  },

  grab(p, { clock }) {
    // Feet wide, both arms up and going round with what they hold.
    p.hipY = -0.1;
    p.lean = -0.12;
    p.chestTwist = 0.25 * Math.sin(clock * FLAIL_RATE);
    feet(p, 0.02, 0, 0.66);
    hands(p, 0.5, 1.85, 0.7);
  },

  held(p, { clock }) {
    // Flat on his back in the air, kicking.
    p.tumble = Math.PI / 2;
    feet(p, 0, 0.14, 0.52);
    p.footRX = 0.25 * Math.sin(clock * FLAIL_RATE);
    p.footLX = -p.footRX;
    hands(p, 0.2, 1.5, 0.9);
  },

  thrown(p, { clock }) {
    p.tumble = Math.PI / 2;
    p.nod = -0.35;
    feet(p, 0, 0.14, 0.52);
    hands(p, 0.4 * Math.cos(clock * FLAIL_RATE), 1.9, 0.86);
  },

  stunned(p, { clock }) {
    const s = Math.sin(clock * DIZZY_RATE);
    const c = Math.cos(clock * DIZZY_RATE);
    p.hipX = 0.1 * c;
    p.hipZ = 0.14 * s;
    p.hipY = -0.07;
    p.lean = 0.24 * c;
    p.tilt = 0.24 * s;
    p.twist = 0.15 * s;
    // The head rolls after the body.
    p.headTilt = 0.4 * Math.sin(clock * DIZZY_RATE - 1.1);
    p.nod = 0.1 + 0.35 * Math.cos(clock * DIZZY_RATE - 1.1);
    feet(p, 0.02, 0, 0.5);
    p.footRY = 0.12 * Math.max(0, -s);
    p.footLY = 0.12 * Math.max(0, s);
    p.handLX = 0.25 + 0.2 * c;
    p.handRX = 0.25 - 0.2 * c;
    p.handLY = 1.02 + 0.16 * s;
    p.handRY = 1.02 - 0.16 * s;
    p.handLZ = -1.02;
    p.handRZ = 1.02;
  },

  out(p, { modeTime, clock }) {
    const a = clock * FLAIL_RATE;
    p.tumble = 1.5 * modeTime;
    p.lean = -0.1;
    p.nod = -0.35;
    p.handRX = 0.4 * Math.cos(a);
    p.handRY = 1.95 + 0.25 * Math.sin(a);
    p.handRZ = 0.86;
    p.handLX = 0.4 * Math.cos(a + 2);
    p.handLY = 1.95 + 0.25 * Math.sin(a + 2);
    p.handLZ = -0.86;
    feet(p, 0, 0.14, 0.52);
    p.footRX = 0.3 * Math.sin(a * 0.8);
    p.footLX = -p.footRX;
    p.toeL = p.toeR = 0.5;
  },

  skid(p, { slideX, slideZ, clock }) {
    // Shoved: the top goes first, the feet drag behind and the arms fight for balance.
    const a = clock * FLAIL_RATE;
    const amount = Math.min(1, Math.hypot(slideX, slideZ));
    p.lean = 0.42 * slideX;
    p.tilt = 0.38 * slideZ;
    p.hipX = -0.1 * slideX;
    p.hipY = -0.08;
    p.nod = 0.3 * slideX;
    p.headTilt = 0.25 * slideZ;
    feet(p, 0.02 - 0.16 * slideX, 0, 0.52);
    p.footLZ -= 0.12 * slideZ;
    p.footRZ -= 0.12 * slideZ;
    // The heels dig in when he goes backward.
    p.toeL = p.toeR = 0.35 * Math.min(0, slideX);
    hands(p, 0.25 - 0.3 * slideX, 1.0 + 0.5 * amount, 1);
    p.handRX += 0.22 * Math.cos(a) * amount;
    p.handRY += 0.2 * Math.sin(a) * amount;
    p.handLX += 0.22 * Math.cos(a + 2.4) * amount;
    p.handLY += 0.2 * Math.sin(a + 2.4) * amount;
  },
};

const axis = new Vector3();
const turn = new Quaternion();

/** Rolls a ball of `radius` over the floor by (dx, dz) without slipping: turns `q` in place. */
export function rollBy(q: Quaternion, dx: number, dz: number, radius: number): Quaternion {
  const distance = Math.hypot(dx, dz);
  if (distance === 0) {
    return q;
  }
  axis.set(dz / distance, 0, -dx / distance);
  return q.premultiply(turn.setFromAxisAngle(axis, distance / radius)).normalize();
}

/**
 * Splits `q` into `rest` times a turn about the side axis, and returns that turn (rad). Taking it
 * to 0 brings him upright the way he was rolling.
 */
export function splitRoll(q: Quaternion, rest: Quaternion): number {
  let roll = 2 * Math.atan2(q.z, q.w);
  roll = roll > Math.PI ? roll - TURN : roll <= -Math.PI ? roll + TURN : roll;
  rest.copy(q).multiply(turn.setFromAxisAngle(axis.set(0, 0, 1), -roll));
  return roll < -ROLL_BACK ? roll + TURN : roll;
}

export interface Spring {
  x: number;
  v: number;
}

/** Pulls a spring back to 0; `rate` in rad/s, `damping` 1 = no overshoot. */
export function stepSpring(s: Spring, rate: number, damping: number, dt: number): void {
  // Short steps keep it stable; what a long frame leaves out nobody sees.
  let left = Math.min(dt, 0.1);
  while (left > 0) {
    const h = Math.min(left, 1 / 120);
    s.v -= (rate * rate * s.x + 2 * damping * rate * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
}

const along = new Vector3();
const out = new Vector3();

/**
 * Bends a limb of halves `upper` and `lower` from `from` toward `to`, its joint on the `pole` side.
 * Writes where the joint and the end come to; a target out of reach is only pointed at.
 */
export function bendLimb(
  from: Vector3,
  to: Vector3,
  upper: number,
  lower: number,
  pole: Vector3,
  joint: Vector3,
  end: Vector3,
): void {
  along.subVectors(to, from);
  const wanted = along.length();
  if (wanted < 1e-6) {
    along.set(0, -1, 0);
  } else {
    along.divideScalar(wanted);
  }
  const reach = Math.max(Math.abs(upper - lower) + 0.02, Math.min((upper + lower) * 0.999, wanted));
  out.copy(pole).addScaledVector(along, -pole.dot(along));
  if (out.lengthSq() < 1e-6) {
    out.set(along.y, -along.x, 0);
  }
  out.normalize();
  const near = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, upper * upper - near * near));
  end.copy(from).addScaledVector(along, reach);
  joint.copy(from).addScaledVector(along, near).addScaledVector(out, off);
}
