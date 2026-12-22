import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import type { Blending, IUniform, Scene } from "three";
import { PALETTE } from "@couch/theme";
import { RINGS } from "./arena.ts";
import type { Setting } from "./conditions.ts";
import { drawnAt, newDrawn } from "./drawn.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import type { PickupKind } from "./pickups.ts";
import { CLOUD_LEVEL, LOOKS } from "./settings.ts";
import { SUMO, radiusOf } from "./sumo.ts";
import type { Moment, Wrestler } from "./sumo.ts";
import { BODY } from "./wrestlerModel.ts";

export interface Fx {
  update(events: Array<SumoEvent>, dt: number): void;
  dispose(): void;
}

/** Dust is not lit, so each setting gives it a colour that shows on its clay. */
const DUST: Record<Setting, string> = { sunset: "#dcae74", lanterns: "#dcae74", snow: "#fdfaf2" };
const PICKUP: Record<PickupKind, string> = {
  giant: "#ffb52e",
  shockwave: "#a45cff",
  spikes: "#ff6a5e",
  ice: "#7fe0ff",
};
const HOT = PALETTE.gold; // heart of a clean hit
const STEEL = PALETTE.blue; // a blocked one
// All sizes and heights below are for a wrestler of the model's own size; BODY makes them his.
const STEP = 1.1 * BODY; // m walked per puff
const SKID = 0.5 * BODY; // m slid per puff
const ROLL_DUST = 1.3 * BODY; // m rolled per puff

// --- Particles ------------------------------------------------------------------------------------

/** What a particle looks like. */
const PUFF = 0;
const CONFETTI = 1;
const RIPPLE = 0; // a ring on the floor
const BURST = 1; // a star facing the camera
const SHIELD = 2; // a ring segment facing the camera
const WAVE = 3; // the shockwave, on the floor

/** Filled in and handed to `Pool.add`, so a burst allocates nothing. */
const p = {
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  life: 1,
  /** s until it appears. */
  delay: 0,
  /** m across at birth, and how much that grows over its life. */
  size: 1,
  grow: 1,
  gravity: 0,
  spin: 0,
  kind: 0,
};
const STRIDE = 16;

const PARTICLE = /* glsl */ `
  attribute vec4 birth; // position, time
  attribute vec4 tint; // colour, life
  attribute vec4 motion; // velocity, size
  attribute vec4 extra; // gravity, growth, spin, kind
  uniform float uTime;
  uniform float uDrag;
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vAge;
  varying float vKind;
  varying float vSize;
  float age() { return (uTime - birth.w) / tint.w; }
  vec3 travelled(float s) {
    return birth.xyz + motion.xyz * (1.0 - exp(-uDrag * s)) / uDrag - vec3(0.0, extra.x * s * s * 0.5, 0.0);
  }
  void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
  void hand(float t) {
    vAt = position.xy * 2.0;
    vTint = tint.rgb;
    vAge = t;
    vKind = extra.w;
    vSize = motion.w * extra.y;
  }`;

/** A fixed number of quads the graphics card moves by itself; the oldest makes room for a new one. */
class Pool {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private data: Float32Array;
  private buffer: InstancedInterleavedBuffer;
  private next = 0;
  private capacity: number;
  private time: IUniform<number>;

  constructor(
    capacity: number,
    time: IUniform<number>,
    drag: number,
    vertex: string,
    fragment: string,
    blending: Blending = NormalBlending,
  ) {
    this.capacity = capacity;
    this.time = time;
    this.data = new Float32Array(capacity * STRIDE);
    for (let i = 0; i < capacity; i++) {
      this.data[i * STRIDE + 3] = -1000; // long gone
      this.data[i * STRIDE + 7] = 1;
    }
    this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE);
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    ["birth", "tint", "motion", "extra"].forEach((name, i) => {
      geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    });
    geometry.instanceCount = capacity;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { uTime: time, uDrag: { value: drag } },
        vertexShader: PARTICLE + vertex,
        fragmentShader: fragment,
        blending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** Adds `p` in `color`, `gain` times as bright. */
  add(color: Color, gain = 1): void {
    const { data } = this;
    const i = this.next * STRIDE;
    this.next = (this.next + 1) % this.capacity;
    data[i] = p.x;
    data[i + 1] = p.y;
    data[i + 2] = p.z;
    data[i + 3] = this.time.value + p.delay;
    p.delay = 0;
    data[i + 4] = color.r * gain;
    data[i + 5] = color.g * gain;
    data[i + 6] = color.b * gain;
    data[i + 7] = p.life;
    data[i + 8] = p.vx;
    data[i + 9] = p.vy;
    data[i + 10] = p.vz;
    data[i + 11] = p.size;
    data[i + 12] = p.gravity;
    data[i + 13] = p.grow;
    data[i + 14] = p.spin;
    data[i + 15] = p.kind;
    this.buffer.needsUpdate = true;
  }
}

