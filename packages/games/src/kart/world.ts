import {
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  SphereGeometry,
} from "three";
import type { Scene, Texture } from "three";
import { SCENERY, TRACK, TRACK_LENGTH, locate, pointAt } from "./track.ts";

export type TimeOfDay = "day" | "night";

type WorldMesh = Mesh<BufferGeometry, MeshStandardMaterial>;

export interface World {
  sun: DirectionalLight;
  dispose(): void;
}

const HALF = TRACK.width / 2;
const KERB = 1; // m wide
const FLAT = 6; // m from the road edge kept flat, so no ground triangle rises over the kerb
const HILL_RISE = 10; // m beyond FLAT over which the hills fade in
const DIRT = 3; // m from the road edge tinted as dirt
const GROUND_MARGIN = 80; // m around the track
const GROUND_CELL = 2; // m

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
    sun: { color: "#9fb4ff", intensity: 0.35 },
    hemi: { sky: "#3a4680", ground: "#141c12", intensity: 0.6 },
  },
};

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Rolling hills, flat near the road. Shared by the ground, scenery, karts and cameras. */
function hills(x: number, y: number): number {
  return (
    0.9 +
    0.9 * Math.sin(x * 0.045 + 1.3) * Math.cos(y * 0.05 - 0.4) +
    0.6 * Math.sin(x * 0.11 + y * 0.07)
  );
}

function heightAt(x: number, y: number, lateral: number): number {
  return smoothstep((Math.abs(lateral) - HALF - FLAT) / HILL_RISE) * hills(x, y);
}

/** Terrain height (Three y) at rule point (x, y); 0 on and near the road. */
export function groundHeight(x: number, y: number): number {
  return heightAt(x, y, locate({ x, y }).lateral);
}

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function trackBounds(): Bounds {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let a = 0; a < TRACK_LENGTH; a += 2) {
    const { pos } = pointAt(a);
    b.minX = Math.min(b.minX, pos.x);
    b.maxX = Math.max(b.maxX, pos.x);
    b.minY = Math.min(b.minY, pos.y);
    b.maxY = Math.max(b.maxY, pos.y);
  }
  return b;
}

