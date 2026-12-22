import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
} from "three";
import type { Conditions, Setting } from "./conditions.ts";
import { GROUND, GROUND_MARGIN } from "./ground.ts";
import type { Look } from "./look.ts";
import type { Air } from "./shader.ts";
import { HAZE_COLOR, NOISE, shade } from "./shader.ts";
import { TRACK_BOUNDS } from "./track.ts";
import { WEATHER_LAYER } from "./weather.ts";

/** A ring of land or buildings beyond the ground: `far` m out, `height` m high, sunk in haze. */
interface Ring {
  far: number;
  height: readonly [number, number];
  shape: "hills" | "peaks" | "mesas" | "blocks";
  color: string;
  /** What lies on top: grass tips, snow caps. */
  cap: string;
  /** Share of the haze it stands in, 0…1. */
  haze: number;
}

const RINGS: Record<Setting, ReadonlyArray<Ring>> = {
  meadow: [
    { far: 70, height: [10, 34], shape: "hills", color: "#3f7a34", cap: "#6fa544", haze: 0.35 },
    { far: 200, height: [40, 110], shape: "peaks", color: "#5a7a8c", cap: "#dfeaf2", haze: 0.6 },
  ],
  desert: [
    { far: 70, height: [8, 24], shape: "hills", color: "#c9813f", cap: "#eab367", haze: 0.35 },
    { far: 190, height: [30, 95], shape: "mesas", color: "#a8502f", cap: "#d98a55", haze: 0.52 },
  ],
  snow: [
    { far: 70, height: [10, 36], shape: "hills", color: "#8fabcc", cap: "#f2f7fd", haze: 0.35 },
    { far: 190, height: [60, 150], shape: "peaks", color: "#4e6a92", cap: "#f4f9ff", haze: 0.48 },
  ],
  city: [
    { far: 60, height: [22, 70], shape: "blocks", color: "#8d8fa6", cap: "#a9a5b0", haze: 0.42 },
    { far: 150, height: [50, 150], shape: "blocks", color: "#7c84a4", cap: "#98a0ba", haze: 0.66 },
  ],
};

