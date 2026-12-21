import { AdditiveBlending, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial } from "three";
import type { Scene, Vector3 } from "three";

const LIFE = 0.8; // s
const SPARKS = 14;
const SPARK_SPEED = 11; // m/s outward
const GRAVITY = 18; // m/s²

export interface Blasts {
  add(at: Vector3): void;
  update(dt: number): void;
  dispose(): void;
}

function glow(color: string): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

/** Bomb explosions: a flash inside a growing fireball, throwing out glowing bits. */
export function createBlasts(scene: Scene): Blasts {
  const ball = new IcosahedronGeometry(1, 1);
  const bit = new IcosahedronGeometry(0.22, 0);
  const live: Array<{ root: Group; age: number; materials: Array<MeshBasicMaterial> }> = [];

  const remove = (blast: (typeof live)[number]) => {
    scene.remove(blast.root);
    for (const m of blast.materials) {
      m.dispose();
    }
  };

  return {
    add(at) {
      const materials = [glow("#ff6a1f"), glow("#ffe9a0"), glow("#ffb03a")];
      const root = new Group();
      root.position.copy(at);
      root.add(new Mesh(ball, materials[0]), new Mesh(ball, materials[1]));
      for (let i = 0; i < SPARKS; i++) {
        root.add(new Mesh(bit, materials[2]));
      }
      scene.add(root);
      live.push({ root, age: 0, materials });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const blast = live[i];
        blast.age += dt;
        const p = blast.age / LIFE;
        if (p >= 1) {
          remove(blast);
          live.splice(i, 1);
          continue;
        }
        const [fire, flash, ...sparks] = blast.root.children;
        fire.scale.setScalar(0.6 + 3.6 * (1 - (1 - p) ** 3));
        flash.scale.setScalar(0.4 + 2.4 * (1 - (1 - p) ** 3));
        const [fireMat, flashMat, sparkMat] = blast.materials;
        fireMat.opacity = 0.75 * (1 - p) ** 1.5;
        flashMat.opacity = Math.max(0, 1 - 2.5 * p);
        sparkMat.opacity = 1 - p;
        sparks.forEach((s, k) => {
          const a = k * 2.4;
          const out = SPARK_SPEED * (0.5 + ((k * 0.37) % 0.5)) * blast.age;
          const rise = 5 + ((k * 1.7) % 5);
          s.position.set(
            Math.cos(a) * out,
            0.5 + rise * blast.age - (GRAVITY / 2) * blast.age ** 2,
            Math.sin(a) * out,
          );
        });
      }
    },
    dispose() {
      live.splice(0).forEach(remove);
      ball.dispose();
      bit.dispose();
    },
  };
}
