import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import type { Scene } from "three";
import { PALETTE } from "@couch/theme";
import { BALL } from "./ball.ts";
import type { Vec3 } from "./ball.ts";
import { drawnBall } from "./drawn.ts";
import { HOOKS } from "./hooks.ts";
import type { VolleyMatch } from "./match.ts";

/** A halo `size` balls wide, and `length` frames of trail that shrink toward its end. */
const GLOW = { size: 1.6, opacity: 0.45, length: 10 };

export interface Fx {
  update(): void;
  dispose(): void;
}

/** The glow round a hot ball, or a super one, and the trail behind it. */
export function createFx(scene: Scene, match: VolleyMatch): Fx {
  const group = new Group();
  scene.add(group);
  const geometry = new SphereGeometry(BALL.radius, 16, 12);
  const materials = Array.from(
    { length: GLOW.length },
    (_, i) =>
      new MeshBasicMaterial({
        transparent: true,
        opacity: GLOW.opacity * (1 - i / GLOW.length),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
  );
  /** The first is the halo, on the ball; each other one is where the ball was a frame before. */
  const puffs = materials.map((material) => new Mesh(geometry, material));
  group.add(...puffs);
  const past: Array<Vec3> = [];

  return {
    update() {
      const hot = match.crossings >= HOOKS.hotAt;
      group.visible = match.phase === "rally" && (match.superBall || hot);
      if (!group.visible) {
        past.length = 0;
        return;
      }
      past.unshift(drawnBall(match, { x: 0, y: 0, z: 0 }));
      past.length = Math.min(past.length, GLOW.length);
      puffs.forEach((puff, i) => {
        const at = past[i];
        puff.visible = at !== undefined;
        if (at) {
          puff.position.set(at.x, at.y, at.z);
          puff.scale.setScalar(GLOW.size * (1 - i / GLOW.length));
          puff.material.color.set(match.superBall ? PALETTE.gold : PALETTE.amber);
        }
      });
    },
    dispose() {
      scene.remove(group);
      geometry.dispose();
      for (const material of materials) {
        material.dispose();
      }
    },
  };
}
