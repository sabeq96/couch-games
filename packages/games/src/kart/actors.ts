import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { BufferGeometry, Material, Object3D, Scene, Texture } from "three";
import { NO_COLOR } from "../colors.ts";
import { JUMP, KART, grounded } from "./kart.ts";
import { buildKartModel } from "./kartModel.ts";
import type { KartPose } from "./pose.ts";
import { deckHeight, hopProgress, kartPose } from "./pose.ts";
import type { Race } from "./race.ts";
import { ease } from "./views.ts";
import type { TimeOfDay } from "./conditions.ts";
import { groundHeight, roadHeight, roadSlope } from "./terrain.ts";
import type { Vec2 } from "./track.ts";
import { locate, pointAt } from "./track.ts";
import { canvasTexture } from "./world.ts";

export interface Actors {
  /** Moves every mesh to match the race; call once per frame. Returns each kart's pose. */
  sync(dt: number): Array<KartPose>;
  dispose(): void;
}

const SPIN_TURNS = 2; // visual turns over a full spin-out
const BOX_SIZE = 1.2;
const WHEEL_RADIUS = 0.33; // m, average of front and rear, for the roll rate
/** Max front wheel yaw, body roll in turns and body pitch on gas/brake (rad). */
const LEAN = { steer: 0.44, roll: 0.1, pitch: 0.05 };
const BLINK_TIME = 1; // s of blinking after a respawn
const BLINK_RATE = 40; // rad/s of the blink wave

function questionTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = "#f2a516";
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = "#fff3c2";
    g.lineWidth = 6;
    g.strokeRect(3, 3, 58, 58);
    g.fillStyle = "#ffffff";
    g.font = "bold 46px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", 32, 35);
  });
}

/** Height of whatever a trap or rocket at `p` is on or over: ground, ramp or gorge. */
function surfaceAt(p: Vec2): number {
  return groundHeight(p.x, p.y) + deckHeight(locate(p).along);
}

function mesh(g: BufferGeometry, m: Material, shadow = true): Mesh {
  const out = new Mesh(g, m);
  out.castShadow = shadow;
  return out;
}

