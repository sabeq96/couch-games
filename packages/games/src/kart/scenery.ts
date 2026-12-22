import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  PointLight,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import type { MeshStandardMaterialParameters, Texture } from "three";
import { canvasTexture } from "./canvas.ts";
import type { Setting } from "./conditions.ts";
import { decorFor } from "./decor.ts";
import type { AddPart, ShapeName } from "./decorParts.ts";
import { decorParts, farShapes, shapes } from "./decorParts.ts";
import { SHADOW } from "./mesh.ts";
import { RAMP, deckHeight } from "./pose.ts";
import type { Air, Chunks } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import { groundHeight, roadHeight, roadSlope } from "./terrain.ts";
import { FENCE, JUMPS, TRACK_LENGTH, inGap, offset, pointAt, turnAt } from "./track.ts";

const FENCE_STEP = 2; // m of centre line per fence segment
const CURVED = 0.04; // rad of heading change over 10 m above which the fence is a red/white barrier
const LAMP_STEP = 60; // m between lamp posts on each side
const SAIL_SPEED = 0.4; // rad/s

/** Barrier and kerb colours. */
export const RED = new Color("#d5281e");
export const WHITE = new Color("#f2f2f2");

export function checkerTexture(): Texture {
  const tex = canvasTexture(14, 2, (g) => {
    for (let x = 0; x < 14; x++) {
      for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#111111";
        g.fillRect(x, y, 1, 1);
      }
    }
  });
  tex.magFilter = NearestFilter;
  return tex;
}

/** Adds parts in the frame of the object whose matrix is `base`. */
type Place = (base: Matrix4, parts: (add: AddPart) => void) => void;

/** Fence segments along both sides: red/white barrier blocks on curves, posts and rails on straights. */
function fenceParts(place: Place, setting: Setting): void {
  const wood = new Color(setting === "snow" ? "#7a5a40" : "#a87a48");
  const steps = Math.ceil(TRACK_LENGTH / FENCE_STEP);
  for (const s of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * TRACK_LENGTH;
      const a1 = ((i + 1) / steps) * TRACK_LENGTH;
      const p = offset(a0, s * FENCE.offset).pos;
      const q = offset(a1, s * FENCE.offset).pos;
      // Up the ramp with the road, then as girders down across the gorge.
      const [h0, h1] = [a0, a1].map((a) => roadHeight(a) + deckHeight(a));
      const gap = inGap((a0 + a1) / 2) !== null;
      const flat = Math.hypot(q.x - p.x, q.y - p.y);
      const len = Math.hypot(flat, h1 - h0);
      const base = objectMatrix(
        (p.x + q.x) / 2,
        (h0 + h1) / 2,
        (p.y + q.y) / 2,
        Math.atan2(q.y - p.y, q.x - p.x),
        1,
      ).multiply(new Matrix4().makeRotationZ(Math.atan2(h1 - h0, flat)));
      place(base, (add) => {
        if (gap) {
          add("box", [0, 0.1, 0], [len + 0.02, 0.3, 0.3], RED);
          add("box", [0, 0.9, 0], [len + 0.02, 0.2, 0.2], RED);
          add("box", [0, 0.1, 0], [0.12, 0.9, 0.12], WHITE);
        } else if (Math.abs(turnAt((a0 + a1) / 2)) > CURVED) {
          add("barrier", [0, 0, 0], [len + 0.02, 0.85, 0.75], i % 2 === 0 ? RED : WHITE);
        } else {
          add("box", [-len / 2, -0.2, 0], [0.18, 1.3, 0.18], wood);
          add("box", [0, 0.45, 0], [len, 0.12, 0.07], wood);
          add("box", [0, 0.9, 0], [len, 0.12, 0.07], wood);
          add("point", [-len / 2, 1.1, 0], [0.24, 0.16, 0.24], wood);
        }
      });
    }
  }
}

