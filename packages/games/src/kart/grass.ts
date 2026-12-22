import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertMaterial,
  Sphere,
  Vector3,
} from "three";
import type { Conditions, Setting } from "./conditions.ts";
import type { Paint } from "./ground.ts";
import { landGrid } from "./ground.ts";
import type { Air } from "./shader.ts";
import { shade } from "./shader.ts";

/** What grows on the ground of a setting. */
interface Growth {
  /** Tufts per 2 m ground cell near the road, and beyond `NEAR` m. */
  count: readonly [number, number];
  /** Nothing grows closer than this to the centre line, m. */
  from: number;
  /** Blade length, m. */
  height: readonly [number, number];
  /** Colour at the tip; the root takes the ground's. */
  tip: string;
  /** Share of tufts carrying a flower, and their colours. */
  flowers: number;
  petals: ReadonlyArray<string>;
}

const GROWTH: Record<Setting, Growth> = {
  meadow: {
    count: [11, 4],
    from: 8.3,
    height: [0.28, 0.62],
    tip: "#b7d94c",
    flowers: 0.07,
    petals: ["#fff3e0", "#ffd23a", "#ff6a5a", "#c98bff", "#ff9ad0"],
  },
  desert: {
    count: [0.45, 0.25],
    from: 9.5,
    height: [0.4, 0.95],
    tip: "#efd58a",
    flowers: 0.04,
    petals: ["#ff7f9a"],
  },
  snow: {
    count: [0.3, 0.18],
    from: 10,
    height: [0.35, 0.8],
    tip: "#d9c79a",
    flowers: 0.05,
    petals: ["#d8382f"],
  },
  city: {
    count: [8, 3],
    from: 15.2,
    height: [0.16, 0.32],
    tip: "#a9cf5a",
    flowers: 0.05,
    petals: ["#ffffff", "#ffd23a", "#ff7f9a"],
  },
};

const NEAR = 26; // m from the centre line
const FAR = 52; // m from the centre line where it stops
const CHUNK = 34; // m; whole chunks out of sight are never drawn
/** m from the camera over which tufts shrink away. */
const FADE = { from: 38, to: 66 };
const BLADES = 6;

/** One tuft: blades around the root, and a flower that only some tufts show. */
function tuft(): InstancedBufferGeometry {
  const positions: Array<number> = [];
  /** x = 0 at the root … 1 at the tip, y = 1 on the flower. */
  const parts: Array<number> = [];
  for (let i = 0; i < BLADES; i++) {
    const a = i * 2.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 0.06 + 0.1 * ((i * 0.37) % 1);
    const w = 0.035;
    const lean = 0.2 + 0.12 * (i % 3);
    const h = 0.7 + 0.3 * ((i * 0.61) % 1);
    const root = [c * r, s * r];
    positions.push(
      root[0] - s * w,
      0,
      root[1] + c * w,
      root[0] + s * w,
      0,
      root[1] - c * w,
      root[0] + c * lean,
      h,
      root[1] + s * lean,
    );
    parts.push(0, 0, 0, 0, 1, 0);
  }
  for (const [ax, az] of [
    [1, 0],
    [0, 1],
  ]) {
    const [r, y] = [0.13, 1.12];
    const d = [
      [-r, y, 0],
      [0, y - r, 0],
      [r, y, 0],
      [0, y + r, 0],
    ].map(([u, v]) => [u * ax, v, u * az]);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      positions.push(...d[k]);
      parts.push(1, 1);
    }
  }
  const geo = new InstancedBufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute("part", new BufferAttribute(new Float32Array(parts), 2));
  geo.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(positions.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3),
  );
  return geo;
}

const VERTEX_HEAD = /* glsl */ `
  attribute vec2 part;
  attribute vec3 root;
  /** x = turn, y = length (m), z = 1 with a flower. */
  attribute vec3 grow;
  attribute vec3 soil;
  attribute vec3 petal;
  uniform sampler2D noiseMap;
  uniform float surfaceTime;
  uniform vec3 tipColor;
  uniform vec2 fade;
  uniform float wind;
  varying vec3 vBlade;
  float gNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(noiseMap, (i + f + 0.5) / 256.0, 0.0).r;
  }
`;

const VERTEX = /* glsl */ `
  float near = 1.0 - smoothstep(fade.x, fade.y, distance(root, cameraPosition));
  float size = grow.y * near * (part.y > 0.5 ? grow.z : 1.0);
  float c = cos(grow.x);
  float s = sin(grow.x);
  transformed.xz = mat2(c, s, -s, c) * transformed.xz;
  transformed *= vec3(max(size, 0.35 * near * step(part.y, 0.5) * step(0.01, size)), size, max(size, 0.35 * near * step(part.y, 0.5) * step(0.01, size)));
  // Gusts roll over the land; every tuft also trembles by itself.
  float gust = gNoise(root.xz * 0.06 - surfaceTime * vec2(0.9, 0.5));
  float sway = (gust - 0.25) * 0.9 + 0.12 * sin(surfaceTime * 5.0 + root.x * 3.0 + root.z * 2.0);
  transformed.xz += wind * vec2(0.8, 0.45) * sway * transformed.y;
  transformed += root;
  // The same patches the ground is painted with, so roots melt into it.
  float tone = 0.55 * gNoise(root.xz * 0.3) + 0.45 * gNoise(root.xz * 0.63 + 7.0);
  float dry = smoothstep(0.52, 0.72, gNoise(root.xz * 0.07 + 11.0));
  vec3 low = soil * (0.75 + 0.5 * tone);
  low = mix(low, low * vec3(1.55, 1.15, 0.75), 0.6 * dry);
  vec3 high = mix(tipColor * (0.7 + 0.6 * tone), tipColor * vec3(1.25, 1.0, 0.6), 0.5 * dry);
  vBlade = part.y > 0.5 ? petal : mix(low * 0.62, mix(low, high, 0.75), part.x);
  vBlade *= 1.0 + 0.3 * (gust - 0.5) * part.x;
`;

