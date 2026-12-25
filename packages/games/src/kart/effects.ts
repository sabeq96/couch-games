import {
  Color,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Scene } from "three";
import type { Conditions } from "../home/conditions.ts";
import type { Kart } from "./kart.ts";
import { KART, grounded } from "./kart.ts";
import type { KartPose } from "./pose.ts";
import type { Race, RaceEvent } from "./race.ts";
import type { Air } from "./shader.ts";
import { NOISE } from "./shader.ts";
import { roadHeight, surfaceHeight } from "./terrain.ts";
import { TRACK } from "./track.ts";

const COUNT = 1400; // puffs alive at once; the oldest make room
const HALF = TRACK.width / 2;

/** One puff of smoke, dust or fire. */
interface Puff {
  at: Vector3;
  velocity: Vector3;
  /** Diameter at the start and the end, m. */
  size: readonly [number, number];
  color: Color;
  alpha: number;
  /** 0 = smoke that covers, 1 = fire that only adds light. */
  glow: number;
  life: number;
  age: number;
  /** 0…1, picks its shape. */
  seed: number;
  /** m/s² downward. */
  fall: number;
  /** Share of the speed lost per second. */
  drag: number;
}

const VERTEX = /* glsl */ `
  attribute vec4 spot;
  attribute vec4 tint;
  attribute vec2 kind;
  varying vec2 vAt;
  varying vec4 vTint;
  varying vec2 vKind;
  void main() {
    vAt = position.xy * 2.0;
    vTint = tint;
    vKind = kind;
    vec4 seen = viewMatrix * vec4(spot.xyz, 1.0);
    seen.xy += position.xy * spot.w;
    gl_Position = projectionMatrix * seen;
  }
`;

const FRAGMENT = /* glsl */ `
  ${NOISE}
  varying vec2 vAt;
  varying vec4 vTint;
  varying vec2 vKind;
  void main() {
    float r = length(vAt);
    float lumps = sFbm(vAt * 1.6 + vKind.y * 40.0);
    float a = smoothstep(1.0, 0.6, r + mix(0.7, 0.15, vKind.x) * (lumps - 0.4)) * vTint.a;
    if (a < 0.004) discard;
    // Smoke is lit from above; fire is hottest in the middle.
    float light = mix(0.75 + 0.35 * vAt.y + 0.3 * (lumps - 0.5), 1.0 + 0.5 * (1.0 - r), vKind.x);
    gl_FragColor = vec4(vTint.rgb * light, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Premultiplied last: converting a faded colour to screen colours would brighten it.
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vKind.x));
  }
`;

const FIRE = [new Color("#ff8c14").multiplyScalar(1.1), new Color("#f0401c")];
const FLAME = new Color("#2894f0");
const SPARK = new Color("#ffd66b").multiplyScalar(1.3);
const PARTY = ["#ffd66b", "#d9939b", "#58bccb", "#80ad4a"].map((c) => new Color(c));
const RATE = 1 / 60; // s between the puffs each wheel, pipe or rocket gives off

const spread = (reach: number) => (Math.random() - 0.5) * 2 * reach;

/** Point in the frame of a kart: `ahead`, `up` and `right` m from it. */
const from = (k: Kart, lift: number, ahead: number, up: number, right: number) => {
  const nose = k.heading + k.slip;
  const [c, s] = [Math.cos(nose), Math.sin(nose)];
  return new Vector3(
    k.pos.x + c * ahead - s * right,
    surfaceHeight(k.along, k.cut) + lift + up,
    k.pos.y + s * ahead + c * right,
  );
};
const drift = (k: Kart, share: number, wide: number, up: number) =>
  new Vector3(
    Math.cos(k.heading) * k.speed * share + spread(wide),
    up * (0.5 + Math.random()),
    Math.sin(k.heading) * k.speed * share + spread(wide),
  );

export interface Effects {
  /** Dust, spray, flames and trails of what moves now, and bursts for what just happened. */
  update(events: ReadonlyArray<RaceEvent>, poses: ReadonlyArray<KartPose>, dt: number): void;
  dispose(): void;
}