function buildGround(b: Bounds): WorldMesh {
  const w = b.maxX - b.minX + 2 * GROUND_MARGIN;
  const h = b.maxY - b.minY + 2 * GROUND_MARGIN;
  const geo = new PlaneGeometry(w, h, Math.ceil(w / GROUND_CELL), Math.ceil(h / GROUND_CELL));
  geo.rotateX(-Math.PI / 2); // plane (x, y) → Three (x, 0, -y)
  geo.translate((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
  const pos = geo.getAttribute("position");
  const colors: Array<number> = [];
  const grassA = new Color("#5f9e3a");
  const grassB = new Color("#3f7d2b");
  const dirt = new Color("#8a6a3e");
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getZ(i);
    const lateral = locate({ x, y }).lateral;
    pos.setY(i, heightAt(x, y, lateral));
    const n =
      0.5 + 0.5 * Math.sin(x * 0.07 + Math.cos(y * 0.05) * 2) * Math.cos(y * 0.09 - x * 0.02);
    c.copy(grassA).lerp(grassB, n);
    const edge = Math.abs(lateral) - HALF;
    if (edge < DIRT) {
      c.lerp(dirt, 0.7 * (1 - Math.max(0, edge) / DIRT));
    }
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true;
  return ground;
}

/** A flat strip along the track between two lateral offsets, `colorOf(segment)` per 2 m piece. */
function strip(
  from: number,
  to: number,
  y: number,
  colorOf: (segment: number) => Color,
): WorldMesh {
  const n = Math.ceil(TRACK_LENGTH / 2);
  const side = (a: number, lateral: number) => {
    const { pos, heading } = pointAt(a);
    const r = heading + Math.PI / 2;
    return [pos.x + Math.cos(r) * lateral, y, pos.y + Math.sin(r) * lateral];
  };
  const positions: Array<number> = [];
  const colors: Array<number> = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TRACK_LENGTH;
    const a1 = ((i + 1) / n) * TRACK_LENGTH;
    const [p0, p1, q0, q1] = [side(a0, from), side(a0, to), side(a1, from), side(a1, to)];
    // Two triangles, wound counter-clockwise seen from above (+y).
    positions.push(...p0, ...p1, ...q0, ...p1, ...q1, ...q0);
    const c = colorOf(i);
    for (let v = 0; v < 6; v++) {
      colors.push(c.r, c.g, c.b);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // Pulled toward the camera so the flat ground below never shows through from afar.
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  const mesh = new Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

function checkerTexture(): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 14;
  canvas.height = 2;
  const g = canvas.getContext("2d")!;
  for (let x = 0; x < 14; x++) {
    for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#111111";
      g.fillRect(x, y, 1, 1);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.magFilter = NearestFilter;
  tex.colorSpace = SRGBColorSpace;
  return tex;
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

const TREE_GREENS = ["#2f6b2a", "#3d8a34", "#24592a", "#4c8f2e", "#356f3d"];
const ROCK_GREYS = ["#8a8a85", "#76767a", "#9b968c"];

function buildScenery(): Array<InstancedMesh<BufferGeometry, MeshStandardMaterial>> {
  const trees = SCENERY.filter((o) => o.kind === "tree");
  const rocks = SCENERY.filter((o) => o.kind === "rock");
  const pines = trees.filter((_, i) => i % 2 === 0);
  const rounds = trees.filter((_, i) => i % 2 === 1);

  const trunkGeo = new CylinderGeometry(0.25, 0.4, 2.4, 6);
  trunkGeo.translate(0, 1.2, 0);
  const pineGeo = new ConeGeometry(1.8, 4.5, 7);
  pineGeo.translate(0, 4.4, 0);
  const roundGeo = new IcosahedronGeometry(2, 1);
  roundGeo.translate(0, 3.8, 0);
  const rockGeo = new IcosahedronGeometry(1, 0);

  const trunks = new InstancedMesh(
    trunkGeo,
    new MeshStandardMaterial({ color: "#6b4a2b", flatShading: true }),
    trees.length,
  );
  const pineCrowns = new InstancedMesh(
    pineGeo,
    new MeshStandardMaterial({ flatShading: true }),
    pines.length,
  );
  const roundCrowns = new InstancedMesh(
    roundGeo,
    new MeshStandardMaterial({ flatShading: true }),
    rounds.length,
  );
  const rockMesh = new InstancedMesh(
    rockGeo,
    new MeshStandardMaterial({ flatShading: true }),
    rocks.length,
  );

  const dummy = new Object3D();
  const color = new Color();
  const place = (x: number, y: number, scale: number, spin: number) => {
    dummy.position.set(x, groundHeight(x, y) - 0.1, y);
    dummy.rotation.set(0, spin, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
  };
  trees.forEach((t, i) => {
    place(t.pos.x, t.pos.y, t.scale, i);
    trunks.setMatrixAt(i, dummy.matrix);
  });
  const crowns: Array<[InstancedMesh, typeof trees]> = [
    [pineCrowns, pines],
    [roundCrowns, rounds],
  ];
  for (const [mesh, list] of crowns) {
    list.forEach((t, i) => {
      place(t.pos.x, t.pos.y, t.scale, i);
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(TREE_GREENS[i % TREE_GREENS.length]));
    });
  }
  rocks.forEach((r, i) => {
    place(r.pos.x, r.pos.y, r.radius, i * 1.7);
    dummy.scale.y *= 0.6;
    dummy.rotation.x = i * 0.9;
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
    rockMesh.setColorAt(i, color.set(ROCK_GREYS[i % ROCK_GREYS.length]));
  });

  const all = [trunks, pineCrowns, roundCrowns, rockMesh];
  for (const m of all) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  return all;
}

const LAMPS = 10;
const LAMP_HEIGHT = 5;

interface Lamps {
  meshes: Array<WorldMesh>;
  lights: Array<PointLight>;
}

/** Lamp posts every tenth of the lap; real lights only at the start and the three box rows. */
function buildLamps(): Lamps {
  const poleGeo = new CylinderGeometry(0.1, 0.14, LAMP_HEIGHT, 6);
  poleGeo.translate(0, LAMP_HEIGHT / 2, 0);
  const headGeo = new SphereGeometry(0.4, 10, 8);
  const poleMat = new MeshStandardMaterial({ color: "#3a3d44", flatShading: true });
  const headMat = new MeshStandardMaterial({
    color: "#fff2c4",
    emissive: "#ffd98a",
    emissiveIntensity: 3,
  });
  const out: Lamps = { meshes: [], lights: [] };
  for (let i = 0; i < LAMPS; i++) {
    const { pos, heading } = pointAt((i / LAMPS) * TRACK_LENGTH);
    const lateral = (i % 2 === 0 ? 1 : -1) * (HALF + KERB + 1.5);
    const x = pos.x + Math.cos(heading + Math.PI / 2) * lateral;
    const y = pos.y + Math.sin(heading + Math.PI / 2) * lateral;
    const pole = new Mesh(poleGeo, poleMat);
    pole.position.set(x, 0, y);
    pole.castShadow = true;
    const head = new Mesh(headGeo, headMat);
    head.position.set(x, LAMP_HEIGHT, y);
    out.meshes.push(pole, head);
    if (i === 0 || i === 2 || i === 5 || i === 8) {
      const light = new PointLight("#ffd98a", 120, 32, 1.6);
      light.position.set(x, LAMP_HEIGHT - 0.3, y);
      out.lights.push(light);
    }
  }
  return out;
}

/** Builds the terrain, road, scenery and lights into `scene`. */
export function buildWorld(scene: Scene, time: TimeOfDay): World {
  const look = LOOK[time];
  const bounds = trackBounds();
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;

  scene.background = new Color(look.sky);
  scene.fog = new Fog(look.sky, look.fog[0], look.fog[1]);

  const asphalt = new Color("#4a4c52");
  const red = new Color("#d23a2f");
  const white = new Color("#f2f2f2");
  const scenery = buildScenery();
  const meshes: Array<WorldMesh> = [
    buildGround(bounds),
    strip(-HALF, HALF, 0.03, () => asphalt),
    strip(-HALF - KERB, -HALF, 0.04, (i) => (i % 2 === 0 ? red : white)),
    strip(HALF, HALF + KERB, 0.04, (i) => (i % 2 === 0 ? red : white)),
    buildStartLine(),
    ...scenery,
  ];
  const lights: Array<Object3D> = [];
  if (time === "night") {
    const lamps = buildLamps();
    meshes.push(...lamps.meshes);
    lights.push(...lamps.lights);
  }

  const hemi = new HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity);
  const sun = new DirectionalLight(look.sun.color, look.sun.intensity);
  sun.position.set(cx + 90, 160, cy + 60);
  sun.target.position.set(cx, 0, cy);
  sun.castShadow = true;
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 + 10;
  const shadow = sun.shadow.camera;
  shadow.left = -reach;
  shadow.right = reach;
  shadow.top = reach;
  shadow.bottom = -reach;
  shadow.near = 1;
  shadow.far = 450;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  lights.push(hemi, sun, sun.target);

  scene.add(...meshes, ...lights);

  return {
    sun,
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
      for (const m of scenery) {
        m.dispose();
      }
      sun.shadow.dispose();
      scene.remove(...meshes, ...lights);
      scene.background = null;
      scene.fog = null;
    },
  };
}