/** Round puffs, a little shaded so they look like clay dust rather than fog; and paper confetti. */
const DUST_VERTEX = /* glsl */ `
  void main() {
    float t = age();
    if (t >= 1.0 || t < 0.0) { hide(); return; }
    hand(t);
    vec4 at = modelViewMatrix * vec4(travelled(t * tint.w), 1.0);
    float size = motion.w * mix(1.0, extra.y, sqrt(t));
    vec2 corner = position.xy;
    if (extra.w > 0.5) {
      // Paper turning over as it falls.
      corner.x *= cos(extra.z * t * tint.w);
      corner *= vec2(1.0, 0.6);
    }
    float a = extra.w > 0.5 ? extra.z * t * 0.5 : 0.0;
    corner = mat2(cos(a), sin(a), -sin(a), cos(a)) * corner;
    at.xy += corner * size;
    gl_Position = projectionMatrix * at;
  }`;
const DUST_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vAge;
  varying float vKind;
  void main() {
    if (vKind > 0.5) {
      gl_FragColor = vec4(vTint, 1.0 - smoothstep(0.75, 1.0, vAge));
      #include <colorspace_fragment>
      return;
    }
    float r = length(vAt);
    float alpha = (1.0 - smoothstep(0.7, 1.0, r)) * 0.85 * (1.0 - vAge) * (1.0 - vAge * 0.5);
    gl_FragColor = vec4(vTint * mix(0.82, 1.0, smoothstep(-0.7, 0.5, vAt.y)), alpha);
    #include <colorspace_fragment>
  }`;

/** Sparks are streaks along the way they fly. */
const SPARK_VERTEX = /* glsl */ `
  void main() {
    float t = age();
    if (t >= 1.0 || t < 0.0) { hide(); return; }
    hand(t);
    float s = t * tint.w;
    vec4 at = modelViewMatrix * vec4(travelled(s), 1.0);
    vec4 before = modelViewMatrix * vec4(travelled(max(0.0, s - 0.05)), 1.0);
    vec2 way = at.xy - before.xy;
    float far = length(way);
    vec2 along = far > 0.001 ? way / far : vec2(0.0, 1.0);
    float size = motion.w * (1.0 - 0.6 * t);
    at.xy += along * position.y * (size + far) + vec2(-along.y, along.x) * position.x * size;
    gl_Position = projectionMatrix * at;
  }`;
const SPARK_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vAge;
  void main() {
    float solid = 1.0 - smoothstep(0.7, 1.0, length(vAt));
    gl_FragColor = vec4(vTint, solid * (1.0 - vAge * vAge));
    #include <colorspace_fragment>
  }`;

/** Rings on the floor, and flat signs that face the camera at the point of a hit. */
const MARK_VERTEX = /* glsl */ `
  void main() {
    float t = age();
    if (t >= 1.0 || t < 0.0) { hide(); return; }
    hand(t);
    bool faces = extra.w > 0.5 && extra.w < 2.5;
    if (faces) {
      vec4 at = modelViewMatrix * vec4(birth.xyz, 1.0);
      float grown = 1.0 - pow(1.0 - t, 4.0);
      float size = motion.w * mix(0.45, 1.0, grown);
      mat2 turn = mat2(cos(extra.z), sin(extra.z), -sin(extra.z), cos(extra.z));
      at.xy += turn * position.xy * size;
      at.z += extra.y; // before the two who collide, or behind the one who falls
      gl_Position = projectionMatrix * at;
    } else {
      vec3 at = birth.xyz + vec3(position.x, 0.0, position.y) * 2.0 * vSize;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    }
  }`;