/** Arches over the foot and the lip of the ramp, tall enough to fly under. */
function archParts(place: Place): void {
  for (const j of JUMPS) {
    for (const [along, height] of [
      [j.along - RAMP.length, 8],
      [j.along - 0.5, 11],
    ]) {
      const { pos, heading } = pointAt(along);
      const span = FENCE.offset + 0.8;
      place(objectMatrix(pos.x, roadHeight(along), pos.y, heading, 1), (add) => {
        for (const z of [-span, span]) {
          for (let y = 0; y < height; y++) {
            add("box", [0, y, z], [0.8, 1, 0.8], y % 2 === 0 ? RED : WHITE);
          }
          add("glow", [0, height + 0.9, z], [0.9, 0.9, 0.9], "#ffd75a");
        }
        add("box", [0, height, 0], [0.8, 0.9, 2 * span + 0.8], RED);
        add("glow", [-0.42, height + 0.25, 0], [0.1, 0.4, 2 * span - 1], "#ffd75a");
      });
    }
  }
}

/** Soft round light pool, bright in the middle. */
function poolTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,206,140,0.38)");
    grad.addColorStop(0.5, "rgba(255,200,130,0.1)");
    grad.addColorStop(1, "rgba(255,200,130,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

const LAMP_HEIGHT = 6;

/** A lamp head at `at`, over road at `along`. */
interface Head {
  at: Vector3;
  along: number;
}

/** Lamp posts outside both fences, every LAMP_STEP m and staggered; returns the lamp heads. */
function lampParts(place: Place): Array<Head> {
  const heads: Array<Head> = [];
  const reach = 2.4; // m the arm reaches in over the fence
  const n = Math.round(TRACK_LENGTH / LAMP_STEP);
  for (let i = 0; i < 2 * n; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const along = (i / (2 * n)) * TRACK_LENGTH;
    if (inGap(along)) {
      continue;
    }
    const post = s * (FENCE.offset + 1.2);
    const { pos, heading } = offset(along, post);
    // Face the road: right of travel is heading + π/2, so the left-side lamps face that way.
    const facing = heading - (s * Math.PI) / 2;
    const ground = roadHeight(along);
    place(objectMatrix(pos.x, ground, pos.y, facing, 1), (add) => {
      add("cyl", [0, 0, 0], [0.22, LAMP_HEIGHT, 0.22], "#3a3d44");
      add("box", [reach / 2, LAMP_HEIGHT - 0.1, 0], [reach, 0.14, 0.14], "#3a3d44");
      add("glow", [reach, LAMP_HEIGHT - 0.35, 0], [0.7, 0.25, 0.45], "#fff2c4");
    });
    const head = offset(along, post - s * reach).pos;
    heads.push({ at: new Vector3(head.x, ground + LAMP_HEIGHT - 0.4, head.y), along });
  }
  return heads;
}

const UP = new Vector3(0, 1, 0);

/** Matrix of an object standing at Three (x, y, z), facing rule heading `heading`, scaled. */
function objectMatrix(x: number, y: number, z: number, heading: number, scale: number): Matrix4 {
  // Forward is local +x, so heading h is a rotation of −h about y.
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(UP, -heading),
    new Vector3(scale, scale, scale),
  );
}

export interface Scenery {
  meshes: Array<Mesh<BufferGeometry, MeshStandardMaterial>>;
  /** Those of `meshes` that must also be disposed themselves. */
  instanced: Array<InstancedMesh>;
  heads: Array<Head>;
  update(dt: number): void;
  /** Shows full detail near `eye`, simple shapes further off and nothing beyond `reach` m. */
  aim(eye: Vector3 | null, reach: number): void;
}

/** White arrowheads on red, pointing right. */
function chevronTexture(): Texture {
  return canvasTexture(192, 64, (g) => {
    g.fillStyle = "#c91f16";
    g.fillRect(0, 0, 192, 64);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 13;
    for (const x of [30, 86, 142]) {
      g.beginPath();
      g.moveTo(x, 8);
      g.lineTo(x + 24, 32);
      g.lineTo(x, 56);
      g.stroke();
    }
  });
}

