import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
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
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  TorusGeometry,
  Vector3,
} from "three";
import type { Scene, Texture, Object3D } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Bounds } from "./terrain.ts";
import { groundHeight, heightAt, trackBounds } from "./terrain.ts";
import type { Decor } from "./track.ts";
import {
  DECOR,
  FENCE,
  JUMPS,
  TRACK,
  TRACK_LENGTH,
  locate,
  offset,
  pointAt,
  turnAt,
} from "./track.ts";

export type TimeOfDay = "day" | "night";

type WorldMesh = Mesh<BufferGeometry, MeshStandardMaterial | MeshBasicMaterial>;

export interface World {
  sun: DirectionalLight;
  fog: Fog;
  /** Animates moving scenery (windmill sails). */
  update(dt: number): void;
  dispose(): void;
}

const HALF = TRACK.width / 2;
const KERB = 1; // m wide
const DIRT = 3; // m from the road edge tinted as dirt
const GROUND_MARGIN = 80; // m around the track
const GROUND_CELL = 2; // m
const PIT_DEPTH = 5; // m
const RAMP = { length: 7, height: 0.7 }; // m; the wedge rises to the lip at `jump.along`
const RIM = 3; // m of flat ground patched around each pit, covering the ground cut there
const FENCE_STEP = 2; // m of centre line per fence segment
const CURVED = 0.04; // rad of heading change over 10 m above which the fence is a red/white barrier
const LAMP_STEP = 60; // m between lamp posts on each side
const SAIL_SPEED = 0.4; // rad/s

const LOOK = {
  day: {
    sky: "#8ccff5",
    fog: [140, 420] as const,
    sun: { color: "#fff1d6", intensity: 2.6 },
    hemi: { sky: "#cfe8ff", ground: "#4a6b2a", intensity: 1.1 },
  },
  night: {
    sky: "#0b1026",
    fog: [90, 380] as const,
    sun: { color: "#a9bcff", intensity: 1.5 },
    hemi: { sky: "#6c7cc4", ground: "#26331f", intensity: 1.7 },
  },
};

/** Along-track ranges with road under them: everything except the jump holes. */
const OPEN: Array<readonly [number, number]> = (() => {
  const jumps = [...JUMPS].sort((p, q) => p.along - q.along);
  return jumps.map((j, i) => {
    const next = jumps[(i + 1) % jumps.length];
    return [j.along + j.gap, next.along + (i === jumps.length - 1 ? TRACK_LENGTH : 0)] as const;
  });
})();

/** True inside a jump hole, which spans the whole corridor between the fences. */
function inPit(along: number, lateral: number): boolean {
  return (
    Math.abs(lateral) < FENCE.offset &&
    JUMPS.some((j) => along > j.along && along < j.along + j.gap)
  );
}

/** Three-space point `lateral` m right of the centre line at `along`, at height `y`. */
function side(along: number, lateral: number, y: number): [number, number, number] {
  const { pos } = offset(along, lateral);
  return [pos.x, y, pos.y];
}

const GRASS_A = new Color("#5f9e3a");
const GRASS_B = new Color("#3f7d2b");
const DIRT_COLOR = new Color("#8a6a3e");

function groundColor(x: number, y: number, lateral: number, out: Color): Color {
  const n = 0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(y * 0.05) * 2) * Math.cos(y * 0.09 - x * 0.02);
  out.copy(GRASS_A).lerp(GRASS_B, n);
  const edge = Math.abs(lateral) - HALF;
  if (edge < DIRT) {
    out.lerp(DIRT_COLOR, 0.7 * (1 - Math.max(0, edge) / DIRT));
  }
  return out;
}

