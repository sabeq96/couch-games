import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Scene, Texture, Object3D, BufferGeometry } from "three";
import type { Conditions, Setting } from "./conditions.ts";
import { decorFor } from "./decor.ts";
import type { AddPart, ShapeName } from "./decorParts.ts";
import { decorParts, shapes } from "./decorParts.ts";
import { buildJumps } from "./jump.ts";
import type { WorldMesh } from "./mesh.ts";
import { OVER_GROUND, Tris, side } from "./mesh.ts";
import { buildPads } from "./pads.ts";
import { PIT_DEPTH, RAMP, deckHeight } from "./pose.ts";
import type { Surfaces } from "./surface.ts";
import { createSurfaces } from "./surface.ts";
import { groundHeight, heightAt, roadHeight, roadSlope } from "./terrain.ts";
import {
  FENCE,
  GORGE,
  JUMPS,
  TRACK,
  TRACK_BOUNDS,
  TRACK_LENGTH,
  inGap,
  locate,
  offset,
  pointAt,
  turnAt,
} from "./track.ts";
import { buildWeather } from "./weather.ts";

export interface World {
  /** Animates moving scenery (windmill sails) and the weather. */
  update(dt: number): void;
  dispose(): void;
}

const HALF = TRACK.width / 2;
const KERB = 1; // m wide
const DIRT = 3; // m from the road edge tinted as dirt
const GROUND_MARGIN = 80; // m around the track
const GROUND_CELL = 2; // m
const FENCE_STEP = 2; // m of centre line per fence segment
const CURVED = 0.04; // rad of heading change over 10 m above which the fence is a red/white barrier
const LAMP_STEP = 60; // m between lamp posts on each side
const SAIL_SPEED = 0.4; // rad/s

const LOOK = {
  day: {
    zenith: "#3f8fdc",
    fog: [140, 420] as const,
    sun: { color: "#fff1d6", intensity: 2.6 },
    hemi: { sky: "#cfe8ff", intensity: 1.1 },
  },
  night: {
    zenith: "#050816",
    fog: [90, 380] as const,
    sun: { color: "#a9bcff", intensity: 1.5 },
    hemi: { sky: "#6c7cc4", intensity: 1.7 },
  },
};

/** Ground, road and horizon colours of each setting; `bounce` is the light coming off the ground. */
const PALETTE: Record<
  Setting,
  {
    ground: [string, string];
    verge: string;
    road: string;
    rock: string;
    sky: Record<"day" | "night", string>;
    bounce: Record<"day" | "night", string>;
  }
> = {
  meadow: {
    ground: ["#5f9e3a", "#3f7d2b"],
    verge: "#8a6a3e",
    road: "#4a4c52",
    rock: "#8a7053",
    sky: { day: "#8ccff5", night: "#0b1026" },
    bounce: { day: "#4a6b2a", night: "#26331f" },
  },
  desert: {
    ground: ["#dcae68", "#c98f4e"],
    verge: "#b98550",
    road: "#5a5049",
    rock: "#b5653a",
    sky: { day: "#f3d9ae", night: "#17122a" },
    bounce: { day: "#a3743c", night: "#3a2c22" },
  },
  snow: {
    ground: ["#eef4fa", "#cfdeec"],
    verge: "#b4c0ca",
    road: "#5b626b",
    rock: "#8496aa",
    sky: { day: "#c4def0", night: "#101a34" },
    bounce: { day: "#9fb4c6", night: "#3a4a66" },
  },
  city: {
    ground: ["#7f9c5e", "#5c8446"],
    verge: "#a6a49c",
    road: "#44464c",
    rock: "#7b7c80",
    sky: { day: "#a9cbe4", night: "#121327" },
    bounce: { day: "#6b6f68", night: "#2c2c38" },
  },
};

