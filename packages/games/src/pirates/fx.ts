import {
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { SWELL, drawnAt, shotHeight } from "./drawn.ts";
import type { PirateEvent, PirateMatch } from "./match.ts";
import { join, loadModel } from "./models.ts";
import type { Asset } from "./models.ts";
import { SEA, WAVE_WAY, crossing } from "./sea.ts";
import type { LayoutId } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import type { Vec2 } from "./ship.ts";

const MOST = 900; // particles; the oldest makes room for a new one
const GRAVITY = 14;
const PORT = { side: 0.75, along: 0.5, height: shotHeight(0) }; // m from the middle of a ship to its portholes
const WAKE = 0.45; // m sailed per puff of foam
const GLITTER = 1.1; // m sailed per bit of gold a ship with treasure loses
const CREST = 90; // drops a second along a wave
const WHITE = "#ffffff";
const GOLD = "#ffd34d";
const WOOD = ["#a8432f", "#d2a66b", "#8b3626"];

const WHALES: Record<LayoutId, Asset> = {
  bath: "windup_whale",
  tropic: "whale",
  arctic: "narwhal",
};
const JUMP = { time: 1.2, high: 5.4, deep: -4.4 }; // s, m
const KEY = { y: 1.8, z: -0.3 }; // where the key of the wind-up whale sits

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  age: number;
  life: number;
  gravity: number;
  /** Lies on the water, spreading. */
  flat: boolean;
}

const around = (size: number) => (Math.random() * 2 - 1) * size;

