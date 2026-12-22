import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import type { BufferGeometry, Material, Object3D, Scene, Texture } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { NO_COLOR } from "../colors.ts";
import { canvasTexture } from "./canvas.ts";
import { FUSE_TIP, bananaGeometry, bombGeometry, rocketGeometry } from "./itemModels.ts";
import { JUMP, KART, grounded } from "./kart.ts";
import { buildKartModel } from "./kartModel.ts";
import { SHADOW } from "./mesh.ts";
import type { KartPose } from "./pose.ts";
import { deckHeight, hopProgress, kartPose } from "./pose.ts";
import type { Race } from "./race.ts";
import type { Air } from "./shader.ts";
import { GLOSS, RIM, shade } from "./shader.ts";
import { ease } from "./views.ts";
import type { TimeOfDay } from "./conditions.ts";
import { groundHeight, roadHeight, roadSlope } from "./terrain.ts";
import type { Vec2 } from "./track.ts";
import { locate, pointAt } from "./track.ts";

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

/** White "?" on a warm gradient with a bright frame; with `lit`, only what glows. */
function questionTexture(lit: boolean): Texture {
  return canvasTexture(128, 128, (g) => {
    const back = g.createLinearGradient(0, 0, 128, 128);
    back.addColorStop(0, lit ? "#a85a00" : "#ffc02e");
    back.addColorStop(1, lit ? "#a81840" : "#ff5a7a");
    g.fillStyle = back;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#fff1b8";
    g.lineWidth = 12;
    g.strokeRect(6, 6, 116, 116);
    g.font = "900 92px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (!lit) {
      g.fillStyle = "#a32a3c";
      g.fillText("?", 68, 74);
    }
    g.fillStyle = "#ffffff";
    g.fillText("?", 64, 69);
  });
}

/** Shield bubble: clear in the middle, bright at the edge, with a honeycomb running over it. */
const SHIELD_VERTEX = /* glsl */ `
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying vec3 vToEye;
  void main() {
    vSpot = position;
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    vFacing = normalMatrix * normal;
    vToEye = -seen.xyz;
    gl_Position = projectionMatrix * seen;
  }
`;
const SHIELD_FRAGMENT = /* glsl */ `
  uniform float surfaceTime;
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying vec3 vToEye;
  float cellEdge(vec2 p) {
    vec2 s = vec2(1.0, 1.732);
    vec2 a = mod(p, s) - 0.5 * s;
    vec2 b = mod(p + 0.5 * s, s) - 0.5 * s;
    vec2 q = abs(dot(a, a) < dot(b, b) ? a : b);
    return max(q.x, dot(q, vec2(0.5, 0.866)));
  }
  void main() {
    float edge = pow(1.0 - abs(dot(normalize(vFacing), normalize(vToEye))), 2.2);
    vec2 around = vec2(atan(vSpot.z, vSpot.x) * 2.865, vSpot.y * 2.2);
    float comb = smoothstep(0.42, 0.5, cellEdge(around));
    float wave = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(vSpot.y * 3.0 - surfaceTime * 5.0), 3.0);
    gl_FragColor = vec4(vec3(0.25, 0.85, 1.5), 0.05 + 0.8 * edge + 0.3 * comb * wave);
    #include <colorspace_fragment>
  }
`;

/** Height of whatever a trap or rocket at `p` is on or over: ground, ramp or gorge. */
function surfaceAt(p: Vec2): number {
  return groundHeight(p.x, p.y) + deckHeight(locate(p).along);
}