/** How the weather dims the sun, greys the sky, and pulls in the fog. */
const WEATHER = {
  clear: { sun: 1, hemi: 1, grey: 0, fog: 1 },
  overcast: { sun: 0.45, hemi: 1.25, grey: 0.6, fog: 0.85 },
  wet: { sun: 0.3, hemi: 1.15, grey: 0.8, fog: 0.65 },
};
const GREY = { day: "#9aa6b1", night: "#161b2b" };

/** Along-track ranges with road under them: everything except the jump holes. */
const OPEN: Array<readonly [number, number]> = (() => {
  const jumps = [...JUMPS].sort((p, q) => p.along - q.along);
  return jumps.map((j, i) => {
    const next = jumps[(i + 1) % jumps.length];
    return [j.along + j.gap, next.along + (i === jumps.length - 1 ? TRACK_LENGTH : 0)] as const;
  });
})();

/** True inside the gorge under a jump. */
function inPit(along: number, lateral: number): boolean {
  return Math.abs(lateral) < GORGE.half && inGap(along) !== null;
}

/** Barrier and kerb colours. */
const RED = new Color("#d23a2f");
const WHITE = new Color("#f2f2f2");
const kerb = (along: number) => (Math.floor(along / 2) % 2 === 0 ? RED : WHITE);

/** Colours the ground at (x, y), `lateral` m from the centre line, into `out`. */
type Paint = (x: number, y: number, lateral: number, out: Color) => Color;

function groundPaint(setting: Setting): Paint {
  const { ground, verge } = PALETTE[setting];
  const [light, dark, edge] = [new Color(ground[0]), new Color(ground[1]), new Color(verge)];
  return (x, y, lateral, out) => groundColor(x, y, lateral, light, dark, edge, out);
}

function groundColor(
  x: number,
  y: number,
  lateral: number,
  light: Color,
  dark: Color,
  verge: Color,
  out: Color,
): Color {
  const n = 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(y * 0.05) * 2) * Math.cos(y * 0.09 - x * 0.02);
  out.copy(light).lerp(dark, n);
  const edge = Math.abs(lateral) - HALF;
  if (edge < DIRT) {
    out.lerp(verge, 0.7 * (1 - Math.max(0, edge) / DIRT));
  }
  return out;
}

/** The terrain mesh and each vertex's offset from the centre line, for colouring. */
interface Grid {
  geometry: PlaneGeometry;
  laterals: Array<number>;
}

let grid: Grid | null = null;

/** Terrain grid; triangles touching a pit are left out so the hole shows. Built once, copied per race. */
function buildGround(paint: Paint, surfaces: Surfaces): WorldMesh {
  grid ??= groundGrid();
  const geometry = grid.geometry.clone();
  const pos = geometry.getAttribute("position");
  const c = new Color();
  const colors = grid.laterals.flatMap((lateral, i) => {
    paint(pos.getX(i), pos.getZ(i), lateral, c);
    return [c.r, c.g, c.b];
  });
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  // Unsigned, so it stays continuous halfway between two stretches of road.
  const lanes = grid.laterals.flatMap((lateral) => [Math.abs(lateral), 0]);
  geometry.setAttribute("lane", new Float32BufferAttribute(lanes, 2));
  const ground = new Mesh(geometry, surfaces.ground({ flatShading: true }));
  ground.receiveShadow = true;
  // After everything standing on it, so ground hidden behind something is never shaded.
  ground.renderOrder = 1;
  return ground;
}