/** Everything that puffs, burns and sparks, all in one draw call. */
export function createEffects(
  scene: Scene,
  race: Race,
  { time, weather }: Conditions,
  air: Air,
): Effects {
  const dim = time === "night" ? 0.65 : 1;
  const dull = (color: string) => new Color(color).multiplyScalar(dim);
  // Loose ground thrown up by wheels off the road.
  const dust = dull(weather === "snow" ? "#f4fbff" : "#b9a06e");
  const spray = dull(weather === "snow" ? "#f4fbff" : "#a9c4d4");
  const water = [dull("#bfe6f2"), dull("#f4fbff")];
  const smoke = dull("#f4ead0");
  const soot = dull("#7a5646");

  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute("position", quad.getAttribute("position"));
  const attribute = (name: string, size: number) => {
    const data = new InstancedBufferAttribute(new Float32Array(COUNT * size), size);
    data.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, data);
    return data;
  };
  const spot = attribute("spot", 4);
  const tint = attribute("tint", 4);
  const kind = attribute("kind", 2);
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...air },
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let puffs: Array<Puff> = [];
  const add = (
    at: Vector3,
    velocity: Vector3,
    puff: Omit<Puff, "at" | "velocity" | "age" | "seed">,
  ) => {
    puffs.push({ at, velocity, age: 0, seed: Math.random(), ...puff });
  };
  const trail = (k: Kart, lift: number) => {
    const fast = Math.abs(k.speed) / KART.maxSpeed;
    const down = grounded(k) && k.hop === 0 && lift < 0.1;
    for (const right of [-0.76, 0.76]) {
      if (!down || fast < 0.15) {
        break;
      }
      const wheel = from(k, 0, -0.9, 0.15, right);
      if (Math.abs(k.lateral) > HALF) {
        const size = [0.5, 1.9 + Math.random()] as const;
        const look = { color: dust, alpha: 0.3, glow: 0, life: 0.7, fall: 1, drag: 2 };
        add(wheel, drift(k, 0.25, 1.2, 1.8), { size, ...look });
      } else if (k.spin > 0 || k.drift !== 0) {
        const look = { color: smoke, alpha: 0.24, glow: 0, life: 0.6, fall: -0.6, drag: 2 };
        add(wheel, drift(k, 0.2, 0.8, 0.8), { size: [0.4, 1.7], ...look });
      } else if ((weather === "rain" || weather === "snow") && fast > 0.4) {
        const look = { color: spray, alpha: 0.22 * fast, glow: 0, life: 0.45, fall: 5, drag: 1 };
        add(wheel, drift(k, 0.35, 0.8, 2.6), { size: [0.3, 1.5], ...look });
      }
    }
    if (k.boost > 0 && k.fall === 0) {
      for (const right of [-0.2, 0.2]) {
        const pipe = from(k, lift, -1.6, 0.48, right);
        const hot = Math.random() < 0.5 ? FLAME : FIRE[0];
        const look = { color: hot, alpha: 0.95, glow: 0.3, life: 0.16, fall: 0, drag: 0 };
        add(pipe, drift(k, 0.72, 0.4, 0.2), { size: [0.85, 0.2], ...look });
      }
    }
  };

  /** Throws `n` puffs out of `at` in every direction at up to `speed` m/s. */
  const burst = (
    at: Vector3,
    n: number,
    speed: number,
    puff: Omit<Puff, "at" | "velocity" | "age" | "seed" | "color">,
    colors: ReadonlyArray<Color>,
  ) => {
    for (let i = 0; i < n; i++) {
      const turn = Math.random() * 2 * Math.PI;
      const up = Math.random();
      const out = speed * (0.35 + 0.65 * Math.random());
      const flat = Math.sqrt(1 - up * up) * out;
      const velocity = new Vector3(Math.cos(turn) * flat, up * out, Math.sin(turn) * flat);
      const life = puff.life * (0.6 + 0.4 * Math.random());
      add(at.clone(), velocity, { ...puff, life, color: colors[i % colors.length] });
    }
  };
  const sparks = (at: Vector3, n: number, colors: ReadonlyArray<Color> = [SPARK]) =>
    burst(
      at,
      n,
      9,
      { size: [0.22, 0.07], alpha: 1, glow: 0.2, life: 0.55, fall: 16, drag: 0.5 },
      colors,
    );

  const happen = (e: RaceEvent) => {
    if (e.type === "bump") {
      // As high as the karts that bumped: the nearest one.
      const off = (k: Kart) => Math.hypot(k.pos.x - e.x, k.pos.y - e.y);
      const by = race.karts.reduce((a, b) => (off(b) < off(a) ? b : a));
      sparks(new Vector3(e.x, surfaceHeight(by.along, by.cut) + 0.5, e.y), 10);
      return;
    }
    const k = "kartId" in e ? race.karts.find((kart) => kart.id === e.kartId) : undefined;
    if (!k) {
      return;
    }
    const at = new Vector3(k.pos.x, surfaceHeight(k.along, k.cut) + 0.7, k.pos.y);
    if (e.type === "respawn") {
      sparks(at, 14, PARTY);
    } else if (e.type === "fall") {
      // Into the pool: a splash where the water is.
      const drop = {
        size: [0.9, 0.5],
        alpha: 1,
        glow: 0,
        life: 0.9,
        fall: 24,
        drag: 1,
      } as const;
      burst(at.setY(1), 130, 19, drop, water);
    } else if (e.type === "pickup") {
      sparks(at.setY(at.y + 0.5), 22, PARTY);
    } else if (e.type === "hit" && e.by === "bomb") {
      const drop = { size: [1, 2], alpha: 0.9, glow: 0, life: 0.9, fall: 12, drag: 2 } as const;
      burst(at, 46, 14, drop, water);
    } else if (e.type === "hit" && (e.by === "banana" || e.by === "cat")) {
      sparks(at, 12, [PARTY[0]]);
    } else if (e.type === "hit") {
      const big = e.by === "bomb" ? 1 : 0.6;
      const heat = { alpha: 0.95, glow: 0.3, life: 0.5, fall: -2, drag: 4 };
      burst(at, 26 * big, 13 * big, { size: [1.4 * big, 3.2 * big], ...heat }, FIRE);
      const cloud = { alpha: 0.5, glow: 0, life: 1.5, fall: -1.5, drag: 3 };
      burst(at, 18 * big, 9 * big, { size: [1.2 * big, 4.4 * big], ...cloud }, [soot, smoke]);
      sparks(at, 34 * big);
    }
  };

  let due = 0;
  return {
    update(events, poses, dt) {
      events.forEach(happen);
      due += dt;
      while (due >= RATE) {
        due -= RATE;
        race.karts.forEach((k, i) => trail(k, poses[i].lift));
        for (const r of race.rockets) {
          const back = new Vector3(
            r.pos.x - Math.cos(r.heading) * 0.7,
            roadHeight(r.along) + 0.9,
            r.pos.y - Math.sin(r.heading) * 0.7,
          );
          const still = () => new Vector3(spread(0.5), 0.3, spread(0.5));
          const grey = { color: smoke, alpha: 0.3, glow: 0, life: 0.6, fall: -0.5, drag: 1 };
          add(back, still(), { size: [0.2, 0.8], ...grey });
        }
      }
      for (const p of puffs) {
        p.age += dt;
        p.velocity.multiplyScalar(Math.exp(-p.drag * dt));
        p.velocity.y -= p.fall * dt;
        p.at.addScaledVector(p.velocity, dt);
      }
      puffs = puffs.filter((p) => p.age < p.life).slice(-COUNT);
      puffs.forEach((p, i) => {
        const t = p.age / p.life;
        const size = p.size[0] + (p.size[1] - p.size[0]) * Math.sqrt(t);
        spot.setXYZW(i, p.at.x, p.at.y, p.at.z, size);
        tint.setXYZW(i, p.color.r, p.color.g, p.color.b, p.alpha * (1 - t));
        kind.setXY(i, p.glow, p.seed);
      });
      geometry.instanceCount = puffs.length;
      for (const data of [spot, tint, kind]) {
        data.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