function mesh(g: BufferGeometry, m: Material, shadow = true): Mesh {
  const out = new Mesh(g, m);
  out.castShadow = shadow;
  out.layers.enable(SHADOW.moving);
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
      const half = 0.3 + 0.65 * far; // beam half-width as a fraction of the texture
      for (let col = 0; col < w; col++) {
        const across = Math.abs(col / (w - 1) - 0.5) * 2;
        const side = Math.max(0, 1 - across / half);
        const a = 0.5 * side ** 2 * (1 - far) ** 1.3 * Math.min(1, far * 4) ** 2;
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
  air: Air,
): Actors {
  const night = time === "night";
  const geometries: Array<BufferGeometry> = [];
  const materials: Array<Material> = [];
  const geo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0], light = RIM) => {
    const m = shade(new MeshStandardMaterial(params), air, light, { light });
    materials.push(m);
    return m;
  };
  const root = new Group();
  scene.add(root);

  // Karts: forward is local +x, so heading h is rotation.y = -h.
  const model = buildKartModel();
  geometries.push(
    model.paint,
    model.trim,
    model.lamps,
    model.tails,
    model.frontWheel,
    model.rearWheel,
  );
  const shieldGeo = geo(new SphereGeometry(1.75, 32, 24));
  const shieldMat = new ShaderMaterial({
    vertexShader: SHIELD_VERTEX,
    fragmentShader: SHIELD_FRAGMENT,
    uniforms: { surfaceTime: air.surfaceTime },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  materials.push(shieldMat);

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
    // Deeper than the player's colour: bright light and film-like tones pale it back to that.
    const deep = new Color(colors[i] ?? NO_COLOR);
    const color = deep.setRGB(deep.r ** 1.5, deep.g ** 1.5, deep.b ** 1.5);
    // Own materials per kart so one kart can fade into a pit alone.
    // At night the paint glows a little so each kart stays readable in the dark.
    const paint = mat(
      {
        color,
        emissive: color,
        emissiveIntensity: night ? 0.25 : 0.16,
        roughness: 0.32,
        metalness: 0.05,
      },
      GLOSS,
    );
    const trim = mat({ vertexColors: true, roughness: 0.5, metalness: 0.2 }, GLOSS);
    const tyres = mat({ vertexColors: true, roughness: 0.85 });
    const tail = mat({ color: "#5a0a0a", emissive: "#ff2010" });
    const lamp = mat({
      color: "#fffbe6",
      emissive: "#fff2b0",
      emissiveIntensity: night ? 4 : 0.3,
    });
    chassis.add(
      mesh(model.paint, paint),
      mesh(model.trim, trim),
      mesh(model.lamps, lamp, false),
      mesh(model.tails, tail, false),
    );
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
      tail,
      fading: [paint, trim, tyres, lamp, tail],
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
  const boxTex = questionTexture(false);
  const boxGlow = questionTexture(true);
  const boxGeo = geo(new RoundedBoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE, 3, 0.16));
  const boxMat = mat(
    {
      map: boxTex,
      emissiveMap: boxGlow,
      emissive: "#ffffff",
      emissiveIntensity: night ? 1.5 : 0.7,
      roughness: 0.25,
    },
    GLOSS,
  );
  const boxes = race.boxes.map(() => {
    const m = mesh(boxGeo, boxMat);
    root.add(m);
    return m;
  });

  const boxGround = race.boxes.map((b) => groundHeight(b.pos.x, b.pos.y));

  // Traps and rockets, keyed by id.
  const bananaGeo = geo(bananaGeometry());
  const bombGeo = geo(bombGeometry());
  const rocketGeo = geo(rocketGeometry());
  const sparkGeo = geo(new SphereGeometry(0.09, 8, 6));
  const itemMat = mat({ vertexColors: true, roughness: 0.35 }, GLOSS);
  const bombMat = mat(
    { vertexColors: true, roughness: 0.25, emissive: "#ff2a10", emissiveIntensity: 0 },
    GLOSS,
  );
  const sparkMat = new MeshBasicMaterial({ color: new Color("#ffb030").multiplyScalar(6) });
  materials.push(sparkMat);

  const makeTrap = (kind: "banana" | "bomb"): Object3D => {
    if (kind === "banana") {
      return mesh(bananaGeo, itemMat);
    }
    const bomb = mesh(bombGeo, bombMat);
    const spark = mesh(sparkGeo, sparkMat, false);
    spark.position.copy(FUSE_TIP);
    bomb.add(spark);
    return bomb;
  };
  const makeRocket = (): Object3D => mesh(rocketGeo, itemMat);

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
        kv.tail.emissiveIntensity = k.controls.brake ? 5 : night ? 1.6 : 0.25;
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
      bombMat.emissiveIntensity = Math.sin(clock * 10) > 0 ? 0.22 : 0;

      reconcile(rockets, race.rockets, makeRocket);
      for (const r of race.rockets) {
        const obj = rockets.get(r.id)!;
        obj.position.set(r.pos.x, surfaceAt(r.pos) + 0.9, r.pos.y);
        obj.rotation.set(clock * 9, -r.heading, 0, "YXZ");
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
      boxGlow.dispose();
      beamTex?.dispose();
    },
  };
}