/** Headlight beam on the ground: near edge at the bottom, fading and widening toward the top. */
function beamTexture(): Texture {
  const w = 64;
  const h = 128;
  return canvasTexture(w, h, (g) => {
    const img = g.createImageData(w, h);
    for (let row = 0; row < h; row++) {
      const far = 1 - row / (h - 1); // 0 at the kart, 1 at the far end
      const half = 0.35 + 0.65 * far; // beam half-width as a fraction of the texture
      for (let col = 0; col < w; col++) {
        const across = Math.abs(col / (w - 1) - 0.5) * 2;
        const side = Math.max(0, 1 - across / half);
        const a = side ** 1.5 * (1 - far) ** 1.2 * Math.min(1, far * 8);
        const i = (row * w + col) * 4;
        img.data.set([255, 236, 190, Math.round(a * 255)], i);
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** Creates meshes for karts, boxes, traps and rockets in `scene`; `colors[i]` is kart i's colour. */
export function createActors(
  scene: Scene,
  race: Race,
  colors: Array<string>,
  time: TimeOfDay,
): Actors {
  const night = time === "night";
  const geometries: Array<BufferGeometry> = [];
  const materials: Array<Material> = [];
  const geo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial(params);
    materials.push(m);
    return m;
  };
  const root = new Group();
  scene.add(root);

  // Karts: forward is local +x, so heading h is rotation.y = -h.
  const model = buildKartModel();
  geometries.push(model.paint, model.trim, model.lamps, model.frontWheel, model.rearWheel);
  const shieldGeo = geo(new SphereGeometry(1.7, 20, 14));
  const shieldMat = mat({
    color: "#7fdcff",
    emissive: "#3fb8ff",
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  // Night only: a cheap additive light pool ahead of each kart instead of a real spotlight.
  const beamTex = night ? beamTexture() : null;
  let beam: Mesh | null = null;
  if (beamTex) {
    const beamGeo = geo(new PlaneGeometry(7, 13));
    beamGeo.rotateX(-Math.PI / 2); // texture top → -z
    beamGeo.rotateY(-Math.PI / 2); // -z → +x, the kart's forward
    beamGeo.translate(7.5, 0.1, 0);
    const beamMat = new MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 1,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    materials.push(beamMat);
    beam = new Mesh(beamGeo, beamMat);
  }

  const karts = race.karts.map((_, i) => {
    const group = new Group(); // on the road at the rule position, turned to the heading and slope
    group.rotation.order = "YZX"; // heading first, then the slope along and across it
    const pose = new Group(); // lifted and pitched over ramps, jumps and pits
    const visual = new Group(); // spins during a spin-out
    const chassis = new Group(); // rolls into turns and pitches on gas and brake
    const color = colors[i] ?? NO_COLOR;
    // Own materials per kart so one kart can fade into a pit alone.
    // At night the paint glows a little so each kart stays readable in the dark.
    const paint = mat({
      color,
      emissive: color,
      emissiveIntensity: night ? 0.35 : 0,
      roughness: 0.45,
      metalness: 0.1,
    });
    const trim = mat({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    const tyres = mat({ vertexColors: true, roughness: 0.85, flatShading: true });
    const lamp = mat({
      color: "#fffbe6",
      emissive: "#fff2b0",
      emissiveIntensity: night ? 4 : 0.3,
    });
    chassis.add(mesh(model.paint, paint), mesh(model.trim, trim), mesh(model.lamps, lamp, false));
    const spinners: Array<Mesh> = [];
    const steerers: Array<Group> = [];
    for (const w of model.wheels) {
      const pivot = new Group();
      pivot.position.set(w.x, w.y, w.z);
      const wheel = mesh(w.front ? model.frontWheel : model.rearWheel, tyres);
      pivot.add(wheel);
      visual.add(pivot);
      spinners.push(wheel);
      if (w.front) {
        steerers.push(pivot);
      }
    }
    visual.add(chassis);
    const shield = mesh(shieldGeo, shieldMat, false);
    shield.position.y = 0.8;
    pose.add(visual, shield);
    group.add(pose);
    const light = beam?.clone() ?? null;
    if (light) {
      group.add(light);
    }
    root.add(group);
    return {
      group,
      pose,
      visual,
      chassis,
      shield,
      light,
      spinners,
      steerers,
      fading: [paint, trim, tyres, lamp],
      roll: 0,
      pitch: 0,
      tilt: 0,
      speed: 0,
      wheelTurn: 0,
      fall: 0,
      blink: 0,
    };
  });

  // Mystery boxes.
  const boxTex = questionTexture();
  const boxGeo = geo(new BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE));
  const boxMat = mat({
    map: boxTex,
    emissiveMap: boxTex,
    emissive: "#ffffff",
    emissiveIntensity: night ? 1.2 : 0.15,
  });
  const boxes = race.boxes.map(() => {
    const m = mesh(boxGeo, boxMat);
    root.add(m);
    return m;
  });

  const boxGround = race.boxes.map((b) => groundHeight(b.pos.x, b.pos.y));

  // Traps and rockets, keyed by id.
  const bananaGeo = geo(new TorusGeometry(0.35, 0.13, 6, 10, Math.PI));
  const bananaMat = mat({ color: "#f5d533", flatShading: true });
  const bombGeo = geo(new SphereGeometry(0.45, 14, 10));
  const fuseGeo = geo(new CylinderGeometry(0.05, 0.05, 0.3, 6));
  const bombMat = mat({ color: "#1b1b1f", emissive: "#ff3b1f", emissiveIntensity: 0 });
  const fuseMat = mat({ color: "#c9a26b" });
  const rocketBodyGeo = geo(new CylinderGeometry(0.22, 0.22, 1, 10));
  rocketBodyGeo.rotateZ(-Math.PI / 2); // along +x
  const rocketNoseGeo = geo(new ConeGeometry(0.22, 0.5, 10));
  rocketNoseGeo.rotateZ(-Math.PI / 2);
  rocketNoseGeo.translate(0.75, 0, 0);
  const rocketMat = mat({
    color: "#e0352b",
    emissive: "#ff5a1f",
    emissiveIntensity: night ? 0.8 : 0.1,
  });
  const rocketNoseMat = mat({ color: "#f2f2f2" });

  const makeTrap = (kind: "banana" | "bomb"): Object3D => {
    if (kind === "banana") {
      const banana = mesh(bananaGeo, bananaMat);
      banana.rotation.x = Math.PI / 2;
      banana.position.y = 0.15;
      const g = new Group();
      g.add(banana);
      return g;
    }
    const g = new Group();
    const ball = mesh(bombGeo, bombMat);
    ball.position.y = 0.45;
    const fuse = mesh(fuseGeo, fuseMat);
    fuse.position.y = 0.98;
    g.add(ball, fuse);
    return g;
  };
  const makeRocket = (): Object3D => {
    const g = new Group();
    g.add(mesh(rocketBodyGeo, rocketMat), mesh(rocketNoseGeo, rocketNoseMat));
    return g;
  };

  const traps = new Map<number, Object3D>();
  const rockets = new Map<number, Object3D>();
  /** Adds meshes for new ids and removes meshes whose id is gone. */
  const reconcile = <T extends { id: number }>(
    shown: Map<number, Object3D>,
    live: Array<T>,
    make: (item: T) => Object3D,
  ) => {
    const ids = new Set(live.map((x) => x.id));
    for (const [id, obj] of shown) {
      if (!ids.has(id)) {
        root.remove(obj);
        shown.delete(id);
      }
    }
    for (const x of live) {
      if (!shown.has(x.id)) {
        const obj = make(x);
        root.add(obj);
        shown.set(x.id, obj);
      }
    }
  };

  let clock = 0;
  return {
    sync(dt) {
      clock += dt;
      const poses = race.karts.map((k, i) => {
        const kv = karts[i];
        const { group, pose, visual, chassis, shield, light } = kv;
        const shape = kartPose(k, k.along);
        group.position.set(k.pos.x, roadHeight(k.along), k.pos.y);
        const slope = roadSlope(k.along);
        const off = k.heading - pointAt(k.along).heading;
        group.rotation.set(
          Math.atan(slope * Math.sin(off)),
          -k.heading,
          Math.atan(slope * Math.cos(off)),
        );
        pose.position.set(shape.ahead, shape.lift, 0);
        // Ease the pitch so ramp, flight and landing blend instead of snapping.
        pose.rotation.z += (shape.pitch - pose.rotation.z) * ease(dt, 0.06);
        // Thrown by a bomb: one sideways roll over the hop.
        visual.rotation.x = hopProgress(k) * 2 * Math.PI;
        visual.rotation.y = k.spin * SPIN_TURNS * 2 * Math.PI;
        shield.visible = k.shield > 0;
        const onRoad = grounded(k) && k.hop === 0;
        if (light) {
          light.visible = onRoad && shape.lift < 0.1; // it lies on the road, under the ramp
        }

        // Wheels roll with distance; front wheels steer with tilt; the body leans and squats.
        kv.wheelTurn -= (k.speed * dt) / WHEEL_RADIUS;
        for (const w of kv.spinners) {
          w.rotation.z = kv.wheelTurn;
        }
        kv.tilt += (k.controls.tilt - kv.tilt) * ease(dt, 0.08);
        for (const p of kv.steerers) {
          p.rotation.y = -kv.tilt * LEAN.steer;
        }
        const fast = Math.min(1, Math.abs(k.speed) / KART.maxSpeed);
        const roll = onRoad && k.spin === 0 ? kv.tilt * fast * LEAN.roll : 0;
        const accel = dt > 0 && onRoad ? (k.speed - kv.speed) / dt : 0;
        const squat = Math.max(-1, Math.min(1, accel / KART.brake)) * LEAN.pitch;
        kv.speed = k.speed;
        kv.roll += (roll - kv.roll) * ease(dt, 0.12);
        kv.pitch += (squat - kv.pitch) * ease(dt, 0.15);
        chassis.rotation.set(kv.roll, 0, kv.pitch);

        // Fade while falling; blink for a while after the respawn.
        if (kv.fall > 0 && k.fall === 0) {
          kv.blink = BLINK_TIME;
        }
        kv.fall = k.fall;
        kv.blink = Math.max(0, kv.blink - dt);
        const opacity = k.fall > 0 ? k.fall / JUMP.fallTime : 1;
        for (const m of kv.fading) {
          if (m.transparent !== opacity < 1) {
            m.transparent = opacity < 1;
            m.needsUpdate = true;
          }
          m.opacity = opacity;
        }
        pose.visible = kv.blink === 0 || Math.sin(kv.blink * BLINK_RATE) > 0;
        return shape;
      });

      race.boxes.forEach((b, i) => {
        const m = boxes[i];
        m.visible = b.respawn === 0;
        m.position.set(b.pos.x, boxGround[i] + 1 + 0.2 * Math.sin(clock * 2.5 + i), b.pos.y);
        m.rotation.set(0.4, clock * 1.5 + i, 0.3);
      });

      reconcile(traps, race.traps, (t) => makeTrap(t.kind));
      for (const t of race.traps) {
        traps.get(t.id)!.position.set(t.pos.x, surfaceAt(t.pos), t.pos.y);
      }
      bombMat.emissiveIntensity = Math.sin(clock * 10) > 0 ? 2 : 0;

      reconcile(rockets, race.rockets, makeRocket);
      for (const r of race.rockets) {
        const obj = rockets.get(r.id)!;
        obj.position.set(r.pos.x, surfaceAt(r.pos) + 0.9, r.pos.y);
        obj.rotation.y = -r.heading;
      }
      return poses;
    },
    dispose() {
      scene.remove(root);
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        m.dispose();
      }
      boxTex.dispose();
      beamTex?.dispose();
    },
  };
}