const VERTEX = /* glsl */ `
  attribute vec3 tint;
  attribute vec2 pane;
  varying vec3 vTint;
  varying vec2 vPane;
  varying vec3 vWorld;
  void main() {
    vTint = tint;
    vPane = pane;
    vWorld = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  ${NOISE}
  ${HAZE_COLOR}
  uniform vec3 fillColor;
  uniform float haze;
  uniform float lit;
  varying vec3 vTint;
  varying vec2 vPane;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 ray = normalize(vWorld - cameraPosition);
    n *= -sign(dot(n, ray));
    vec3 col = vTint * (0.9 + 0.2 * sFbm(vWorld.xz * 0.05 + vWorld.y * 0.08));
    col *= fillColor * (0.75 + 0.25 * n.y) + sunColor * max(dot(n, sunDir), 0.0) * 0.32;
    float mist = clamp(haze + 0.35 * exp(-vWorld.y * 0.06), 0.0, 1.0);
    col = mix(col, hazeAlong(ray, skyColor), mist);
    #ifdef PANES
      // Lit windows, brighter than the haze they shine through.
      vec2 cell = floor(vPane);
      vec2 at = abs(fract(vPane) - 0.5);
      float on = step(at.x, 0.3) * step(at.y, 0.32) * step(0.72, sHash(cell + 3.0));
      col += lit * on * (1.0 - haze) * mix(vec3(0.9, 0.5, 0.18), vec3(0.4, 0.5, 0.8), step(0.8, sHash(cell + 9.0)));
    #endif
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** 0…1, different for every `i`. */
const rand = (i: number) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43_758.5453) % 1;
/** Smooth random hills along a closed ring, `n` of them. */
const wave = (t: number, n: number, seed: number) => {
  const x = t * n;
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return rand((i % n) + seed) * (1 - s) + rand(((i + 1) % n) + seed) * s;
};

/** Triangles of the ring, with a colour and a window grid per corner. */
class Land {
  positions: Array<number> = [];
  tints: Array<number> = [];
  panes: Array<number> = [];

  corner(p: ReadonlyArray<number>, c: Color, pane: ReadonlyArray<number> = [0, 0]): void {
    this.positions.push(p[0], p[1], p[2]);
    this.tints.push(c.r, c.g, c.b);
    this.panes.push(pane[0], pane[1]);
  }
}

const B = TRACK_BOUNDS;
const CENTRE = { x: (B.minX + B.maxX) / 2, y: (B.minY + B.maxY) / 2 };
const REACH = {
  x: (B.maxX - B.minX) / 2 + GROUND_MARGIN,
  y: (B.maxY - B.minY) / 2 + GROUND_MARGIN,
};

/** Point of a ring `far` m beyond the ground at `t` (0…1) of the way round. */
function around(t: number, far: number): [number, number] {
  const a = t * 2 * Math.PI;
  // A rounded box, so it follows the ground instead of cutting its corners.
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const k = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25;
  return [CENTRE.x + c * k * (REACH.x + far), CENTRE.y + s * k * (REACH.y + far)];
}

function ridge(land: Land, ring: Ring, seed: number): void {
  const steps = ring.shape === "hills" ? 90 : 120;
  const rows = 5;
  const [low, high] = ring.height;
  const [base, cap] = [new Color(ring.color), new Color(ring.cap)];
  const top = (t: number, i: number) => {
    const h = wave(t, 11, seed) * 0.6 + wave(t, 29, seed + 50) * 0.4;
    if (ring.shape === "mesas") {
      return low * 0.3 + (high - low) * (Math.floor(h * 4.5) / 4) ** 1.3 + 3 * rand(i + seed);
    }
    const jag = ring.shape === "peaks" ? 0.28 * (rand(i + seed) - 0.5) : 0;
    return low + (high - low) * Math.max(0, h * 1.3 - 0.15 + jag);
  };
  const point = (i: number, row: number): [number, number, number, number] => {
    const k = i % steps;
    const t = k / steps;
    const up = row / (rows - 1);
    // Leans back as it rises; mesas stay steep.
    const lean = ring.shape === "mesas" ? 14 : 62;
    const wobble = (rand(k * 7 + row * 13 + seed) - 0.5) * (row === 0 ? 0 : 9);
    const [x, z] = around(t, ring.far + up * lean + wobble);
    const h = top(t, k) * up ** (ring.shape === "hills" ? 0.7 : 1.15);
    return [x, h - 3, z, up];
  };
  const tint = (p: readonly [number, number, number, number]) =>
    base.clone().lerp(cap, Math.max(0, Math.min(1, (p[1] / high - 0.42) * 3)) * p[3]);
  for (let i = 0; i < steps; i++) {
    for (let r = 0; r < rows - 1; r++) {
      const quad = [point(i, r), point(i + 1, r), point(i + 1, r + 1), point(i, r + 1)] as const;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        land.corner(quad[k], tint(quad[k]));
      }
    }
  }
}

function skyline(land: Land, ring: Ring, seed: number): void {
  const count = 90;
  const [low, high] = ring.height;
  for (let i = 0; i < count; i++) {
    const [x, z] = around((i + 0.5 * rand(i + seed)) / count, ring.far + 40 * rand(i * 3 + seed));
    const w = 9 + 11 * rand(i * 5 + seed);
    const h = low + (high - low) * rand(i * 11 + seed) ** 2.2;
    const wall = new Color(ring.color).lerp(new Color(ring.cap), rand(i * 17 + seed));
    const corners = [
      [-w, -w],
      [w, -w],
      [w, w],
      [-w, w],
    ].map(([dx, dz]) => [x + dx, z + dz]);
    for (let k = 0; k < 4; k++) {
      const [p, q] = [corners[k], corners[(k + 1) % 4]];
      const across = Math.round(w / 2);
      const [u, up] = [i * 40 + k * 20, Math.round(h / 4)];
      const quad = [
        [
          [p[0], -3, p[1]],
          [u, 0],
        ],
        [
          [q[0], -3, q[1]],
          [u + across, 0],
        ],
        [
          [q[0], h, q[1]],
          [u + across, up],
        ],
        [
          [p[0], h, p[1]],
          [u, up],
        ],
      ] as const;
      for (const c of [0, 1, 2, 0, 2, 3]) {
        land.corner(quad[c][0], wall, quad[c][1]);
      }
    }
  }
}

/** Flat land from the edge of the ground out past the rings; the haze hides how plain it is. */
function plain(color: Color): BufferGeometry {
  const [x0, x1] = [CENTRE.x - REACH.x + 1, CENTRE.x + REACH.x - 1];
  const [z0, z1] = [CENTRE.y - REACH.y + 1, CENTRE.y + REACH.y - 1];
  const out = 420;
  const y = -0.5;
  const positions: Array<number> = [];
  for (const [ax, az, bx, bz] of [
    [x0 - out, z0 - out, x1 + out, z0],
    [x0 - out, z1, x1 + out, z1 + out],
    [x0 - out, z0, x0, z1],
    [x1, z0, x1 + out, z1],
  ]) {
    positions.push(ax, y, az, ax, y, bz, bx, y, bz, ax, y, az, bx, y, bz, bx, y, az);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const n = positions.length / 3;
  geo.setAttribute(
    "color",
    new Float32BufferAttribute(Array.from({ length: n }, () => color.toArray()).flat(), 3),
  );
  geo.computeVertexNormals();
  return geo;
}

export type BackdropMesh = Mesh<BufferGeometry, ShaderMaterial | MeshLambertMaterial>;

/** What closes the horizon: hills and mountains, mesas or a skyline. Only drawn, far off the track. */
export function buildBackdrop(
  { setting, time }: Conditions,
  look: Look,
  air: Air,
): Array<BackdropMesh> {
  const night = time === "night";
  const fill = look.fill.sky.clone().multiplyScalar(look.fill.intensity * (night ? 0.4 : 0.55));
  const rings = RINGS[setting].map((ring, i): BackdropMesh => {
    const land = new Land();
    (ring.shape === "blocks" ? skyline : ridge)(land, ring, 100 * (i + 1));
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(land.positions, 3));
    geo.setAttribute("tint", new Float32BufferAttribute(land.tints, 3));
    geo.setAttribute("pane", new Float32BufferAttribute(land.panes, 2));
    return new Mesh(
      geo,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: DoubleSide,
        defines: ring.shape === "blocks" ? { PANES: "" } : {},
        uniforms: {
          ...air,
          fillColor: { value: fill },
          // At night the towers stand dark against the sky, behind their windows.
          haze: { value: night && ring.shape === "blocks" ? ring.haze * 0.6 : ring.haze },
          lit: { value: night ? 1 : 0 },
        },
      }),
    );
  });
  const [light, dark] = GROUND[setting].ground.map((c) => new Color(c));
  const land = shade(new MeshLambertMaterial({ vertexColors: true }), air, "plain");
  const meshes = [...rings, new Mesh(plain(light.lerp(dark, 0.5)), land)];
  for (const m of meshes) {
    m.layers.set(WEATHER_LAYER); // the overview looks down on the track alone
    m.renderOrder = 1.5; // before the sky, after what stands nearer
  }
  return meshes;
}
