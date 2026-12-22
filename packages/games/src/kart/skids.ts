import { Color, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";
import { BufferGeometry } from "three";
import type { Scene } from "three";
import { PALETTE } from "@couch/theme";
import type { Kart } from "./kart.ts";
import { KART, grounded } from "./kart.ts";
import { OVER_GROUND } from "./mesh.ts";
import type { P3 } from "./mesh.ts";
import type { Race } from "./race.ts";
import { roadHeight } from "./terrain.ts";
import { TRACK, inGap } from "./track.ts";

const PIECES = 1200; // the oldest marks go first
const STEP = 0.7; // m between pieces
const WIDTH = 0.3; // m
const ON_RAMP = 0.05; // m above the road where marks stop

export interface Skids {
  update(lifts: ReadonlyArray<number>): void;
  dispose(): void;
}

/** Sliding hard enough to leave rubber: in a spin, a tight turn at speed, or braking. */
function sliding(k: Kart): boolean {
  const fast = k.speed / KART.maxSpeed;
  const hard = Math.abs(k.controls.tilt) > 0.75 && fast > 0.7;
  return (k.spin > 0 && fast > 0.1) || hard || (k.controls.brake && fast > 0.35);
}

/** Dark tyre marks that stay on the road behind sliding karts. */
export function createSkids(scene: Scene, race: Race): Skids {
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(PIECES * 18), 3);
  positions.setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  const material = new MeshBasicMaterial({
    color: new Color(PALETTE.wood),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    ...OVER_GROUND,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1; // before smoke and light pools
  scene.add(mesh);

  /** Where each rear wheel's last piece ended, while it still slides. */
  const ends = race.karts.map((): Array<{ left: P3; right: P3 } | null> => [null, null]);
  let next = 0;
  return {
    update(lifts) {
      race.karts.forEach((k, i) => {
        const marks =
          sliding(k) &&
          grounded(k) &&
          k.hop === 0 &&
          lifts[i] < ON_RAMP &&
          inGap(k.along) === null &&
          Math.abs(k.lateral) < TRACK.width / 2;
        if (!marks) {
          ends[i] = [null, null];
          return;
        }
        const [c, s] = [Math.cos(k.heading), Math.sin(k.heading)];
        const y = roadHeight(k.along) + 0.05;
        const at = (right: number): P3 => [
          k.pos.x - c * 0.78 - s * right,
          y,
          k.pos.y - s * 0.78 + c * right,
        ];
        [-0.76, 0.76].forEach((wheel, w) => {
          const now = { left: at(wheel - WIDTH / 2), right: at(wheel + WIDTH / 2) };
          const last = ends[i][w];
          const gone = last
            ? Math.hypot(now.left[0] - last.left[0], now.left[2] - last.left[2])
            : 0;
          if (last && gone < STEP) {
            return;
          }
          ends[i][w] = now;
          if (last && gone < 4) {
            // Wound to face up.
            const corners = [last.left, last.right, now.right, last.left, now.right, now.left];
            positions.array.set(corners.flat(), next * 18);
            positions.needsUpdate = true;
            next = (next + 1) % PIECES;
          }
        });
      });
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