function groundGrid(): Grid {
  const b = TRACK_BOUNDS;
  const w = b.maxX - b.minX + 2 * GROUND_MARGIN;
  const h = b.maxY - b.minY + 2 * GROUND_MARGIN;
  const geo = new PlaneGeometry(w, h, Math.ceil(w / GROUND_CELL), Math.ceil(h / GROUND_CELL));
  geo.rotateX(-Math.PI / 2); // plane (x, y) → Three (x, 0, -y)
  geo.translate((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const pos = geo.getAttribute("position");
  const laterals: Array<number> = [];
  const cut: Array<boolean> = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getZ(i);
    const { along, lateral } = locate({ x, y });
    pos.setY(i, heightAt(x, y, along, lateral));
    laterals.push(lateral);
    cut.push(inPit(along, lateral));
  }
  const index = geo.getIndex()!;
  const kept: Array<number> = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, bb, cc] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!cut[a] && !cut[bb] && !cut[cc]) {
      kept.push(a, bb, cc);
    }
  }
  geo.setIndex(kept);
  geo.computeVertexNormals();
  return { geometry: geo, laterals };
}

/** Quads between two lateral offsets over the open road ranges, `colorOf(along)` per 2 m piece. */
function strip(
  from: number,
  to: number,
  y: number,
  material: MeshStandardMaterial,
  colorOf: (along: number) => Color,
): WorldMesh {
  const t = new Tris();
  const normals: Array<number> = [];
  for (const [start, end] of OPEN) {
    const n = Math.ceil((end - start) / 2);
    for (let i = 0; i < n; i++) {
      const a0 = start + ((end - start) * i) / n;
      const a1 = start + ((end - start) * (i + 1)) / n;
      // Wound counter-clockwise seen from above (+y).
      t.quad(side(a0, from, y), side(a0, to, y), side(a1, to, y), side(a1, from, y), colorOf(a0), [
        [from, a0],
        [to, a0],
        [to, a1],
        [from, a1],
      ]);
      // Smooth along the lap, so the shine of a wet road has no seams between pieces.
      for (const a of [a0, a0, a1, a0, a1, a1]) {
        const slope = roadSlope(a);
        const { heading } = pointAt(a);
        const n = new Vector3(-slope * Math.cos(heading), 1, -slope * Math.sin(heading));
        normals.push(...n.normalize().toArray());
      }
    }
  }
  const mesh = t.mesh(material);
  mesh.geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  return mesh;
}