export interface Grass {
  meshes: Array<Mesh<InstancedBufferGeometry, MeshLambertMaterial>>;
  /** Leaves out what is too far from the camera at `eye` to see; none at all for null. */
  aim(eye: Vector3 | null): void;
}

/** Grass and flowers over the land, thickest along the track, bending in the wind. */
export function buildGrass({ setting, weather }: Conditions, paint: Paint, air: Air): Grass {
  const { count, from, height, tip, flowers, petals } = GROWTH[setting];
  const { geometry, laterals, cut } = landGrid();
  const { widthSegments: nx, heightSegments: ny } = geometry.parameters;
  const pos = geometry.getAttribute("position");
  const colors = petals.map((p) => new Color(p));
  const chunks = new Map<
    string,
    { root: Array<number>; grow: Array<number>; soil: Array<number>; petal: Array<number> }
  >();
  const soil = new Color();
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iy * (nx + 1) + ix;
      const [b, c, d] = [a + nx + 1, a + nx + 2, a + 1];
      const lateral = Math.abs(laterals[a]);
      if (lateral > FAR || lateral < from - 2 || cut[a] || cut[b] || cut[c] || cut[d]) {
        continue;
      }
      const dense = lateral < NEAR ? count[0] : count[1];
      const n = Math.floor(dense) + (Math.random() < dense % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const [u, v] = [Math.random(), Math.random()];
        const side =
          (Math.abs(laterals[a]) * (1 - u) + Math.abs(laterals[d]) * u) * (1 - v) +
          (Math.abs(laterals[b]) * (1 - u) + Math.abs(laterals[c]) * u) * v;
        if (side < from) {
          continue;
        }
        const [x, z] = [
          pos.getX(a) + (pos.getX(d) - pos.getX(a)) * u,
          pos.getZ(a) + (pos.getZ(b) - pos.getZ(a)) * v,
        ];
        // On the same two triangles the ground is drawn with.
        const y =
          u + v < 1
            ? pos.getY(a) + (pos.getY(d) - pos.getY(a)) * u + (pos.getY(b) - pos.getY(a)) * v
            : pos.getY(c) +
              (pos.getY(b) - pos.getY(c)) * (1 - u) +
              (pos.getY(d) - pos.getY(c)) * (1 - v);
        const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
        const chunk = chunks.get(key) ?? { root: [], grow: [], soil: [], petal: [] };
        chunks.set(key, chunk);
        paint(x, z, side, soil);
        const petal = colors[Math.floor(Math.random() * colors.length)];
        // Trodden short beside the road.
        const long = Math.min(1, 0.45 + (side - from) / 5);
        const length = (height[0] + (height[1] - height[0]) * Math.random()) * long;
        chunk.root.push(x, y - 0.02, z);
        chunk.grow.push(Math.random() * 7, length, Math.random() < flowers && long > 0.7 ? 1 : 0);
        chunk.soil.push(soil.r, soil.g, soil.b);
        chunk.petal.push(petal.r, petal.g, petal.b);
      }
    }
  }

  const material = shade(
    new MeshLambertMaterial({ side: DoubleSide }),
    air,
    "grass",
    {
      vertexHead: VERTEX_HEAD,
      vertex: VERTEX,
      head: "varying vec3 vBlade;",
      color: "diffuseColor.rgb = vBlade;",
      // Lit like the ground it stands on, whichever side of a blade shows.
      normal: "normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);",
      light: /* glsl */ `
        // Light shining through from behind.
        float through = pow(max(dot(normalize(-vViewPosition), (viewMatrix * vec4(sunDir, 0.0)).xyz), 0.0), 3.0);
        outgoingLight += diffuseColor.rgb * reflectedLight.directDiffuse * through * 1.6;
      `,
    },
    {
      tipColor: { value: new Color(tip) },
      fade: { value: [FADE.from, FADE.to] },
      wind: { value: weather === "wet" ? 0.75 : 0.45 },
    },
  );
  const base = tuft();
  const meshes = [...chunks.values()].map((chunk) => {
    const geo = new InstancedBufferGeometry();
    for (const name of ["position", "normal", "part"]) {
      geo.setAttribute(name, base.getAttribute(name));
    }
    const add = (name: string, data: Array<number>) =>
      geo.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data), 3));
    add("root", chunk.root);
    add("grow", chunk.grow);
    add("soil", chunk.soil);
    add("petal", chunk.petal);
    geo.instanceCount = chunk.root.length / 3;
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = min.clone().negate();
    const p = new Vector3();
    for (let i = 0; i < chunk.root.length; i += 3) {
      p.fromArray(chunk.root, i);
      min.min(p);
      max.max(p);
    }
    geo.boundingSphere = new Sphere(
      min.clone().add(max).multiplyScalar(0.5),
      min.distanceTo(max) / 2 + 1,
    );
    const mesh = new Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  });
  return {
    meshes,
    aim(eye) {
      for (const m of meshes) {
        const { center, radius } = m.geometry.boundingSphere!;
        m.visible = eye !== null && center.distanceTo(eye) < radius + FADE.to;
      }
    },
  };
}