/** Shots and everything that sprays, puffs and sparkles, and the whale that comes up. */
export function createFx(scene: Scene, match: PirateMatch, setting: LayoutId) {
  const ball = new IcosahedronGeometry(1, 1);
  const soft = new MeshStandardMaterial({
    roughness: 0.8,
    emissive: "#ffffff",
    emissiveIntensity: 0.12,
  });
  const mesh = new InstancedMesh(ball, soft, MOST);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const particles: Array<Particle | null> = Array.from({ length: MOST }, () => null);
  let next = 0;
  const tint = new Color();
  const emit = (color: string, p: Partial<Particle> & Vec2 & { size: number; life: number }) => {
    particles[next] = { z: 0, vx: 0, vy: 0, vz: 0, age: 0, gravity: 0, flat: false, ...p };
    mesh.setColorAt(next, tint.set(color));
    mesh.instanceColor!.needsUpdate = true;
    next = (next + 1) % MOST;
  };
  for (let i = 0; i < MOST; i++) {
    mesh.setColorAt(i, tint.set(WHITE));
  }
  /** `count` bits thrown up and out from `at`. */
  const spray = (
    at: Vec2,
    count: number,
    colors: Array<string>,
    out: number,
    up: number,
    size: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = out * (0.4 + 0.6 * Math.random());
      emit(colors[i % colors.length], {
        x: at.x + Math.cos(angle) * 0.2,
        y: 0.4,
        z: at.y + Math.sin(angle) * 0.2,
        vx: Math.cos(angle) * speed,
        vy: up * (0.5 + 0.5 * Math.random()),
        vz: Math.sin(angle) * speed,
        size: size * (0.6 + 0.6 * Math.random()),
        life: 0.5 + 0.4 * Math.random(),
        gravity: GRAVITY,
      });
    }
  };
  /** Foam spreading on the water. */
  const foam = (at: Vec2, count: number, wide: number, size: number, life: number) => {
    for (let i = 0; i < count; i++) {
      emit(WHITE, {
        x: at.x + around(wide),
        y: 0.06,
        z: at.y + around(wide),
        size,
        life: life * (0.7 + 0.5 * Math.random()),
        flat: true,
      });
    }
  };

  /** Water a ramming bow throws to both sides. */
  const throwWater = ({ x, y, heading }: Vec2 & { heading: number }) => {
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    for (const side of [-1, 1]) {
      const out = side * (3 + 2 * Math.random());
      emit(WHITE, {
        x: x + c * 1.7,
        y: 0.3,
        z: y + s * 1.7,
        vx: c * 5 - s * out,
        vy: 3 + 2 * Math.random(),
        vz: s * 5 + c * out,
        size: 0.18 + 0.14 * Math.random(),
        life: 0.55,
        gravity: GRAVITY,
      });
    }
  };

  const corkShape = new CylinderGeometry(0.34, 0.25, 0.75, 14);
  const cork = new MeshStandardMaterial({ color: "#d9a566", roughness: 0.9 });
  const corks: Array<Mesh> = [];

  const whale = new Group();
  whale.visible = false;
  scene.add(whale);
  const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const shapes: Array<BufferGeometry> = [];
  let key: Mesh | null = null;
  let jump = JUMP.time; // s since it came up
  let gone = false;
  const add = (geometry: BufferGeometry) => {
    shapes.push(geometry);
    const m = new Mesh(geometry, skin);
    m.castShadow = true;
    whale.add(m);
    return m;
  };
  const load = async () => {
    const asset = WHALES[setting];
    const parts = await loadModel(asset);
    if (gone) {
      return;
    }
    add(
      join(
        parts,
        [...parts.keys()].filter((name) => name !== "key"),
      ),
    );
    if (parts.has("key")) {
      key = add(join(parts, ["key"]).translate(0, -KEY.y, -KEY.z));
      key.position.set(0, KEY.y, KEY.z);
    }
  };
  load().catch(console.error);

  const happen = (e: PirateEvent) => {
    switch (e.type) {
      case "fire": {
        const ship = match.ships.find((s) => s.id === e.by)!;
        const off = e.angle - ship.heading;
        const along = Math.max(-PORT.along, Math.min(PORT.along, Math.cos(off)));
        const side = Math.sign(Math.sin(off)) * PORT.side;
        const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
        for (let i = 0; i < 9; i++) {
          const speed = 1 + 4 * Math.random();
          emit(WHITE, {
            x: ship.pos.x + c * along - s * side,
            y: PORT.height + 0.1,
            z: ship.pos.y + s * along + c * side,
            vx: Math.cos(e.angle) * speed + around(0.8),
            vy: 0.6 + Math.random(),
            vz: Math.sin(e.angle) * speed + around(0.8),
            size: 0.2 + 0.2 * Math.random(),
            life: 0.45 + 0.3 * Math.random(),
          });
        }
        break;
      }
      case "splash":
        spray(e.pos, 9, [WHITE], 1.6, 6, 0.14);
        foam(e.pos, 2, 0.2, 0.7, 0.8);
        break;
      case "hit":
        spray(e.pos, 6 + e.damage * 5, WOOD, 3 + e.damage, 6, 0.15);
        spray(e.pos, 5, [WHITE], 3, 3, 0.26);
        break;
      case "bounce":
        spray(e.pos, 7, [WHITE], 3, 4, 0.13);
        break;
      case "sink":
        foam(e.pos, 9, 1.2, 0.8, 1.6);
        for (let i = 0; i < 24; i++) {
          emit(WHITE, {
            x: e.pos.x + around(1.2),
            y: -0.2 - 1.5 * i * 0.05,
            z: e.pos.y + around(1.2),
            vy: 1.2,
            size: 0.12 + 0.16 * Math.random(),
            life: 0.7 + i * 0.05,
          });
        }
        break;
      case "return": {
        const { pos } = match.ships.find((s) => s.id === e.id)!;
        spray(pos, 14, [WHITE], 3.5, 5, 0.18);
        break;
      }
      case "take": {
        const { pos } = match.ships.find((s) => s.id === e.id)!;
        spray(pos, 14, [GOLD, "#fff3c4"], 2.6, 8, 0.13);
        break;
      }
      case "breach":
        jump = 0;
        whale.position.set(e.pos.x, JUMP.deep, e.pos.y);
        spray(e.pos, 46, [WHITE], 6, 11, 0.24);
        foam(e.pos, 14, 2.2, 1.1, 1.4);
        break;
      default:
    }
  };

  const one = new Object3D();
  const at = { x: 0, y: 0, heading: 0, height: 0 };
  const sailed = match.ships.map(() => 0);
  const glittered = match.ships.map(() => 0);
  let drops = 0;
  let time = 0;
  return {
    update(events: Array<PirateEvent>, dt: number) {
      time += dt;
      events.forEach(happen);
      match.ships.forEach((ship, i) => {
        sailed[i] += Math.hypot(ship.vel.x, ship.vel.y) * dt;
        if (sailed[i] > WAKE && ship.sunk === 0 && ship.air === 0) {
          sailed[i] = 0;
          drawnAt(match, ship, at);
          const stern = {
            x: at.x - Math.cos(at.heading) * 1.3,
            y: at.y - Math.sin(at.heading) * 1.3,
          };
          foam(stern, ship.ramming ? 3 : 1, 0.25, ship.ramming ? 0.55 : 0.38, 0.9);
          if (ship.ramming) {
            throwWater(at);
          }
        }
        glittered[i] += Math.hypot(ship.vel.x, ship.vel.y) * dt;
        if (glittered[i] > GLITTER && match.chests.some((c) => c.holder === ship.id)) {
          glittered[i] = 0;
          drawnAt(match, ship, at);
          emit(GOLD, {
            x: at.x + around(0.8),
            y: 2.4 + at.height,
            z: at.y + around(0.8),
            vx: around(1),
            vy: 3,
            vz: around(1),
            size: 0.17,
            life: 0.9,
            gravity: GRAVITY / 2,
          });
        }
      });

      const { wave } = match;
      if (wave && wave.warning <= 0 && wave.front < crossing(wave.from)) {
        const way = WAVE_WAY[wave.from];
        const far = wave.front - SWELL.peak + 0.6 - crossing(wave.from) / 2;
        for (drops += CREST * dt; drops >= 1; drops--) {
          const along = around((way.x === 0 ? SEA.width : SEA.height) / 2);
          emit(WHITE, {
            x: way.x * far + Math.abs(way.y) * along,
            y: SWELL.crest * 0.9,
            z: way.y * far + Math.abs(way.x) * along,
            vx: way.x * PIRATES.wave.speed * 1.15 + around(1),
            vy: 1.5 + 2.5 * Math.random(),
            vz: way.y * PIRATES.wave.speed * 1.15 + around(1),
            size: 0.1 + 0.16 * Math.random(),
            life: 0.5 + 0.3 * Math.random(),
            gravity: GRAVITY,
          });
        }
      }

      particles.forEach((p, i) => {
        if (p) {
          p.age += dt;
          p.vy -= p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
        }
        const left = p ? Math.max(0, 1 - p.age / p.life) : 0;
        if (p && left > 0) {
          one.position.set(p.x, p.y, p.z);
          const size =
            p.size * (p.flat ? Math.sin(Math.PI * Math.sqrt(1 - left)) : Math.sqrt(left));
          one.scale.set(size, p.flat ? 0.05 : size, size);
        } else {
          particles[i] = null;
          one.scale.setScalar(0);
        }
        one.updateMatrix();
        mesh.setMatrixAt(i, one.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;

      while (corks.length < match.shots.length) {
        const m = new Mesh(corkShape, cork);
        m.castShadow = true;
        corks.push(m);
        scene.add(m);
      }
      const late = (1 - match.fraction) * PIRATES.step;
      corks.forEach((m, i) => {
        const shot = match.shots.at(i);
        m.visible = shot !== undefined;
        if (shot) {
          const flown = 1 - shot.left / PIRATES.shot.range;
          const height = shotHeight(flown);
          m.position.set(shot.pos.x - shot.vel.x * late, height, shot.pos.y - shot.vel.y * late);
          m.rotation.set(shot.id + time * 9, 0, shot.id * 2 + time * 13);
        }
      });

      jump += dt;
      whale.visible = jump < JUMP.time;
      if (whale.visible) {
        const k = jump / JUMP.time;
        whale.position.y = JUMP.deep + JUMP.high * Math.sin(Math.PI * k);
        whale.rotation.x = -1.2 + 1.7 * k; // nose up, then over
      }
      if (key) {
        key.rotation.y = time * 7;
      }
    },
    dispose() {
      gone = true;
      [ball, corkShape, ...shapes].forEach((g) => g.dispose());
      [soft, cork, skin].forEach((m) => m.dispose());
      mesh.dispose();
    },
  };
}