const MARK_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vTint;
  varying float vAge;
  varying float vKind;
  varying float vSize;
  void main() {
    float r = length(vAt);
    float out_ = 1.0 - pow(1.0 - vAge, 2.5);
    float fade = 1.0 - vAge;
    float alpha;
    vec3 color = vTint;
    if (vKind < 0.5) {
      float width = 0.32 * fade + 0.05;
      float d = abs(r - out_ * (1.0 - width / vSize)) * vSize;
      alpha = (1.0 - smoothstep(width * 0.6, width, d)) * fade;
    } else if (vKind < 1.5) {
      // Eight points, every second one shorter.
      float a = atan(vAt.y, vAt.x);
      float point = abs(fract(a / 6.2832 * 8.0) - 0.5) * 2.0;
      float reach = mix(0.3, 0.62 + 0.38 * step(0.0, cos(a * 4.0 + 0.4)), pow(point, 2.2));
      float gone = smoothstep(0.25, 1.0, vAge) * 0.9;
      alpha = (1.0 - smoothstep(reach - 0.05, reach, r)) * smoothstep(gone - 0.08, gone, r + 0.02);
      color = mix(vec3(1.0, 0.92, 0.68), vTint, smoothstep(0.08, 0.36, r / max(reach, 0.01)));
      alpha *= 1.0 - smoothstep(0.7, 1.0, vAge);
    } else if (vKind < 2.5) {
      // A shield: two arcs toward the attacker.
      float a = abs(atan(vAt.y, vAt.x));
      float arc = 1.0 - smoothstep(0.95, 1.05, a);
      float outer = smoothstep(0.74, 0.78, r) * (1.0 - smoothstep(0.94, 0.98, r));
      float inner = smoothstep(0.52, 0.55, r) * (1.0 - smoothstep(0.62, 0.65, r)) * 0.7;
      alpha = arc * max(outer, inner) * (1.0 - smoothstep(0.45, 1.0, vAge));
    } else {
      // A wall of air with ripples behind it.
      float d = (out_ - r) * vSize;
      float front = smoothstep(-0.1, 0.0, d) * (1.0 - smoothstep(0.28, 0.4, d));
      float behind = smoothstep(0.0, 0.1, d) * exp(-max(d, 0.0) * 0.8) * (0.5 + 0.5 * cos(d * 7.0));
      alpha = max(front, behind * 0.8) * min(1.0, fade * 1.6) * step(r, 1.0);
      color = mix(vTint, vec3(1.0), front * 0.3);
    }
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }`;

// --- Roll trails ----------------------------------------------------------------------------------

const TRAIL = { points: 26, life: 0.55, gap: 0.3, wide: 0.62, y: 0.045 };

/** A ribbon on the floor behind every rolling wrestler, in his colour. */
class Trails {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private lines: Array<{ x: Float32Array; z: Float32Array; born: Float32Array; used: number }>;
  private position: BufferAttribute;
  private alpha: BufferAttribute;

  constructor(colors: ReadonlyArray<Color>) {
    const { points } = TRAIL;
    const corners = colors.length * points * 2;
    this.lines = colors.map(() => ({
      x: new Float32Array(points),
      z: new Float32Array(points),
      born: new Float32Array(points),
      used: 0,
    }));
    this.position = new BufferAttribute(new Float32Array(corners * 3), 3);
    this.alpha = new BufferAttribute(new Float32Array(corners * 2), 2);
    const tint = new Float32Array(corners * 3);
    const index: Array<number> = [];
    colors.forEach((c, line) => {
      for (let i = 0; i < points; i++) {
        const at = (line * points + i) * 2;
        c.toArray(tint, at * 3);
        c.toArray(tint, at * 3 + 3);
        if (i + 1 < points) {
          index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("fade", this.alpha);
    geometry.setAttribute("tint", new BufferAttribute(tint, 3));
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          attribute vec2 fade;
          attribute vec3 tint;
          varying vec2 vFade;
          varying vec3 vTint;
          void main() {
            vFade = fade;
            vTint = tint;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vFade;
          varying vec3 vTint;
          void main() {
            float edge = 1.0 - smoothstep(0.75, 1.0, abs(vFade.y));
            // Streaks, like something heavy dragged over the clay.
            float streak = 0.75 + 0.25 * sin(vFade.y * 11.0);
            gl_FragColor = vec4(vTint, vFade.x * edge * streak * 0.8);
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  start(line: number): void {
    this.lines[line].used = 0;
  }

  /** Lays the ribbon of one wrestler up to where he is drawn now. */
  update(line: number, w: Wrestler, drawn: Moment, now: number): void {
    const l = this.lines[line];
    const { points } = TRAIL;
    if (w.mode === "roll") {
      const n = l.used;
      const moved = n < 2 || Math.hypot(drawn.x - l.x[n - 2], drawn.y - l.z[n - 2]) > TRAIL.gap;
      if (moved && n === points) {
        l.x.copyWithin(0, 1);
        l.z.copyWithin(0, 1);
        l.born.copyWithin(0, 1);
      } else if (moved) {
        l.used++;
      }
      // The last point stays with him.
      const last = l.used - 1;
      l.x[last] = drawn.x;
      l.z[last] = drawn.y;
      l.born[last] = now;
    }
    const wide = TRAIL.wide * radiusOf(w);
    let nx = 0;
    let nz = 0;
    for (let i = 0; i < points; i++) {
      const at = Math.min(i, l.used - 1);
      const corner = (line * points + i) * 2;
      if (at < 0) {
        this.alpha.setX(corner, 0);
        this.alpha.setX(corner + 1, 0);
        continue;
      }
      const a = Math.max(0, at - 1);
      const b = Math.min(l.used - 1, at + 1);
      const dx = l.x[b] - l.x[a];
      const dz = l.z[b] - l.z[a];
      const long = Math.hypot(dx, dz);
      if (long > 0.001) {
        nx = -dz / long;
        nz = dx / long;
      }
      const left = Math.max(0, 1 - (now - l.born[at]) / TRAIL.life);
      const half = wide * (0.45 + 0.55 * left);
      this.position.setXYZ(corner, l.x[at] + nx * half, TRAIL.y, l.z[at] + nz * half);
      this.position.setXYZ(corner + 1, l.x[at] - nx * half, TRAIL.y, l.z[at] - nz * half);
      this.alpha.setXY(corner, left, 1);
      this.alpha.setXY(corner + 1, left, -1);
    }
    this.position.needsUpdate = true;
    this.alpha.needsUpdate = true;
  }
}

// --- What happens when ----------------------------------------------------------------------------

const spread = (size: number) => (Math.random() - 0.5) * 2 * size;

/** Dust, sparks, trails and rings; `colors` maps wrestlers to their colours. */
export function createFx(
  scene: Scene,
  match: SumoMatch,
  colors: Record<string, string>,
  setting: Setting,
): Fx {
  const time = { value: 0 };
  const dust = new Pool(420, time, 3, DUST_VERTEX, DUST_FRAGMENT);
  const sparks = new Pool(360, time, 2.6, SPARK_VERTEX, SPARK_FRAGMENT);
  const marks = new Pool(40, time, 1, MARK_VERTEX, MARK_FRAGMENT);
  const own = new Map(match.wrestlers.map((w) => [w.id, new Color(colors[w.id])]));
  const trails = new Trails(match.wrestlers.map((w) => own.get(w.id)!));
  const meshes = [trails.mesh, marks.mesh, dust.mesh, sparks.mesh];
  meshes.forEach((mesh, i) => {
    mesh.renderOrder = 5 + i; // over the clouds, ice and light beams
    scene.add(mesh);
  });

  const clay = new Color(DUST[setting]);
  const cloud = new Color(LOOKS[setting].cloud.lit).lerp(new Color("#ffffff"), 0.25);
  const hot = new Color(HOT);
  const steel = new Color(STEEL);
  const bright = new Color("#fff3d0");
  const pickup = {
    giant: new Color(PICKUP.giant),
    shockwave: new Color(PICKUP.shockwave),
    spikes: new Color(PICKUP.spikes),
    ice: new Color(PICKUP.ice),
  };
  const mixed = new Color();
  /** m each wrestler has gone since his last puff, where he was, and whether he fell into the clouds. */
  const paths = match.wrestlers.map((w) => ({ far: 0, x: w.pos.x, y: w.pos.y, sunk: false }));

  /** `count` puffs flying out from (x, z) at up to `speed`. */
  const puffs = (
    color: Color,
    x: number,
    z: number,
    count: number,
    speed: number,
    size: number,
    y = 0.15,
  ) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 2 * Math.PI;
      const v = speed * (0.35 + 0.65 * Math.random());
      p.x = x + Math.cos(a) * 0.3 * BODY;
      p.y = y;
      p.z = z + Math.sin(a) * 0.3 * BODY;
      p.vx = Math.cos(a) * v;
      p.vy = 0.4 + Math.random() * speed * 0.3;
      p.vz = Math.sin(a) * v;
      p.size = size * BODY * (0.6 + 0.6 * Math.random());
      p.grow = 2;
      p.life = 0.45 + 0.35 * Math.random();
      p.gravity = 0;
      p.spin = 0;
      p.kind = PUFF;
      dust.add(color);
    }
  };

  /** `count` sparks from a point; (dx, dz) is the way most of them fly, or 0. */
  const spray = (
    color: Color,
    gain: number,
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    dx = 0,
    dz = 0,
  ) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 2 * Math.PI;
      const v = speed * (0.3 + 0.7 * Math.random());
      p.x = x;
      p.y = y * BODY;
      p.z = z;
      p.vx = (Math.cos(a) * 0.8 + dx) * v;
      p.vy = (0.25 + 0.75 * Math.random()) * v * 0.8;
      p.vz = (Math.sin(a) * 0.8 + dz) * v;
      p.size = (0.13 + 0.08 * Math.random()) * BODY;
      p.grow = 1;
      p.life = 0.3 + 0.4 * Math.random();
      p.gravity = 14;
      p.spin = 0;
      p.kind = 0;
      sparks.add(color, Math.min(gain, 1));
    }
  };

  const mark = (
    kind: number,
    color: Color,
    gain: number,
    x: number,
    y: number,
    z: number,
    size: number,
    life: number,
    spin = 0,
    /** m toward the camera, for the signs that face it. */
    nearer = 1,
  ) => {
    p.x = x;
    p.y = y * BODY;
    p.z = z;
    p.vx = p.vy = p.vz = p.gravity = 0;
    p.size = kind === WAVE ? size : size * BODY; // the wave is as wide as the rules say
    // For what lies on the floor this multiplies the size again.
    p.grow = kind === BURST || kind === SHIELD ? nearer * BODY : nearer;
    p.life = life;
    p.spin = spin;
    p.kind = kind;
    marks.add(color, Math.min(gain, 1));
  };

  const confetti = (color: Color, x: number, z: number) => {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 2 * Math.PI;
      const v = 2 + 7 * Math.random();
      p.x = x;
      p.y = 2.2 * BODY;
      p.z = z;
      p.vx = Math.cos(a) * v;
      p.vy = 9 + 9 * Math.random();
      p.vz = Math.sin(a) * v;
      p.size = 0.26 + 0.14 * Math.random();
      p.grow = 1;
      p.life = 1.5 + 0.8 * Math.random();
      p.delay = 0.2 + 0.25 * Math.random(); // once the slow motion is over
      p.gravity = 3.2;
      p.spin = 6 + 8 * Math.random();
      p.kind = CONFETTI;
      dust.add(i % 3 === 0 ? bright : color);
    }
  };

  const find = (id: string) => match.wrestlers.find((w) => w.id === id)!;

  const onHit = (e: Extract<SumoEvent, { type: "hit" }>) => {
    const { force } = e;
    const { x, y: z } = e.pos;
    const by = find(e.by);
    const to = find(e.to);
    const long = Math.hypot(to.pos.x - by.pos.x, to.pos.y - by.pos.y) || 1;
    const dx = (to.pos.x - by.pos.x) / long;
    const dz = (to.pos.y - by.pos.y) / long;
    puffs(clay, x, z, Math.round(3 + 9 * force), 1.5 + 5 * force, 0.4 + 0.35 * force);
    if (e.blocked) {
      // Thrown back at the attacker: cold, short and hard.
      const turn = Math.atan2(dz * 0.77, -dx);
      mark(SHIELD, steel, 1.5, x, 1.1, z, 2.2 + 1.8 * force, 0.4, turn);
      spray(steel, 1.8, x, 1.1, z, Math.round(4 + 12 * force), 4 + 6 * force, -dx * 0.8, -dz * 0.8);
      return;
    }
    if (force < 0.2) {
      return; // a nudge only raises dust
    }
    mixed.copy(own.get(e.by)!).lerp(hot, 0.3);
    mark(
      BURST,
      mixed,
      1 + 0.6 * force,
      x,
      1.2,
      z,
      1.2 + 3.6 * force,
      0.22 + 0.2 * force,
      spread(3),
      1.6,
    );
    spray(
      mixed,
      1.6 + 1.2 * force,
      x,
      1.1,
      z,
      Math.round(5 + 34 * force ** 2),
      4 + 10 * force,
      dx * 0.6,
      dz * 0.6,
    );
    if (force > 0.45) {
      mark(RIPPLE, bright, 1.1, x, 0.07, z, 1.2 + 2.6 * force, 0.4);
    }
  };

  const onOut = (e: Extract<SumoEvent, { type: "out" }>) => {
    const { x, y: z } = e.pos;
    const color = own.get(e.id)!;
    puffs(clay, x, z, e.last ? 16 : 9, e.last ? 6 : 4, 0.6);
    spray(color, e.last ? 2.4 : 2.2, x, 0.8, z, e.last ? 50 : 24, e.last ? 17 : 9);
    mark(RIPPLE, color, 1.3, x, 0.07, z, e.last ? 5 : 2.6, e.last ? 0.6 : 0.45);
    if (e.last) {
      mark(BURST, mixed.copy(color).lerp(hot, 0.2), 1.1, x, 1, z, 7.5, 0.24, 0.3, -1);
    }
  };

  const onEvent = (e: SumoEvent) => {
    if (e.type === "hit") {
      onHit(e);
    } else if (e.type === "out") {
      onOut(e);
    } else if (e.type === "launch") {
      const w = find(e.id);
      trails.start(match.wrestlers.indexOf(w));
      const back = radiusOf(w);
      puffs(
        clay,
        w.pos.x - Math.cos(w.heading) * back,
        w.pos.y - Math.sin(w.heading) * back,
        Math.round(4 + 8 * e.power),
        2 + 3 * e.power,
        0.5,
      );
    } else if (e.type === "drum") {
      const { x, y: z } = e.pos;
      const color = own.get(e.id)!;
      mark(RIPPLE, hot, 1.3, x, 0.07, z, 2.6, 0.5);
      mark(RIPPLE, color, 1.1, x, 0.08, z, 1.7, 0.5);
      spray(hot, 2.2, x, 1, z, 10, 6);
    } else if (e.type === "pickup") {
      const { x, y: z } = e.pos;
      const color = pickup[e.kind];
      spray(color, 2.4, x, 1.2, z, 18, 7);
      if (e.kind === "shockwave") {
        const { pos } = find(e.id);
        mark(WAVE, color, 1.4, pos.x, 0.09, pos.y, SUMO.shockwave.radius, 0.6);
        puffs(clay, pos.x, pos.y, 18, 11, 0.6);
      } else {
        mark(RIPPLE, color, 1.2, x, 0.07, z, 1.8, 0.45);
      }
    } else if (e.type === "drop") {
      const radius = RINGS[e.ring + 1];
      for (let i = 0; i < 34; i++) {
        const a = ((i + Math.random()) / 34) * 2 * Math.PI;
        puffs(clay, Math.cos(a) * (radius + 0.4), Math.sin(a) * (radius + 0.4), 1, 2.5, 0.65);
      }
    } else if (e.type === "win" && e.id !== null) {
      const { pos } = find(e.id);
      confetti(own.get(e.id)!, pos.x, pos.y);
    } else if (e.type === "round") {
      match.wrestlers.forEach((w, i) => {
        Object.assign(paths[i], { far: 0, x: w.pos.x, y: w.pos.y, sunk: false });
        trails.start(i);
      });
    }
  };

  const drawn = newDrawn();

  /** Dust from feet, slides and rolls, and the hole in the clouds where someone went through. */
  const follow = (w: Wrestler, pos: Moment, i: number) => {
    const path = paths[i];
    if (w.mode === "out") {
      if (!path.sunk && pos.height < CLOUD_LEVEL + 1) {
        path.sunk = true;
        puffs(cloud, pos.x, pos.y, 14, 5, 1.5, CLOUD_LEVEL + 1.6);
      }
      return;
    }
    path.far += Math.hypot(pos.x - path.x, pos.y - path.y);
    path.x = pos.x;
    path.y = pos.y;
    const sliding = w.knocked > 0;
    const gap = w.mode === "roll" ? ROLL_DUST : sliding ? SKID : STEP;
    if (path.far > gap) {
      path.far = 0;
      const back = (w.mode === "roll" ? 0.7 : 0.3) * BODY;
      puffs(
        clay,
        pos.x - Math.cos(pos.heading) * back,
        pos.y - Math.sin(pos.heading) * back,
        w.mode === "roll" || sliding ? 2 : 1,
        0.9,
        w.giant > 0 ? 0.65 : 0.36,
      );
    }
  };

  return {
    update(events, dt) {
      time.value += dt;
      events.forEach(onEvent);
      match.wrestlers.forEach((w, i) => {
        drawnAt(match, w, drawn);
        follow(w, drawn, i);
        trails.update(i, w, drawn, time.value);
      });
    },
    dispose() {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
