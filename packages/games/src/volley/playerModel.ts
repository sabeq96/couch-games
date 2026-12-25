import { Color, Group, Mesh, MeshStandardMaterial } from "three";
import type { Team } from "./court.ts";
import type { Part } from "../stl.ts";
import { PLAYER } from "./player.ts";
import type { Mode } from "./player.ts";

// The gummy bear: a body, a head with its face, two arms and two legs, and how they are held. The
// models face +z, with their feet at the origin; an arm or a leg has its joint at its own origin and
// hangs down.

/** m from the middle and up, as the models were made. */
const SHOULDER = { x: 0.3, y: 0.92 };
const HIP = { x: 0.16, y: 0.5 };
/** A sweet shines, and light seems to come through it. */
const JELLY = { roughness: 0.22, glow: 0.22, face: 0.35 };
/** How far they turn from the camera toward the net, so that both the face and the side show. */
const FACING = 0.2 * Math.PI;
/** m above the sand of the middle of someone lying on it, and of the hop into a dive. */
const LIE = 0.3;
const HOP = 0.35;
/** Radians of the walking cycle per metre, and how far the legs and arms swing in it. */
const WALK = { stride: 4.5, legs: 0.7, arms: 0.6 };
/**
 * Standing still, every `every` s it makes one little bob that takes `time` s: `height` of its own
 * stretched, its arms lifted by `arms` radians.
 */
const IDLE = { every: 3.2, time: 0.45, height: 0.05, arms: 0.3 };
/** How much shorter and how much wider a full squash makes it. */
const SQUASH = { low: 0.25, wide: 0.18 };

export interface Posture {
  mode: Mode;
  /** 0 on its feet … 1 lying on the sand, in between as it goes down or gets up. */
  lean: number;
  /** Metres walked so far, and how much of a walk this is, 0…1. */
  walked: number;
  walking: number;
  /** Going to hit: the arm is drawn up. */
  armed: boolean;
  /** 1 as a hit lands, down to 0. */
  swing: number;
  /** 1 as it bumps the ball, down to 0. */
  bump: number;
  /** 1 as it lands on the sand, down to 0. */
  squash: number;
  /** Which way a dive or a fall went. */
  heading: { x: number; z: number };
  /** Seconds, each bear's own so that they do not move as one. */
  time: number;
}

export interface PlayerModel {
  group: Group;
  /** Stands it at `x`, `y`, `z`, held as `posture` says. */
  pose(x: number, y: number, z: number, posture: Posture): void;
  dispose(): void;
}

/** `parts` are of the `gummy_bear` model; their geometries stay the caller's to free. */
export function createPlayerModel(
  parts: ReadonlyMap<string, Part>,
  color: string,
  team: Team,
): PlayerModel {
  const group = new Group();
  group.rotation.order = "YXZ";
  const jelly = (tint: Color): MeshStandardMaterial =>
    new MeshStandardMaterial({
      color: tint,
      emissive: tint,
      emissiveIntensity: JELLY.glow,
      roughness: JELLY.roughness,
      metalness: 0,
    });
  const whole = jelly(new Color(color));
  const dark = jelly(new Color(color).multiplyScalar(JELLY.face));
  const part = (name: string, material = whole): Mesh => {
    const mesh = new Mesh(parts.get(name)!.geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  part("body");
  part("head");
  part("face", dark);
  const limb = (name: string, joint: { x: number; y: number }, side: number): Mesh => {
    const mesh = part(name);
    mesh.position.set(side * joint.x, joint.y, 0);
    return mesh;
  };
  const sides = [-1, 1];
  const arms = sides.map((s) => limb("arm", SHOULDER, s));
  const legs = sides.map((s) => limb("leg", HIP, s));
  /** The hand on the camera's side hits. */
  const hand = team === "left" ? -1 : 1;
  const facing = team === "left" ? FACING : -FACING;

  return {
    group,
    pose(x, y, z, { mode, lean, walked, walking, armed, swing, bump, squash, heading, time }) {
      // 0 between bobs, up to 1 and back during one.
      const since = time % IDLE.every;
      const bob =
        mode === "stand" && since < IDLE.time
          ? Math.sin((Math.PI * since) / IDLE.time) * (1 - walking)
          : 0;
      const stretch = bob * IDLE.height;
      // Tipping over onto its front, head the way it went, turning to it as it goes.
      const along = Math.atan2(heading.x, heading.z) - facing;
      const yaw = facing + Math.atan2(Math.sin(along), Math.cos(along)) * lean;
      const half = (PLAYER.height / 2) * lean;
      const hop = mode === "dive" ? Math.sin(Math.PI * lean) * HOP : 0;
      group.position.set(x - heading.x * half, y + LIE * lean + hop, z - heading.z * half);
      group.rotation.set((Math.PI / 2) * lean, yaw, 0);
      // Lying, its own front is down, so that is what gets pressed flat.
      const wide = 1 + SQUASH.wide * Math.max(squash, lean) - stretch / 2;
      group.scale.set(
        wide,
        1 - SQUASH.low * squash * (1 - lean) + stretch,
        (1 + SQUASH.wide * squash) * (1 - lean) + (1 - SQUASH.low) * lean - stretch / 2,
      );
      const step = Math.sin(walked * WALK.stride) * walking;
      sides.forEach((side, i) => {
        // `lift` swings a limb forward and up; `out` away from the body.
        let lift = -side * step * WALK.arms;
        let out = 0.3;
        let leg = side * step * WALK.legs;
        let apart = 0;
        if (mode === "air") {
          [lift, out, leg] = [2.4, 0.6, -0.35 - 0.25 * (side + 1)];
          if (side === hand && armed) {
            [lift, out] = [3.5, 0.6];
          }
        } else if (mode === "dive") {
          [lift, out, leg] = [2.9, 0.45, 0];
        } else if (mode === "down") {
          [lift, out, leg, apart] = [0.3, 1.6, 0, 0.35];
        }
        if (mode === "stand" && bump > 0) {
          // Both arms up to meet it.
          lift += 2.6 * bump;
        }
        if (mode === "stand" && side === hand && armed) {
          // Up already: they will jump for it.
          [lift, out] = [3.5, 0.6];
        }
        if (side === hand && swing > 0) {
          [lift, out] = [0.7 + 2 * swing, 0.3];
        }
        arms[i].rotation.set(-lift, 0, side * (out + bob * IDLE.arms));
        legs[i].rotation.set(-leg, 0, side * apart);
      });
    },
    dispose() {
      whole.dispose();
      dark.dispose();
    },
  };
}