/** Windows in 6 columns and 10 rows on white; with `lit`, only the glow of the ones left on. */
function facadeTexture(lit: boolean): Texture {
  return canvasTexture(192, 320, (g) => {
    g.fillStyle = lit ? "#000000" : "#ffffff";
    g.fillRect(0, 0, 192, 320);
    for (let row = 0; row < 10; row++) {
      if (!lit) {
        g.fillStyle = "#c4c4c8"; // a ledge under each floor
        g.fillRect(0, row * 32 + 29, 192, 3);
      }
      for (let col = 0; col < 6; col++) {
        const chance = Math.abs(Math.sin(row * 12.9 + col * 78.2) * 43_758.5) % 1;
        const [x, y] = [col * 32 + 8, row * 32 + 7];
        if (lit) {
          if (chance < 0.45) {
            g.fillStyle = chance < 0.08 ? "#9cc4ff" : chance < 0.25 ? "#ffb04a" : "#ffcf86";
            g.fillRect(x, y, 16, 18);
          }
          continue;
        }
        g.fillStyle = "#8e9098";
        g.fillRect(x - 2, y - 2, 20, 22);
        const glass = g.createLinearGradient(0, y, 0, y + 18);
        glass.addColorStop(0, "#7ba3c8");
        glass.addColorStop(1, "#2c3c50");
        g.fillStyle = glass;
        g.fillRect(x, y, 16, 18);
        g.fillStyle = "#8e9098";
        g.fillRect(x + 7, y, 2, 18);
      }
    }
  });
}

/** Passes each vertex's place in the world and how high it sits in its shape (0…1). */
const PLACED = {
  head: "varying vec3 vWorld;\nvarying float vRise;",
  vertexHead: "attribute float rise;\nvarying vec3 vWorld;\nvarying float vRise;",
  vertex: `
    vRise = rise;
    #ifdef USE_INSTANCING
      vWorld = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    #else
      vWorld = transformed;
    #endif
  `,
};

/** Walls, wood and stone: uneven paint, darker where they meet the ground, a bright edge. */
const SOLID: Chunks = {
  ...PLACED,
  color: /* glsl */ `
    float wear = sFbm(vWorld.xz * 1.1 + vWorld.y * vec2(0.9, 1.7));
    diffuseColor.rgb *= (0.84 + 0.32 * wear) * mix(0.72, 1.0, smoothstep(0.0, 0.4, vRise));
  `,
  light: RIM,
};

/** Leaves: dark inside and below, bright on top, swaying, with the sun shining through. */
const LEAVES: Chunks = {
  head: PLACED.head,
  vertexHead: `${PLACED.vertexHead}\nuniform float surfaceTime;`,
  vertex: /* glsl */ `
    #ifdef USE_INSTANCING
      vec3 stem = instanceMatrix[3].xyz;
    #else
      vec3 stem = position * vec3(0.3, 0.0, 0.3); // far off, any sway will do
    #endif
    float sway = sin(surfaceTime * 1.4 + stem.x * 0.35 + stem.z * 0.27);
    sway += 0.5 * sin(surfaceTime * 3.7 + stem.x + position.y * 2.0);
    transformed.xz += 0.035 * rise * sway * vec2(1.0, 0.6);
    ${PLACED.vertex}
  `,
  color: /* glsl */ `
    float tuft = sFbm(vWorld.xz * 1.9 + vWorld.y * vec2(1.3, 2.1));
    diffuseColor.rgb *= mix(0.5, 1.3, smoothstep(0.0, 1.0, vRise)) * (0.62 + 0.76 * tuft);
    diffuseColor.rgb *= mix(vec3(0.9, 1.0, 1.08), vec3(1.14, 1.03, 0.78), vRise);
  `,
  light: /* glsl */ `
    float through = max(dot(normalize(-vViewPosition), (viewMatrix * vec4(sunDir, 0.0)).xyz), 0.0);
    outgoingLight += diffuseColor.rgb * sunColor * 0.12 * through * through * vRise;
    ${RIM}
  `,
};

/** Glass: mirrors the sky by day; most windows are lit at night. */
const GLASS: Chunks = {
  ...PLACED,
  head: `${PLACED.head}\nuniform float lit;`,
  light: /* glsl */ `
    vec3 mirrored = reflect(normalize(-vViewPosition), normal);
    float above = dot(mirrored, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    outgoingLight += skyColor * smoothstep(-0.2, 0.5, above) * 0.45;
    float home = step(0.25, sHash(floor(vWorld.xz * 0.37 + 100.0)));
    outgoingLight += vec3(2.1, 1.08, 0.35) * lit * home * (0.75 + 0.5 * vRise);
  `,
};

