import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import type { Scene } from "three";
import { PALETTE } from "@couch/theme";
import { BALL } from "./ball.ts";
import type { Vec3 } from "./ball.ts";
import { drawnBall } from "./drawn.ts";
import { HOOKS } from "./hooks.ts";
import type { VolleyMatch } from "./match.ts";

/** A halo `size` balls wide, and `length` frames of trail that shrink toward its end. */
const GLOW = { size: 1.6, opacity: 0.55, length: 10 };
/** A ball hit at the best moment burns bigger. */
const FIRE = 2.1;
/** The sand a slide throws up: `count` grains, `each` of them a step, `life` s, m/s off the diver. */
const SPRAY = { count: 90, each: 3, life: 0.6, size: 0.1, up: 4, out: 2, gravity: 12 };

export interface Fx {
  /** `dt` = seconds of the match in this frame. */
  update(dt: number): void;
  dispose(): void;
}

/** The glow round a hot ball, or a perfectly hit one, its trail, and the sand off a slide. */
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
        depthWrite: false,
        toneMapped: false,
      }),
  );
  /** The first is the halo, on the ball; each other one is where the ball was a frame before. */
  const puffs = materials.map((material) => new Mesh(geometry, material));
  group.add(...puffs);
  const past: Array<Vec3> = [];

  const grain = new BoxGeometry(SPRAY.size, SPRAY.size, SPRAY.size);
  const sand = new MeshBasicMaterial({ color: PALETTE.cream });
  /** A ring of grains: the oldest is thrown again. */
  const grains = Array.from({ length: SPRAY.count }, () => {
    const mesh = new Mesh(grain, sand);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, vel: { x: 0, y: 0, z: 0 }, left: 0 };
  });
  let next = 0;
  const spray = (dt: number) => {
    for (const p of match.players) {
      if (p.mode !== "dive" || dt <= 0) {
        continue;
      }
      for (let i = 0; i < SPRAY.each; i++) {
        const g = grains[next++ % SPRAY.count];
        g.left = SPRAY.life;
        g.mesh.position.set(p.pos.x, SPRAY.size, p.pos.z);
        g.vel.x = (Math.random() * 2 - 1) * SPRAY.out - p.heading.x * SPRAY.out;
        g.vel.y = Math.random() * SPRAY.up;
        g.vel.z = (Math.random() * 2 - 1) * SPRAY.out - p.heading.z * SPRAY.out;
      }
    }
    for (const g of grains) {
      g.left -= dt;
      g.vel.y -= SPRAY.gravity * dt;
      g.mesh.position.x += g.vel.x * dt;
      g.mesh.position.y += g.vel.y * dt;
      g.mesh.position.z += g.vel.z * dt;
      g.mesh.visible = g.left > 0 && g.mesh.position.y > 0;
    }
  };

  return {
    update(dt) {
      spray(dt);
      const hot = match.crossings >= HOOKS.hotAt;
      group.visible = match.phase === "rally" && (match.fireBall || hot);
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
          puff.scale.setScalar((match.fireBall ? FIRE : GLOW.size) * (1 - i / GLOW.length));
          // Flames: gold at the ball, redder down the trail.
          puff.material.color.set(
            match.fireBall && i % 2 === 0
              ? PALETTE.gold
              : match.fireBall
                ? PALETTE.brick
                : PALETTE.amber,
          );
        }
      });
    },
    dispose() {
      scene.remove(group, ...grains.map((g) => g.mesh));
      grain.dispose();
      sand.dispose();
      geometry.dispose();
      for (const material of materials) {
        material.dispose();
      }
    },
  };
}