/** Terrain grid; triangles touching a pit are left out so the hole shows. */
function buildGround(b: Bounds): WorldMesh {
  const w = b.maxX - b.minX + 2 * GROUND_MARGIN;
  const h = b.maxY - b.minY + 2 * GROUND_MARGIN;
  const geo = new PlaneGeometry(w, h, Math.ceil(w / GROUND_CELL), Math.ceil(h / GROUND_CELL));
  geo.rotateX(-Math.PI / 2); // plane (x, y) → Three (x, 0, -y)
  geo.translate((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const pos = geo.getAttribute("position");
  const colors: Array<number> = [];
  const cut: Array<boolean> = [];
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getZ(i);
    const { along, lateral } = locate({ x, y });
    pos.setY(i, heightAt(x, y, lateral));
    groundColor(x, y, lateral, c);
    colors.push(c.r, c.g, c.b);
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
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true;
  return ground;
}

// Pulled toward the camera so the flat ground below never shows through from afar.
const OVER_GROUND = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };

/** Flat quads between two lateral offsets over the open road ranges, `colorOf(along)` per 2 m piece. */
function strip(from: number, to: number, y: number, colorOf: (along: number) => Color): WorldMesh {
  const positions: Array<number> = [];
  const colors: Array<number> = [];
  for (const [start, end] of OPEN) {
    const n = Math.ceil((end - start) / 2);
    for (let i = 0; i < n; i++) {
      const a0 = start + ((end - start) * i) / n;
      const a1 = start + ((end - start) * (i + 1)) / n;
      const [p0, p1, q0, q1] = [
        side(a0, from, y),
        side(a0, to, y),
        side(a1, from, y),
        side(a1, to, y),
      ];
      // Two triangles, wound counter-clockwise seen from above (+y).
      positions.push(...p0, ...p1, ...q0, ...p1, ...q1, ...q0);
      const c = colorOf(a0);
      for (let v = 0; v < 6; v++) {
        colors.push(c.r, c.g, c.b);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...OVER_GROUND }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** Terrain colour at a track-relative point. */
function groundAt(along: number, lateral: number): Color {
  const [x, , z] = side(along, lateral, 0);
  return groundColor(x, z, lateral, new Color());
}

type P3 = [number, number, number];

/** Vertex-coloured triangles collected for one mesh. */
class Tris {
  readonly positions: Array<number> = [];
  readonly colors: Array<number> = [];

  tri(a: P3, b: P3, c: P3, col: Color): void {
    this.positions.push(...a, ...b, ...c);
    for (let v = 0; v < 3; v++) {
      this.colors.push(col.r, col.g, col.b);
    }
  }

  /** Quad a-b-c-d; a and b take `top`, c and d take `low`. */
  quad(a: P3, b: P3, c: P3, d: P3, top: Color, low: Color = top): void {
    this.positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const col of [top, top, low, top, low, low]) {
      this.colors.push(col.r, col.g, col.b);
    }
  }

  mesh(material: MeshStandardMaterial | MeshBasicMaterial): WorldMesh {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

/**
 * Each hole: a flat ground rim around it and the ramp's sides (lit), plus walls and floor
 * (unlit, fading to black) so it reads as a deep pit from the chase camera.
 */
function buildPits(): Array<WorldMesh> {
  const lit = new Tris();
  const dark = new Tris();
  const wallTop = new Color("#2e2216");
  const bottom = new Color("#000000");
  const rampSide = new Color("#3c3e44");
  /** Flat ground patch over [a0, a1] × [l0, l1] in 1 m cells, coloured like the terrain. */
  const patch = (a0: number, a1: number, l0: number, l1: number) => {
    for (let a = a0; a < a1; a++) {
      for (let l = l0; l < l1; l++) {
        const [na, nl] = [Math.min(a + 1, a1), Math.min(l + 1, l1)];
        const [p, q, r, t] = [
          side(a, l, 0.01),
          side(na, l, 0.01),
          side(na, nl, 0.01),
          side(a, nl, 0.01),
        ];
        lit.tri(p, q, r, groundAt(a, l));
        lit.tri(p, r, t, groundAt(na, nl));
      }
    }
  };
  const F = FENCE.offset;
  const outer = F + RIM;
  const deep = -PIT_DEPTH;
  for (const j of JUMPS) {
    const [a0, a1] = [j.along, j.along + j.gap];
    patch(a0 - RIM, a0, -outer, outer);
    patch(a1, a1 + RIM, -outer, outer);
    patch(a0, a1, -outer, -F);
    patch(a0, a1, F, outer);
    // Near and far walls across the corridor, side walls along it, then the floor.
    for (const a of [a0, a1]) {
      dark.quad(
        side(a, -F, 0),
        side(a, F, 0),
        side(a, F, deep),
        side(a, -F, deep),
        wallTop,
        bottom,
      );
    }
    for (const l of [-F, F]) {
      dark.quad(
        side(a0, l, 0),
        side(a1, l, 0),
        side(a1, l, deep),
        side(a0, l, deep),
        wallTop,
        bottom,
      );
    }
    dark.quad(side(a0, -F, deep), side(a1, -F, deep), side(a1, F, deep), side(a0, F, deep), bottom);
    // Ramp: a face at the lip down to the road, and a triangle on each side.
    const w = F - 0.2;
    const r0 = a0 - RAMP.length;
    const h = RAMP.height;
    lit.quad(side(a0, -w, h), side(a0, w, h), side(a0, w, 0), side(a0, -w, 0), rampSide);
    for (const l of [-w, w]) {
      lit.tri(side(r0, l, 0.03), side(a0, l, h), side(a0, l, 0), rampSide);
    }
  }
  return [
    lit.mesh(
      new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
        roughness: 1,
        ...OVER_GROUND,
      }),
    ),
    dark.mesh(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })),
  ];
}

function canvasTexture(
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

/** Yellow with a black chevron pointing to the top edge, which maps to the ramp lip. */
function chevronTexture(): Texture {
  const tex = canvasTexture(64, 64, (g) => {
    g.fillStyle = "#ffc61a";
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = "#111111";
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(4, 52);
    g.lineTo(32, 16);
    g.lineTo(60, 52);
    g.stroke();
  });
  tex.wrapS = RepeatWrapping;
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

/** Sloped ramp tops with chevrons, one per jump, ending at the lip. */
function buildRamps(): WorldMesh {
  const positions: Array<number> = [];
  const uvs: Array<number> = [];
  const w = FENCE.offset - 0.2;
  const across = (2 * w) / 4; // one chevron per 4 m
  for (const j of JUMPS) {
    const r0 = j.along - RAMP.length;
    const p = [
      side(r0, -w, 0.03),
      side(r0, w, 0.03),
      side(j.along, w, RAMP.height),
      side(j.along, -w, RAMP.height),
    ];
    positions.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
    uvs.push(0, 0, across, 0, across, 1, 0, 0, across, 1, 0, 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({ map: chevronTexture(), side: DoubleSide, roughness: 0.8 }),
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// Instanced scenery: every object is a set of parts; parts that share a shape share one draw call.

type ShapeName =
  | "box"
  | "glow"
  | "banner"
  | "cyl"
  | "trunk"
  | "cones"
  | "blob"
  | "cluster"
  | "rock"
  | "dots"
  | "bale"
  | "tyres"
  | "roof"
  | "tower"
  | "sails";

type Vec3 = readonly [number, number, number];

/** Adds one part: `at` and `size` in the object's frame (+x forward, +y up, +z right). */
type AddPart = (
  shape: ShapeName,
  at: Vec3,
  size: Vec3,
  color: Color | string,
  yaw?: number,
) => void;

/** Adds parts in the frame of the object whose matrix is `base`. */
type Place = (base: Matrix4, parts: (add: AddPart) => void) => void;

/** Moves `g` up so its lowest point is at y = 0. */
function base<T extends BufferGeometry>(g: T): T {
  g.computeBoundingBox();
  g.translate(0, -g.boundingBox!.min.y, 0);
  return g;
}

function at(g: BufferGeometry, x: number, y: number, z: number): BufferGeometry {
  return g.translate(x, y, z);
}

function shapes(): Record<ShapeName, BufferGeometry> {
  const box = base(new BoxGeometry(1, 1, 1));
  const cones = mergeGeometries([
    at(new ConeGeometry(2.2, 3.2, 8), 0, 1.6, 0),
    at(new ConeGeometry(1.7, 2.8, 8), 0, 3.4, 0),
    at(new ConeGeometry(1.1, 2.4, 8), 0, 5, 0),
  ]);
  const cluster = mergeGeometries([
    at(new IcosahedronGeometry(0.75, 1), 0, 0.75, 0),
    at(new IcosahedronGeometry(0.6, 1), 0.6, 0.6, 0.3),
    at(new IcosahedronGeometry(0.55, 1), -0.5, 0.65, 0.45),
    at(new IcosahedronGeometry(0.55, 1), 0.1, 0.6, -0.6),
    at(new IcosahedronGeometry(0.45, 1), 0.1, 1.3, 0),
  ]);
  const dots = mergeGeometries(
    Array.from({ length: 11 }, (_, i) => {
      const a = i * 2.4;
      const r = 0.3 + 0.6 * ((i * 0.37) % 1);
      return at(
        new IcosahedronGeometry(0.13, 0),
        Math.cos(a) * r,
        0.3 + (i % 3) * 0.06,
        Math.sin(a) * r,
      );
    }),
  );
  const bale = new CylinderGeometry(0.9, 0.9, 1.4, 12);
  bale.rotateX(Math.PI / 2);
  const tyres = mergeGeometries(
    [0, 1, 2].map((k) =>
      at(new TorusGeometry(0.45, 0.2, 6, 12).rotateX(Math.PI / 2), 0, 0.2 + k * 0.4, 0),
    ),
  );
  // Triangular prism, ridge along z, 1 × 1 × 1.
  const roofShape = new Shape();
  roofShape.moveTo(-0.5, 0);
  roofShape.lineTo(0.5, 0);
  roofShape.lineTo(0, 1);
  roofShape.closePath();
  const roof = new ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false });
  roof.translate(0, 0, -0.5);
  // Four sail blades in the y-z plane around the hub at the origin; they turn about x.
  const sails = mergeGeometries(
    [0, 1, 2, 3].map((k) =>
      at(new BoxGeometry(0.15, 8, 1.4), 0, 4.6, 0.5).rotateX((k * Math.PI) / 2),
    ),
  );
  return {
    box,
    glow: box,
    banner: box,
    cyl: base(new CylinderGeometry(0.5, 0.5, 1, 8)),
    trunk: base(new CylinderGeometry(0.18, 0.3, 1, 6)),
    cones,
    blob: base(new IcosahedronGeometry(1, 1)),
    cluster,
    rock: new IcosahedronGeometry(1, 0),
    dots,
    bale: base(bale),
    tyres,
    roof,
    tower: base(new CylinderGeometry(0.32, 0.5, 1, 8)),
    sails,
  };
}

const PICK = <T>(list: ReadonlyArray<T>, t: number): T =>
  list[Math.floor(t * list.length) % list.length];
const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);
/** A second, independent-looking 0…1 value from a tint. */
const twist = (t: number) => (t * 7.31) % 1;

const FLOWERS = ["#e8413a", "#f5d33f", "#f4f1ea", "#b45ad6", "#f08bc0", "#f08a2c"];
const WALLS = ["#f1e6cf", "#e8d7a8", "#f4f0e8", "#d9c3a5", "#c9d6d9"];
const CROWD = ["#e8413a", "#3fa7ff", "#ffd23f", "#f4f1ea", "#57d977", "#2a2a2e", "#f08a2c"];
const WINDOW = "#2c3a4a";

/** The parts of one decor object, in its own frame (scale and heading applied by the caller). */
function decorParts(d: Decor, add: AddPart): void {
  const t = d.tint;
  const t2 = twist(t);
  const F = FENCE.offset;
  switch (d.kind) {
    case "pine":
      add("trunk", [0, 0, 0], [1, 2.2, 1], "#5e4026");
      add("cones", [0, 1.4, 0], [1, 0.9 + 0.35 * t2, 1], mix("#1d4f27", "#356f3a", t));
      return;
    case "round":
      add("trunk", [0, 0, 0], [1.1, 2.4, 1.1], "#6b4a2b");
      add(
        "blob",
        [0, 1.8, 0],
        [2.2, 1.9 + 0.5 * t2, 2.2],
        t > 0.88 ? mix("#c9772b", "#b5512a", t2) : mix("#2f6b2a", "#4c8f2e", t),
      );
      return;
    case "poplar":
      add("trunk", [0, 0, 0], [0.8, 2, 0.8], "#6b4a2b");
      add("blob", [0, 1.2, 0], [1.2, 3.8 + 1.2 * t2, 1.2], mix("#2d6a2b", "#4a8a35", t));
      return;
    case "birch":
      add("trunk", [0, 0, 0], [0.7, 4.6, 0.7], "#ebe7dc");
      add(
        "cluster",
        [0, 3.6, 0],
        [1.6, 1.6 + 0.5 * t2, 1.6],
        t > 0.8 ? mix("#d9b83a", "#e0c75a", t2) : mix("#7dab3a", "#9fc04a", t),
      );
      return;
    case "bushy":
      add("trunk", [0, 0, 0], [1.3, 1.8, 1.3], "#5e4026");
      add("cluster", [0, 1.4, 0], [2.6, 2.2 + 0.4 * t2, 2.6], mix("#24592a", "#3d7a2f", t));
      return;
    case "bush":
      add("cluster", [0, -0.1, 0], [1.2, 0.8 + 0.3 * t2, 1.2], mix("#2f6a26", "#4f8d35", t));
      return;
    case "flowers":
      add("cluster", [0, -0.1, 0], [1.1, 0.25, 1.1], "#3b7a2c");
      add("dots", [0, 0, 0], [1, 1, 1], PICK(FLOWERS, t));
      return;
    case "rock":
      add("rock", [0, 0.25, 0], [1, 0.6, 0.9], mix("#7a7a76", "#a19b90", t), t * 6);
      return;
    case "haystack":
      add("bale", [0, 0, 0], [1, 1, 1], mix("#d8b54a", "#bf9433", t));
      return;
    case "tyres":
      add("tyres", [0, 0, 0], [1, 1, 1], t < 0.6 ? "#1e1e22" : t < 0.8 ? "#ececec" : "#d23a2f");
      return;
    case "house": {
      add("box", [0, -1, 0], [6, 5.5, 8], PICK(WALLS, t));
      add("roof", [0, 4.5, 0], [7, 2.6, 8.8], mix("#8e3b2a", "#5b4a42", t2));
      add("box", [-1.2, 5, 2.4], [0.7, 2.4, 0.7], "#7a3b2a");
      add("box", [3, 0, 0], [0.12, 2.2, 1.1], "#5a3a22");
      for (const z of [-2.4, 2.4]) {
        add("glow", [3.02, 2, z], [0.1, 1.1, 1.2], WINDOW);
        add("glow", [-3.02, 2, z], [0.1, 1.1, 1.2], WINDOW);
      }
      for (const z of [-4.02, 4.02]) {
        add("glow", [0, 2, z], [1.2, 1.1, 0.1], WINDOW);
      }
      return;
    }
    case "barn":
      add("box", [0, -1, 0], [8, 7, 12], mix("#9b2f24", "#7a2a20", t));
      add("roof", [0, 6, 0], [9, 3.6, 12.6], "#4a4a4e");
      add("box", [4.01, 0, 0], [0.12, 4.2, 4.4], "#5a2a1e");
      add("box", [4.03, 0, 0], [0.12, 4.2, 0.25], "#efe9dc");
      add("glow", [4.02, 4.6, 0], [0.1, 1, 1.4], WINDOW);
      return;
    case "grandstand": {
      // Five tiers rising away from the track (−x), seats and a crowd, roof on posts.
      const depth = 1.6;
      const length = 32;
      for (let k = 0; k < 5; k++) {
        const x = 4 - (k + 0.5) * depth;
        const top = (k + 1) * 0.9;
        add("box", [x, -0.5, 0], [depth, top + 0.5, length], "#9a9a96");
        add("box", [x - 0.3, top, 0], [0.9, 0.3, length - 1], k % 2 === 0 ? "#2f5fb3" : "#d23a2f");
        for (let z = -length / 2 + 1; z < length / 2 - 0.5; z += 0.8) {
          const h = Math.abs(Math.sin(k * 12.9 + z * 78.2) * 43_758.5) % 1;
          if (h < 0.7) {
            add("box", [x - 0.3, top + 0.3, z], [0.42, 0.75, 0.42], PICK(CROWD, h / 0.7));
          }
        }
      }
      add("box", [4 - 5 * depth - 0.15, -0.5, 0], [0.3, 9.5, length], "#8a8a86");
      add("box", [-0.2, 9, 0], [10.5, 0.3, length + 1], "#e6e6e6");
      for (const z of [-length / 2, length / 2]) {
        add("cyl", [-4.2, 0, z], [0.3, 9, 0.3], "#cfd2d8");
        add("cyl", [3.4, 0, z], [0.3, 9, 0.3], "#cfd2d8");
      }
      return;
    }
    case "gantry": {
      const span = F + 1;
      for (const z of [-span, span]) {
        add("box", [0, 0, z], [0.6, 7.6, 0.6], "#cfd2d8");
      }
      add("box", [0, 7, 0], [0.8, 0.8, 2 * span + 0.6], "#cfd2d8");
      add("banner", [0, 5.5, 0], [0.3, 1.6, 2 * span - 0.6], "#ffffff");
      return;
    }
    case "windmill":
      add("tower", [0, -0.5, 0], [5.5, 14.5, 5.5], "#e9e4d8");
      add("roof", [0, 14, 0], [4.2, 3, 5.5], "#5b4a42", Math.PI / 2);
      add("box", [2.65, 0, 0], [0.12, 2.6, 1.4], "#5a3a22");
      add("sails", [2.6, 13.5, 0], [1, 1, 1], "#efe9dc");
      return;
  }
}

/** Fence segments along both sides: red/white barrier blocks on curves, posts and rails on straights. */
function fenceParts(place: Place): void {
  const red = new Color("#d23a2f");
  const white = new Color("#f2f2f2");
  const wood = new Color("#8a6238");
  const steps = Math.ceil(TRACK_LENGTH / FENCE_STEP);
  for (const s of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * TRACK_LENGTH;
      const a1 = ((i + 1) / steps) * TRACK_LENGTH;
      const p = offset(a0, s * FENCE.offset).pos;
      const q = offset(a1, s * FENCE.offset).pos;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const base = objectMatrix(
        (p.x + q.x) / 2,
        0,
        (p.y + q.y) / 2,
        Math.atan2(q.y - p.y, q.x - p.x),
        1,
      );
      place(base, (add) => {
        if (Math.abs(turnAt((a0 + a1) / 2)) > CURVED) {
          add("box", [0, 0, 0], [len + 0.02, 0.8, 0.45], i % 2 === 0 ? red : white);
        } else {
          add("box", [-len / 2, -0.2, 0], [0.18, 1.3, 0.18], wood);
          add("box", [0, 0.45, 0], [len, 0.12, 0.07], wood);
          add("box", [0, 0.9, 0], [len, 0.12, 0.07], wood);
        }
      });
    }
  }
}

const LAMP_HEIGHT = 6;

/** Lamp posts outside both fences, every LAMP_STEP m and staggered; returns head positions. */
function lampParts(place: Place): Array<Vector3> {
  const heads: Array<Vector3> = [];
  const reach = 2.4; // m the arm reaches in over the fence
  const n = Math.round(TRACK_LENGTH / LAMP_STEP);
  for (let i = 0; i < 2 * n; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    const along = (i / (2 * n)) * TRACK_LENGTH;
    const { pos, heading } = offset(along, s * (FENCE.offset + 1.2));
    // Face the road: right of travel is heading + π/2, so the left-side lamps face that way.
    const facing = heading - (s * Math.PI) / 2;
    place(objectMatrix(pos.x, 0, pos.y, facing, 1), (add) => {
      add("cyl", [0, 0, 0], [0.22, LAMP_HEIGHT, 0.22], "#3a3d44");
      add("box", [reach / 2, LAMP_HEIGHT - 0.1, 0], [reach, 0.14, 0.14], "#3a3d44");
      add("glow", [reach, LAMP_HEIGHT - 0.35, 0], [0.7, 0.25, 0.45], "#fff2c4");
    });
    heads.push(
      new Vector3(
        pos.x + Math.cos(facing) * reach,
        LAMP_HEIGHT - 0.4,
        pos.y + Math.sin(facing) * reach,
      ),
    );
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
  heads: Array<Vector3>;
  update(dt: number): void;
}

function buildScenery(night: boolean): Scenery {
  const geos = shapes();
  const standard = new MeshStandardMaterial({ flatShading: true });
  const materials: Partial<Record<ShapeName, MeshStandardMaterial>> = {
    glow: new MeshStandardMaterial({
      flatShading: true,
      emissive: "#ffcf70",
      emissiveIntensity: night ? 2 : 0,
    }),
    banner: new MeshStandardMaterial({ map: checkerTexture() }),
  };
  const lists = new Map<ShapeName, Array<{ matrix: Matrix4; color: Color }>>();
  const part = new Matrix4();
  const place: Place = (base, parts) => {
    parts((shape, at, size, color, yaw = 0) => {
      part.compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(0, yaw, 0)),
        new Vector3(...size),
      );
      const list = lists.get(shape) ?? [];
      list.push({ matrix: base.clone().multiply(part), color: new Color(color) });
      lists.set(shape, list);
    });
  };
  for (const d of DECOR) {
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

function buildLampLight(heads: Array<Vector3>): LampLight {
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
    pools.setMatrixAt(i, new Matrix4().makeScale(16, 1, 16).setPosition(h.x, 0.09, h.z));
  });
  // Real lights at the lamps nearest the start and the three box rows.
  const spots = [0, 0.2, 0.5, 0.8].map((f) => pointAt(f * TRACK_LENGTH).pos);
  const lights = spots.map((s) => {
    const head = heads.reduce((best, h) =>
      Math.hypot(h.x - s.x, h.z - s.y) < Math.hypot(best.x - s.x, best.z - s.y) ? h : best,
    );
    const light = new PointLight("#ffd98a", 200, 40, 1.6);
    light.position.copy(head);
    return light;
  });
  return { pools, lights };
}

/** Fits the sun's shadow camera around the whole ground and everything standing on it. */
function fitShadow(sun: DirectionalLight, b: Bounds): void {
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
export function buildWorld(scene: Scene, time: TimeOfDay): World {
  const look = LOOK[time];
  const night = time === "night";
  const bounds = trackBounds();
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;

  scene.background = new Color(look.sky);
  const fog = new Fog(look.sky, look.fog[0], look.fog[1]);
  scene.fog = fog;

  const asphalt = new Color("#4a4c52");
  const red = new Color("#d23a2f");
  const white = new Color("#f2f2f2");
  const kerb = (along: number) => (Math.floor(along / 2) % 2 === 0 ? red : white);
  const scenery = buildScenery(night);
  const meshes: Array<WorldMesh> = [
    buildGround(bounds),
    strip(-HALF, HALF, 0.03, () => asphalt),
    strip(-HALF - KERB, -HALF, 0.04, kerb),
    strip(HALF, HALF + KERB, 0.04, kerb),
    buildStartLine(),
    ...buildPits(),
    buildRamps(),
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

  const hemi = new HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity);
  const sun = new DirectionalLight(look.sun.color, look.sun.intensity);
  // Far out along the same direction, so the fitted shadow box lies wholly in front of it.
  sun.position.set(cx + 270, 480, cy + 180);
  sun.target.position.set(cx, 0, cy);
  sun.castShadow = true;
  fitShadow(sun, bounds);
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  lights.push(hemi, sun, sun.target);

  scene.add(...meshes, ...lights);

  return {
    sun,
    fog,
    update: (dt) => scenery.update(dt),
    dispose() {
      const geometries = new Set(meshes.map((m) => m.geometry));
      const materials = new Set(meshes.map((m) => m.material));
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        m.map?.dispose();
        m.dispose();
      }
      for (const m of instanced) {
        m.dispose();
      }
      sun.shadow.dispose();
      scene.remove(...meshes, ...lights);
      scene.background = null;
      scene.fog = null;
    },
  };
}