/** Lamps and signs: shine in their own colour, much more at night. */
const LAMP: Chunks = {
  ...PLACED,
  head: `${PLACED.head}\nuniform float lit;`,
  light: "outgoingLight += diffuseColor.rgb * mix(0.35, 3.4, lit);",
};

const BLOCK = 110; // m
const DETAIL = 55; // m from the camera within which a block is drawn in full

/** Shapes too thin or small for their shadow to be missed. */
const FLAT: ReadonlySet<ShapeName> = new Set(["window", "glow", "dots"]);

/** Shapes drawn as leaves instead of solid things. */
const LEAFY: ReadonlyArray<ShapeName> = ["cones", "blob", "cluster", "frond", "flag"];

interface Part {
  shape: ShapeName;
  matrix: Matrix4;
  color: Color;
}

/** Everything standing on one square of land, by its middle (m). */
interface Block {
  x: number;
  z: number;
  /** Drawn in full near the camera, `far` instead of them further off, `always` in both. */
  near: Array<Mesh>;
  far: Array<Mesh>;
  always: Array<Mesh>;
  /** What the two far meshes are made of. */
  solid: Array<Part>;
  leafy: Array<Part>;
}

const corners = (g: BufferGeometry) => g.index?.count ?? g.getAttribute("position").count;