export function canvasTexture(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function checkerTexture(): Texture {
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

/** Soft round light pool, bright in the middle. */
function poolTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,220,150,0.9)");
    grad.addColorStop(0.5, "rgba(255,210,140,0.35)");
    grad.addColorStop(1, "rgba(255,200,130,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

function buildStartLine(): WorldMesh {
  const { pos, heading } = pointAt(0);
  const line = new Mesh(
    new PlaneGeometry(TRACK.width, 2),
    new MeshStandardMaterial({ map: checkerTexture() }),
  );
  line.rotation.x = -Math.PI / 2;
  // After the X rotation the plane's width runs along Three x; turn it across the road.
  line.rotation.z = -heading + Math.PI / 2;
  line.position.set(pos.x, 0.06, pos.y);
  line.receiveShadow = true;
  return line;
}

/** Adds parts in the frame of the object whose matrix is `base`. */
type Place = (base: Matrix4, parts: (add: AddPart) => void) => void;

/** Fence segments along both sides: red/white barrier blocks on curves, posts and rails on straights. */
function fenceParts(place: Place): void {
  const wood = new Color("#8a6238");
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
          add("box", [0, 0, 0], [len + 0.02, 0.8, 0.45], i % 2 === 0 ? RED : WHITE);
        } else {
          add("box", [-len / 2, -0.2, 0], [0.18, 1.3, 0.18], wood);
          add("box", [0, 0.45, 0], [len, 0.12, 0.07], wood);
          add("box", [0, 0.9, 0], [len, 0.12, 0.07], wood);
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

interface Scenery {
  meshes: Array<InstancedMesh<BufferGeometry, MeshStandardMaterial>>;
  heads: Array<Head>;
  update(dt: number): void;
}

/** Windows in 6 columns and 10 rows on white; with `lit`, only the glow of the ones left on. */
function facadeTexture(lit: boolean): Texture {
  return canvasTexture(96, 160, (g) => {
    g.fillStyle = lit ? "#000000" : "#ffffff";
    g.fillRect(0, 0, 96, 160);
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 6; col++) {
        const on = Math.abs(Math.sin(row * 12.9 + col * 78.2) * 43_758.5) % 1 < 0.55;
        if (lit && !on) {
          continue;
        }
        g.fillStyle = lit ? "#ffcf70" : "#3a4a5c";
        g.fillRect(col * 16 + 4, row * 16 + 4, 8, 9);
      }
    }
  });
}

function buildScenery(setting: Setting, night: boolean): Scenery {
  const geos = shapes();
  const standard = new MeshStandardMaterial({ flatShading: true });
  const facade = new MeshStandardMaterial();
  // Only the city has tower blocks to put windows on.
  if (setting === "city") {
    facade.map = facadeTexture(false);
  }
  if (setting === "city" && night) {
    facade.emissiveMap = facadeTexture(true);
    facade.emissive.set("#ffffff");
    facade.emissiveIntensity = 1.4;
  }
  const materials: Partial<Record<ShapeName, MeshStandardMaterial>> = {
    glow: new MeshStandardMaterial({
      flatShading: true,
      emissive: "#ffcf70",
      emissiveIntensity: night ? 2 : 0,
    }),
    banner: new MeshStandardMaterial({ map: checkerTexture() }),
    facade,
  };
  const lists = new Map<ShapeName, Array<{ matrix: Matrix4; color: Color }>>();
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
    parts((shape, at, size, color, yaw = 0) => {
      part.compose(offsetAt.set(...at), turn.setFromAxisAngle(UP, yaw), size3.set(...size));
      const list = lists.get(shape) ?? [];
      list.push({ matrix: base.clone().multiply(part), color: parsed(color) });
      lists.set(shape, list);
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
  fenceParts(place);
  archParts(place);
  const heads = night ? lampParts(place) : [];

  const meshes: Scenery["meshes"] = [];
  let sails: { mesh: InstancedMesh; bases: Array<Matrix4> } | null = null;
  for (const [shape, list] of lists) {
    const mesh = new InstancedMesh(geos[shape], materials[shape] ?? standard, list.length);
    list.forEach((p, i) => {
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
    if (shape === "sails") {
      sails = { mesh, bases: list.map((p) => p.matrix) };
    }
  }
  const used = new Set(meshes.map((m) => m.geometry));
  for (const g of Object.values(geos)) {
    if (!used.has(g)) {
      g.dispose();
    }
  }

  let angle = 0;
  const spin = new Matrix4();
  const turned = new Matrix4();
  return {
    meshes,
    heads,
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
  lights: Array<PointLight>;
}

function buildLampLight(heads: Array<Head>): LampLight {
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
        .scale(new Vector3(16, 1, 16)),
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
    const light = new PointLight("#ffd98a", 200, 40, 1.6);
    light.position.copy(head);
    return light;
  });
  return { pools, lights };
}

/** Fits the sun's shadow camera around the whole ground and everything standing on it. */
function fitShadow(sun: DirectionalLight): void {
  const b = TRACK_BOUNDS;
  const view = new OrthographicCamera();
  view.position.copy(sun.position);
  view.lookAt(sun.target.position);
  view.updateMatrixWorld();
  const box = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    near: Infinity,
    far: -Infinity,
  };
  const m = GROUND_MARGIN;
  for (const x of [b.minX - m, b.maxX + m]) {
    for (const z of [b.minY - m, b.maxY + m]) {
      for (const y of [-PIT_DEPTH, 40]) {
        const p = new Vector3(x, y, z).applyMatrix4(view.matrixWorldInverse);
        box.minX = Math.min(box.minX, p.x);
        box.maxX = Math.max(box.maxX, p.x);
        box.minY = Math.min(box.minY, p.y);
        box.maxY = Math.max(box.maxY, p.y);
        // The camera looks down −z.
        box.near = Math.min(box.near, -p.z);
        box.far = Math.max(box.far, -p.z);
      }
    }
  }
  const shadow = sun.shadow.camera;
  shadow.left = box.minX;
  shadow.right = box.maxX;
  shadow.bottom = box.minY;
  shadow.top = box.maxY;
  shadow.near = Math.max(0.5, box.near - 1);
  shadow.far = box.far + 1;
  shadow.updateProjectionMatrix();
}

/** Builds the terrain, road, fences, jumps, scenery and lights into `scene`. */
export function buildWorld(scene: Scene, conditions: Conditions): World {
  const { setting, time, weather } = conditions;
  const look = LOOK[time];
  const palette = PALETTE[setting];
  const mood = WEATHER[weather];
  const paint = groundPaint(setting);
  const night = time === "night";
  const cx = (TRACK_BOUNDS.minX + TRACK_BOUNDS.maxX) / 2;
  const cy = (TRACK_BOUNDS.minY + TRACK_BOUNDS.maxY) / 2;

  const grey = new Color(GREY[time]);
  const horizon = new Color(palette.sky[time]).lerp(grey, mood.grey);
  const zenith = new Color(look.zenith).lerp(grey, mood.grey);
  scene.background = horizon;
  scene.fog = new Fog(horizon, look.fog[0] * mood.fog, look.fog[1] * mood.fog);
  const sky = buildWeather(conditions, { horizon, zenith });

  const rain = weather === "wet" && setting !== "snow";
  const asphalt = new Color(palette.road).multiplyScalar(rain ? 0.55 : 1);
  const clock = { value: 0 };
  const surfaces = createSurfaces(conditions, horizon, clock);
  const tarmac = surfaces.road({ roughness: rain ? 0.3 : 0.9, ...OVER_GROUND });
  const scenery = buildScenery(setting, night);
  const meshes: Array<WorldMesh> = [
    buildGround(paint, surfaces),
    strip(-HALF, HALF, 0.03, tarmac, () => asphalt),
    strip(-HALF - KERB, -HALF, 0.04, tarmac, kerb),
    strip(HALF, HALF + KERB, 0.04, tarmac, kerb),
    buildStartLine(),
    buildPads(),
    ...buildJumps(paint, new Color(palette.rock), surfaces),
    ...scenery.meshes,
  ];
  const instanced: Array<InstancedMesh> = [...scenery.meshes];
  const lights: Array<Object3D> = [];
  if (night) {
    const lamps = buildLampLight(scenery.heads);
    meshes.push(lamps.pools);
    instanced.push(lamps.pools);
    lights.push(...lamps.lights);
  }

  const hemi = new HemisphereLight(
    look.hemi.sky,
    palette.bounce[time],
    look.hemi.intensity * mood.hemi,
  );
  const sun = new DirectionalLight(look.sun.color, look.sun.intensity * mood.sun);
  // Far out along the same direction, so the fitted shadow box lies wholly in front of it.
  sun.position.set(cx + 270, 480, cy + 180);
  sun.target.position.set(cx, 0, cy);
  sun.castShadow = true;
  fitShadow(sun);
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  lights.push(hemi, sun, sun.target);

  scene.add(...meshes, ...lights, ...sky.objects);

  return {
    update(dt) {
      scenery.update(dt);
      sky.update(dt);
      clock.value += dt;
    },
    dispose() {
      sky.dispose();
      surfaces.dispose();
      const geometries = new Set(meshes.map((m) => m.geometry));
      const materials = new Set(meshes.map((m) => m.material));
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        if ("map" in m) {
          m.map?.dispose();
        }
        if ("emissiveMap" in m) {
          m.emissiveMap?.dispose();
        }
        m.dispose();
      }
      for (const m of instanced) {
        m.dispose();
      }
      sun.shadow.dispose();
      scene.remove(...meshes, ...lights, ...sky.objects);
      scene.background = null;
      scene.fog = null;
    },
  };
}
