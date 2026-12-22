import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vite-plus/test";
import {
  WALK_CYCLE,
  bendLimb,
  blendPose,
  newPose,
  newPoseInput,
  poseFor,
  rollBy,
  splitRoll,
  stepSpring,
  walkPhase,
} from "./wrestlerPose.ts";
import type { PoseInput, PoseKind } from "./wrestlerPose.ts";

const KINDS: Array<PoseKind> = [
  "walk",
  "charge",
  "roll",
  "recover",
  "slap",
  "stunned",
  "grab",
  "held",
  "thrown",
  "out",
  "skid",
];
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, 1);

const poseOf = (kind: PoseKind, input: Partial<PoseInput>) =>
  poseFor(kind, { ...newPoseInput(), ...input }, newPose());

const forward = (angle: number) => rollBy(new Quaternion(), angle, 0, 1);

describe("rolling", () => {
  it("turns by distance over radius", () => {
    const q = new Quaternion();
    for (let i = 0; i < 10; i++) {
      rollBy(q, 0.09, 0, 0.9);
    }
    expect(q.angleTo(new Quaternion())).toBeCloseTo(1);
  });

  it("carries the top of the ball the way it travels, whatever its heading", () => {
    for (const angle of [0, 1, 2.5, -2]) {
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      const top = UP.clone().applyQuaternion(rollBy(new Quaternion(), dx * 0.4, dz * 0.4, 0.8));
      expect(Math.atan2(top.z, top.x)).toBeCloseTo(angle);
      expect(top.y).toBeCloseTo(Math.cos(0.5));
    }
  });

  it("stays as it was without movement", () => {
    expect(rollBy(new Quaternion(), 0, 0, 0.9).equals(new Quaternion())).toBe(true);
  });
});

describe("splitRoll", () => {
  it("splits an orientation into a rest and a roll that rebuild it", () => {
    const q = forward(2).premultiply(new Quaternion().setFromAxisAngle(UP, 0.7));
    const rest = new Quaternion();
    const roll = splitRoll(q, rest);
    const back = rest.clone().multiply(new Quaternion().setFromAxisAngle(SIDE, roll));
    expect(back.angleTo(q)).toBeCloseTo(0);
  });

  it("finishes the turn forward, unless he is barely past upright", () => {
    // Forward is negative about +z, so unwinding a positive angle to 0 rolls on.
    const rest = new Quaternion();
    expect(splitRoll(forward(1.5 * Math.PI), rest)).toBeCloseTo(Math.PI / 2);
    expect(splitRoll(forward(0.8 * Math.PI), rest)).toBeCloseTo(1.2 * Math.PI);
    expect(splitRoll(forward(0.3), rest)).toBeCloseTo(-0.3);
  });
});

describe("walking", () => {
  it("advances one cycle per WALK_CYCLE metres and not at all while still", () => {
    expect(walkPhase(1, 0)).toBe(1);
    expect(walkPhase(0, WALK_CYCLE / 4)).toBeCloseTo(Math.PI / 2);
    expect(walkPhase(0, 100)).toBeLessThan(2 * Math.PI);
  });

  it("keeps the feet where they are while time passes on the spot", () => {
    const input = { ...newPoseInput(), phase: 1, stride: 1 };
    const a = poseFor("walk", input, newPose());
    const b = poseFor("walk", { ...input, clock: 3 }, newPose());
    for (const key of ["footRX", "footRY", "footLX", "footLY"] as const) {
      expect(b[key]).toBe(a[key]);
    }
  });

  it("lifts one foot at a time and leans over the other", () => {
    const right = poseOf("walk", { phase: Math.PI / 2, stride: 1 });
    expect(right.footRY).toBeGreaterThan(0.1);
    expect(right.footLY).toBe(0);
    expect(right.hipZ).toBeLessThan(0);
    const left = poseOf("walk", { phase: 1.5 * Math.PI, stride: 1 });
    expect(left.footLY).toBeCloseTo(right.footRY);
    expect(left.footRY).toBe(0);
    expect(left.hipZ).toBeCloseTo(-right.hipZ);
  });
});

describe("poseFor", () => {
  it.each(KINDS)("has only finite values for %s at time 0", (kind) => {
    const pose = poseFor(kind, newPoseInput(), newPose());
    expect(Object.values(pose).every(Number.isFinite)).toBe(true);
  });

  it("sits deeper and shakes harder as the charge grows", () => {
    expect(poseOf("charge", { power: 1 }).hipY).toBeLessThan(poseOf("charge", { power: 0.2 }).hipY);
    const shake = (power: number) => {
      const z = Array.from(
        { length: 60 },
        (_, i) => poseOf("charge", { power, clock: i / 60 }).hipZ,
      );
      return Math.max(...z) - Math.min(...z);
    };
    expect(shake(1)).toBeGreaterThan(2 * shake(0.4));
  });

  it("starts standing up low and ends near the walking height", () => {
    expect(poseOf("recover", {}).hipY).toBeLessThan(-0.15);
    expect(Math.abs(poseOf("recover", { modeTime: 0.45 }).hipY)).toBeLessThan(0.06);
  });
});

it("blends from one pose to the other", () => {
  const a = newPose();
  const b = poseFor("charge", { ...newPoseInput(), power: 0.5, clock: 1 }, newPose());
  expect(blendPose(a, b, 0, newPose())).toEqual(a);
  expect(blendPose(a, b, 1, newPose())).toEqual(b);
  expect(blendPose(a, b, 0.5, newPose()).lean).toBeCloseTo((a.lean + b.lean) / 2);
});

describe("stepSpring", () => {
  it("overshoots, then settles", () => {
    const s = { x: 0, v: 3 };
    let lowest = 0;
    for (let i = 0; i < 180; i++) {
      stepSpring(s, 16, 0.2, 1 / 60);
      lowest = Math.min(lowest, s.x);
    }
    expect(lowest).toBeLessThan(-0.02);
    expect(Math.abs(s.x)).toBeLessThan(0.01);
  });

  it("stays calm over a long frame", () => {
    const s = { x: 0.2, v: 3 };
    stepSpring(s, 16, 0.2, 2);
    expect(Math.abs(s.x)).toBeLessThan(0.3);
  });
});

describe("bendLimb", () => {
  const from = new Vector3(0, 1, 0);
  const pole = new Vector3(1, 0, 0);
  const joint = new Vector3();
  const end = new Vector3();

  it("reaches the target with both halves at full length, bent toward the pole", () => {
    const to = new Vector3(0, 0.5, 0.1);
    bendLimb(from, to, 0.3, 0.4, pole, joint, end);
    expect(end.distanceTo(to)).toBeCloseTo(0);
    expect(joint.distanceTo(from)).toBeCloseTo(0.3);
    expect(joint.distanceTo(end)).toBeCloseTo(0.4);
    expect(joint.x).toBeGreaterThan(0);
  });

  it("stretches straight toward what is out of reach, and survives a target on the joint", () => {
    bendLimb(from, new Vector3(0, -9, 0), 0.3, 0.4, pole, joint, end);
    expect(from.distanceTo(end)).toBeCloseTo(0.7, 2);
    bendLimb(from, from, 0.3, 0.3, pole, joint, end);
    expect([...joint.toArray(), ...end.toArray()].every(Number.isFinite)).toBe(true);
  });
});