/** One geometry of all `parts` where they stand: a single draw, however many there are. */
function fuse(
  parts: ReadonlyArray<Part>,
  shapeOf: (shape: ShapeName) => BufferGeometry | null,
): BufferGeometry {
  const total = parts.reduce((sum, p) => {
    const g = shapeOf(p.shape);
    return g ? sum + corners(g) : sum;
  }, 0);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const rises = new Float32Array(total);
  let at = 0;
  for (const { shape, matrix, color } of parts) {
    const g = shapeOf(shape);
    if (!g) {
      continue;
    }
    const { array: from } = g.getAttribute("position");
    const { array: rise } = g.getAttribute("rise");
    const m = matrix.elements;
    // Written out by hand: this runs for some hundred thousand corners before a race.
    for (let k = 0, n = corners(g); k < n; k++, at++) {
      const i = g.index ? g.index.array[k] : k;
      const x = from[i * 3];
      const y = from[i * 3 + 1];
      const z = from[i * 3 + 2];
      positions[at * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      positions[at * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      positions[at * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      colors[at * 3] = color.r;
      colors[at * 3 + 1] = color.g;
      colors[at * 3 + 2] = color.b;
      rises[at] = rise[i];
    }
  }
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(positions, 3));
  out.setAttribute("color", new BufferAttribute(colors, 3));
  out.setAttribute("rise", new BufferAttribute(rises, 1));
  return out;
}

const flat = (params: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ flatShading: true, roughness: 0.85, ...params });

export function buildScenery(setting: Setting, night: boolean, air: Air): Scenery {
  const geos = shapes();
  const lit = { lit: { value: night ? 1 : 0 } };
  const standard = shade(flat(), air, "solid", SOLID);
  const leaves = shade(flat({ side: DoubleSide }), air, "leaves", LEAVES);
  const facade = new MeshStandardMaterial({ roughness: 0.7 });
  // Only the city has tower blocks to put windows on.
  if (setting === "city") {
    facade.map = facadeTexture(false);
  }
  if (setting === "city" && night) {
    facade.emissiveMap = facadeTexture(true);
    facade.emissive.set("#ffffff");
    facade.emissiveIntensity = 0.95;
  }
  const board = chevronTexture();
  const signs = shade(
    new MeshStandardMaterial({
      map: board,
      emissiveMap: board,
      emissive: "#ffffff",
      emissiveIntensity: night ? 0.6 : 0.1,
    }),
    air,
    "solid",
    SOLID,
  );
  const materials: Partial<Record<ShapeName, MeshStandardMaterial>> = {
    glow: shade(flat(), air, "lamp", LAMP, lit),
    window: shade(new MeshStandardMaterial({ roughness: 0.2 }), air, "glass", GLASS, lit),
    banner: shade(new MeshStandardMaterial({ map: checkerTexture() }), air, "solid", SOLID),
    facade: shade(facade, air, "solid", SOLID),
    chevronL: signs,
    chevronR: signs,
    ...Object.fromEntries(LEAFY.map((shape) => [shape, leaves])),
  };
  // By shape and by block of land, so a view only draws the blocks it looks at.
  const lists = new Map<string, { block: string; parts: Array<Part> }>();
  const colors = new Map<string, Color>();
  const parsed = (c: Color | string): Color => {
    if (typeof c !== "string") {
      return c;
    }
    const out = colors.get(c) ?? new Color(c);
    colors.set(c, out);
    return out;
  };
  const part = new Matrix4();
  const offsetAt = new Vector3();
  const turn = new Quaternion();
  const size3 = new Vector3();
  const place: Place = (base, parts) => {
    const [x, , z] = new Vector3().setFromMatrixPosition(base).toArray();
    const block = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    parts((shape, at, size, color, yaw = 0) => {
      part.compose(offsetAt.set(...at), turn.setFromAxisAngle(UP, yaw), size3.set(...size));
      const key = `${shape} ${block}`;
      const list = lists.get(key) ?? { block, parts: [] };
      list.parts.push({ shape, matrix: base.clone().multiply(part), color: parsed(color) });
      lists.set(key, list);
    });
  };
  for (const d of decorFor(setting)) {
    const base = objectMatrix(
      d.pos.x,
      groundHeight(d.pos.x, d.pos.y) - 0.1,
      d.pos.y,
      d.heading,
      d.scale,
    );
    place(base, (add) => decorParts(d, add));
  }
  fenceParts(place, setting);
  archParts(place);
  const heads = night ? lampParts(place) : [];

  const blocks = new Map<string, Block>();
  const meshes: Scenery["meshes"] = [];
  const instanced: Array<InstancedMesh> = [];
  let sails: { mesh: InstancedMesh; bases: Array<Matrix4> } | null = null;
  for (const { block, parts } of lists.values()) {
    const { shape } = parts[0];
    const mesh = new InstancedMesh(geos[shape], materials[shape] ?? standard, parts.length);
    parts.forEach((p, i) => {
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.color);
    });
    mesh.castShadow = !FLAT.has(shape);
    mesh.layers.enable(shape === "sails" ? SHADOW.moving : SHADOW.still);
    mesh.receiveShadow = true;
    meshes.push(mesh);
    instanced.push(mesh);
    if (shape === "sails") {
      sails = { mesh, bases: parts.map((p) => p.matrix) };
    }
    const [x, z] = block.split(",").map((n) => (Number(n) + 0.5) * BLOCK);
    const b = blocks.get(block) ?? { x, z, near: [], far: [], always: [], solid: [], leafy: [] };
    blocks.set(block, b);
    const leafy = LEAFY.includes(shape);
    if (shape === "sails" || (!leafy && materials[shape])) {
      b.always.push(mesh);
    } else {
      b.near.push(mesh);
      b[leafy ? "leafy" : "solid"].push(...parts);
    }
  }
  const simple = farShapes();
  const farSolid = shade(flat({ vertexColors: true }), air, "solid", SOLID);
  const farLeaves = shade(flat({ vertexColors: true, side: DoubleSide }), air, "leaves", LEAVES);
  for (const b of blocks.values()) {
    for (const [parts, material] of [
      [b.solid, farSolid],
      [b.leafy, farLeaves],
    ] as const) {
      const far = new Mesh(
        fuse(parts, (shape) => (simple[shape] === undefined ? geos[shape] : simple[shape])),
        material,
      );
      far.receiveShadow = true;
      // Hidden until a view asks for it, so it takes no part in the still shadows.
      far.visible = false;
      b.far.push(far);
      meshes.push(far);
    }
  }
  const used = new Set(meshes.map((m) => m.geometry));
  for (const g of [...Object.values(geos), ...Object.values(simple)]) {
    if (g && !used.has(g)) {
      g.dispose();
    }
  }

  let angle = 0;
  const spin = new Matrix4();
  const turned = new Matrix4();
  return {
    meshes,
    instanced,
    heads,
    aim(eye, reach) {
      for (const b of blocks.values()) {
        const away = eye
          ? Math.hypot(
              Math.max(0, Math.abs(eye.x - b.x) - BLOCK / 2),
              Math.max(0, Math.abs(eye.z - b.z) - BLOCK / 2),
            )
          : DETAIL;
        const seen = eye === null || away < reach;
        const full = away < DETAIL;
        b.always.forEach((m) => (m.visible = seen));
        b.near.forEach((m) => (m.visible = full));
        b.far.forEach((m) => (m.visible = seen && !full));
      }
    },
    update: (dt) => {
      if (!sails) {
        return;
      }
      angle += dt * SAIL_SPEED;
      spin.makeRotationX(angle);
      sails.bases.forEach((b, i) => sails.mesh.setMatrixAt(i, turned.multiplyMatrices(b, spin)));
      sails.mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Additive light pools on the ground under the lamp heads, plus real lights at four of them. */
interface LampLight {
  pools: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  /** Air lit up under each lamp. */
  cones: InstancedMesh<ConeGeometry, ShaderMaterial>;
  lights: Array<PointLight>;
}

const CONE_VERTEX = /* glsl */ `
  varying vec3 vNormalSeen;
  varying vec3 vToEye;
  varying float vDown;
  void main() {
    vec4 seen = viewMatrix * instanceMatrix * vec4(position, 1.0);
    vNormalSeen = (viewMatrix * instanceMatrix * vec4(normal, 0.0)).xyz;
    vToEye = -seen.xyz;
    vDown = uv.y;
    gl_Position = projectionMatrix * seen;
  }
`;
const CONE_FRAGMENT = /* glsl */ `
  varying vec3 vNormalSeen;
  varying vec3 vToEye;
  varying float vDown;
  void main() {
    // Thin toward its edges and toward the ground, so no outline shows.
    float deep = max(dot(normalize(vNormalSeen), normalize(vToEye)), 0.0);
    float near = smoothstep(2.0, 9.0, length(vToEye));
    gl_FragColor = vec4(vec3(1.0, 0.7, 0.34), deep * deep * vDown * vDown * near * 0.3);
    #include <colorspace_fragment>
  }
`;

export function buildLampLight(heads: Array<Head>): LampLight {
  const geo = new PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const pools = new InstancedMesh(
    geo,
    new MeshBasicMaterial({
      map: poolTexture(),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    heads.length,
  );
  heads.forEach((h, i) => {
    // Lies on the road: tilted with the hill along the direction of travel.
    const y = roadHeight(h.along) + 0.09;
    const tilt = new Matrix4().makeRotationZ(Math.atan(roadSlope(h.along)));
    pools.setMatrixAt(
      i,
      objectMatrix(h.at.x, y, h.at.z, pointAt(h.along).heading, 1)
        .multiply(tilt)
        .scale(new Vector3(20, 1, 20)),
    );
  });
  // Real lights at the lamps nearest the start and the three box rows.
  const spots = [0, 0.2, 0.5, 0.8].map((f) => pointAt(f * TRACK_LENGTH).pos);
  const lights = spots.map((s) => {
    const { at: head } = heads.reduce((best, h) =>
      Math.hypot(h.at.x - s.x, h.at.z - s.y) < Math.hypot(best.at.x - s.x, best.at.z - s.y)
        ? h
        : best,
    );
    const light = new PointLight("#ffd08a", 90, 40, 1.6);
    light.position.copy(head);
    return light;
  });
  const cone = new ConeGeometry(3.6, LAMP_HEIGHT, 20, 1, true).translate(0, -LAMP_HEIGHT / 2, 0);
  const cones = new InstancedMesh(
    cone,
    new ShaderMaterial({
      vertexShader: CONE_VERTEX,
      fragmentShader: CONE_FRAGMENT,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    heads.length,
  );
  heads.forEach((h, i) => cones.setMatrixAt(i, objectMatrix(h.at.x, h.at.y, h.at.z, 0, 1)));
  return { pools, cones, lights };
}
