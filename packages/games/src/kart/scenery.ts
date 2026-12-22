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
import type { AddPart, ShapeName, Surface } from "./decorParts.ts";
import { decorParts, shapes, stand } from "./decorParts.ts";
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
const ARCH_TALL = 8; // m, as the model of the arch is
const SAILS = "windmill/sails";
const FLOWERS = "flowers/tint";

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
        const size = [len / FENCE_STEP, 1, 1] as const;
        if (gap) {
          // As girders across the gorge.
          stand(add, "fence", { size, colors: { tint: RED } });
        } else if (Math.abs(turnAt((a0 + a1) / 2)) > CURVED) {
          stand(add, "barrier", { size, colors: { tint: i % 2 === 0 ? RED : WHITE } });
        } else {
          stand(add, "fence", { size, colors: { tint: wood } });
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
      place(objectMatrix(pos.x, roadHeight(along), pos.y, heading, 1), (add) =>
        stand(add, "jump_arch", { size: [1, height / ARCH_TALL, 1] }),
      );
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
    place(objectMatrix(pos.x, ground, pos.y, facing, 1), (add) => stand(add, "lamp_post"));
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

/** One geometry of all `parts` where they stand: a single draw, however many there are. */
function fuse(
  parts: ReadonlyArray<Part>,
  shapeOf: (shape: ShapeName) => BufferGeometry | null,
): BufferGeometry {
  const total = parts.reduce(
    (sum, p) => sum + (shapeOf(p.shape)?.getAttribute("position").count ?? 0),
    0,
  );
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const rises = new Float32Array(total);
  let at = 0;
  for (const { shape, matrix, color } of parts) {
    const g = shapeOf(shape);
    if (!g) {
      continue;
    }
    const { array: from, count } = g.getAttribute("position");
    const { array: own } = g.getAttribute("color");
    const { array: rise } = g.getAttribute("rise");
    const m = matrix.elements;
    // Written out by hand: this runs for some hundred thousand corners before a race.
    for (let i = 0; i < count; i++, at++) {
      const x = from[i * 3];
      const y = from[i * 3 + 1];
      const z = from[i * 3 + 2];
      positions[at * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      positions[at * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      positions[at * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      colors[at * 3] = color.r * own[i * 3];
      colors[at * 3 + 1] = color.g * own[i * 3 + 1];
      colors[at * 3 + 2] = color.b * own[i * 3 + 2];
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
  new MeshStandardMaterial({ flatShading: true, roughness: 0.85, vertexColors: true, ...params });

export function buildScenery(setting: Setting, night: boolean, air: Air): Scenery {
  const geos = shapes();
  const lit = { lit: { value: night ? 1 : 0 } };
  const standard = shade(flat(), air, "solid", SOLID);
  const leaves = shade(flat({ side: DoubleSide }), air, "leaves", LEAVES);
  const materials: Record<Surface, MeshStandardMaterial> = {
    solid: standard,
    leaf: leaves,
    glow: shade(flat(), air, "lamp", LAMP, lit),
    window: shade(
      new MeshStandardMaterial({ roughness: 0.2, vertexColors: true }),
      air,
      "glass",
      GLASS,
      lit,
    ),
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
    const { geometry, surface } = geos.get(shape)!;
    const mesh = new InstancedMesh(geometry, materials[surface], parts.length);
    parts.forEach((p, i) => {
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.color);
    });
    const turning = shape === SAILS;
    // Too thin or small for their shadow to be missed.
    mesh.castShadow = surface !== "window" && surface !== "glow" && shape !== FLOWERS;
    mesh.layers.enable(turning ? SHADOW.moving : SHADOW.still);
    mesh.receiveShadow = true;
    meshes.push(mesh);
    instanced.push(mesh);
    if (turning) {
      sails = { mesh, bases: parts.map((p) => p.matrix) };
    }
    const [x, z] = block.split(",").map((n) => (Number(n) + 0.5) * BLOCK);
    const b = blocks.get(block) ?? { x, z, near: [], far: [], always: [], solid: [], leafy: [] };
    blocks.set(block, b);
    const leafy = surface === "leaf";
    if (turning || surface === "window" || surface === "glow") {
      b.always.push(mesh);
    } else {
      b.near.push(mesh);
      b[leafy ? "leafy" : "solid"].push(...parts);
    }
  }
  const farSolid = shade(flat(), air, "solid", SOLID);
  const farLeaves = shade(flat({ side: DoubleSide }), air, "leaves", LEAVES);
  for (const b of blocks.values()) {
    for (const [parts, material] of [
      [b.solid, farSolid],
      [b.leafy, farLeaves],
    ] as const) {
      const far = new Mesh(
        // Blossoms are too small to see from far off.
        fuse(parts, (shape) => (shape === FLOWERS ? null : geos.get(shape)!.geometry)),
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
  for (const { geometry } of geos.values()) {
    if (!used.has(geometry)) {
      geometry.dispose();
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
