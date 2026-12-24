// What happens for a moment: shots, puffs, gems and coins thrown up, and the dragon flying in.
import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  BoxGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { mergeModel } from "../home/model.ts";
import { Shapes } from "../home/shapes.ts";
import { toyMaterial } from "../look.ts";
import type { FlipsideEvent, FlipsideMatch } from "./match.ts";
import { MODELS } from "./models.ts";

const MOST = 400;
const FLIGHT = 0.28; // s a shot takes
const LANDING = { time: 1.6, from: 26 }; // the dragon

/** What archers throw: a folded dart, its nose to +z. */
function paperPlane(): BufferGeometry {
  const shapes = new Shapes();
  const white = "#ffffff";
  for (const side of [-1, 1]) {
    shapes.triangle([0, 0, 0.6], [side * 0.06, 0.06, -0.5], [side * 0.45, 0.12, -0.5], white);
    shapes.triangle([0, 0, 0.6], [side * 0.06, 0.06, -0.5], [0, -0.22, -0.5], white);
  }
  return shapes.build();
}

interface Puff {
  pos: Vector3;
  vel: Vector3;
  color: Color;
  size: number;
  age: number;
  life: number;
  falls: boolean;
}

export function createFx(scene: Scene, match: FlipsideMatch, colors: Record<string, string>) {
  const ball = new IcosahedronGeometry(1, 1);
  const material = toyMaterial();
  const mesh = new InstancedMesh(ball, material, MOST);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  scene.add(mesh);
  const puffs: Array<Puff> = [];
  const stick = new BoxGeometry(0.12, 0.12, 1);
  const shots: Array<{ mesh: Mesh; from: Vector3; to: Vector3; age: number; high: number }> = [];
  const plane = paperPlane();
  const paper = toyMaterial({ color: "#fffaf0", side: 2 });
  const iron = toyMaterial({ color: "#5a5262" });

  let dragon: Mesh | null = null;
  let dragonShape: BufferGeometry | null = null;
  let landing = 0;

  /** Throws up `count` balls at a place. */
  const puff = (
    at: { x: number; y: number },
    color: string,
    count: number,
    { size = 0.3, speed = 3, up = 3, high = 0.5, life = 0.6, falls = false } = {},
  ) => {
    for (let i = 0; i < count && puffs.length < MOST; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const out = speed * (0.4 + 0.6 * Math.random());
      puffs.push({
        pos: new Vector3(at.x, high, at.y),
        vel: new Vector3(
          Math.cos(angle) * out,
          up * (0.5 + Math.random() * 0.7),
          Math.sin(angle) * out,
        ),
        color: new Color(color),
        size: size * (0.6 + 0.8 * Math.random()),
        age: 0,
        life: life * (0.7 + 0.6 * Math.random()),
        falls,
      });
    }
  };

  const show = (e: FlipsideEvent) => {
    switch (e.type) {
      case "flip":
        puff(e.tile.at, "#f4ead0", 10, { speed: 6, up: 1.5, size: 0.3 });
        break;
      case "shot": {
        const m = new Mesh(e.castle ? stick : plane, e.castle ? iron : paper);
        m.scale.setScalar(e.castle ? 1.8 : 1);
        scene.add(m);
        shots.push({
          mesh: m,
          from: new Vector3(e.from.x, e.castle ? 3.4 : 1.4, e.from.y),
          to: new Vector3(e.to.x, 0.9, e.to.y),
          age: 0,
          high: e.castle ? 0.6 : 1,
        });
        break;
      }
      case "hit":
        puff(e.pos, "#fff3d6", 3, { size: 0.16, speed: 2.5, high: 1.2, life: 0.3 });
        break;
      case "die":
        puff(e.pos, colors[e.owner], 9, { size: 0.26, speed: 3.5, falls: true });
        puff(e.pos, "#f4ead0", 5, { size: 0.35, speed: 1.5, up: 1.5 });
        break;
      case "join":
        puff(e.pos, colors[e.id], 10, { size: 0.2, up: 5, speed: 2, falls: true });
        break;
      case "guard":
        puff(e.pos, "#fff3d6", 6, { size: 0.18, speed: 2.5, up: 1 });
        break;
      case "capture":
        puff(e.tile.at, colors[e.id], 22, { size: 0.3, speed: 5, up: 6, falls: true, life: 0.9 });
        break;
      case "gem":
        puff({ x: e.tile.at.x, y: e.tile.at.y - 1.2 }, "#2fd9cf", 8, {
          up: 5,
          size: 0.2,
          falls: true,
        });
        break;
      case "load":
        puff(e.pos, "#2fd9cf", 8, { up: 4, size: 0.2, falls: true });
        break;
      case "deliver":
        puff(e.pos, "#2fd9cf", 8 * e.gems, { up: 9, speed: 4, size: 0.3, falls: true, life: 1.2 });
        puff(e.pos, "#ffc62e", 14, { up: 8, speed: 5, size: 0.24, falls: true, life: 1.2 });
        break;
      case "robbed":
        puff(e.pos, colors[e.by], 24, { up: 6, speed: 5, size: 0.32, falls: true, life: 0.9 });
        break;
      case "bank":
        puff(e.from.at, "#f4ead0", 14, { speed: 6, up: 2 });
        puff(e.to.at, "#ffc62e", 20, { speed: 6, up: 6, falls: true, life: 1 });
        break;
      case "wall": {
        const castle = match.castles.find((c) => c.owner === e.id)!;
        puff(castle.tile.at, "#a89fae", 40, {
          speed: 7,
          up: 5,
          size: 0.45,
          falls: true,
          life: 1.1,
        });
        break;
      }
      case "rumble":
        puff(e.pos, "#c9b48e", 16, { speed: 2, up: 2.5, size: 0.35, life: 1.8 });
        break;
      case "tunnel":
        puff(e.from, "#c9b48e", 14, { speed: 4 });
        puff(e.to, "#c9b48e", 14, { speed: 4 });
        break;
      case "boat":
        puff(e.pos, "#e6f7f2", 12, { speed: 3, up: 4, size: 0.24, falls: true, high: 0 });
        break;
      case "dragon":
        dragonShape = mergeModel(MODELS.get("hoard_dragon"));
        dragon = new Mesh(dragonShape, dragonMaterial);
        dragon.castShadow = true;
        dragon.scale.setScalar(0.95);
        dragon.position.set(e.pos.x, LANDING.from, e.pos.y - 1.5);
        scene.add(dragon);
        landing = 0;
        break;
      default:
    }
  };
  const dragonMaterial = toyMaterial({ vertexColors: true });
  const matrix = new Matrix4();
  const still = new Quaternion();
  const scale = new Vector3();
  const next = new Vector3();
  const along = (s: (typeof shots)[0], k: number, out: Vector3) => {
    out.lerpVectors(s.from, s.to, k);
    out.y += Math.sin(Math.PI * k) * s.high;
  };

  return {
    update(events: ReadonlyArray<FlipsideEvent>, dt: number) {
      events.forEach(show);
      if (dragon && landing < 1) {
        landing = Math.min(1, landing + dt / LANDING.time);
        dragon.position.y = LANDING.from * (1 - landing) ** 2;
        if (landing === 1) {
          puff(match.board.hoard.at, "#ffc62e", 40, { speed: 8, up: 6, falls: true, life: 1.2 });
        }
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.age += dt / FLIGHT;
        if (s.age >= 1) {
          scene.remove(s.mesh);
          shots.splice(i, 1);
          continue;
        }
        along(s, s.age, s.mesh.position);
        along(s, s.age + 0.05, next);
        s.mesh.lookAt(next);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        p.vel.y -= (p.falls ? 16 : 3) * dt;
        p.vel.multiplyScalar(Math.exp(-(p.falls ? 0.5 : 4) * dt));
        p.pos.addScaledVector(p.vel, dt);
      }
      puffs.forEach((p, i) => {
        const k = p.age / p.life;
        scale.setScalar(p.size * (k < 0.2 ? 0.5 + k * 2.5 : 1 - ((k - 0.2) / 0.8) ** 2));
        mesh.setMatrixAt(i, matrix.compose(p.pos, still, scale));
        mesh.setColorAt(i, p.color);
      });
      mesh.count = puffs.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      shots.forEach((s) => scene.remove(s.mesh));
      scene.remove(mesh);
      if (dragon) {
        scene.remove(dragon);
      }
      mesh.dispose();
      dragonShape?.dispose();
      [ball, stick, plane].forEach((g) => g.dispose());
      [material, paper, iron, dragonMaterial].forEach((m) => m.dispose());
    },
  };
}
