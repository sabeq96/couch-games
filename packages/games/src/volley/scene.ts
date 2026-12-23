// The sandbox the match is played in: sand in a wooden frame on the lawn, the court drawn in it, a
// tea towel net between two toy spades, small things round it, the light and the weather.
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
} from "three";
import type { BufferGeometry, Material, Scene } from "three";
import type { Conditions } from "../home/conditions.ts";
import { lightOf } from "../home/light.ts";
import { mergeModel } from "../home/model.ts";
import { Shapes } from "../home/shapes.ts";
import { createLights, toyMaterial } from "../look.ts";
import { ATTACK } from "./config.ts";
import { COURT } from "./court.ts";
import { MODELS } from "./models.ts";

/**
 * The inside of the frame, past everywhere a player may run: `x` to the sides, `back` and `front` of
 * the middle. `wide` = a plank; `high` = how high the planks stand, low at the front.
 */
const BOX = {
  x: COURT.halfLength + COURT.chase + 0.5,
  back: COURT.halfWidth + COURT.chase + 0.6,
  front: COURT.halfWidth + COURT.chase + 0.3,
  wide: 1,
  high: { back: 0.7, side: 0.55, front: 0.3 },
};
/** The lawn's height under the sand. */
const LAWN = -0.35;
const SAND = { dry: "#e2c48c", wet: "#b3935f", grain: ["#e8c892", "#dcbd86"] };
const GRASS = { clear: "#80ad4a", overcast: "#76a048", rain: "#5f8f45", snow: "#dce9ff" };
/** The evening sun is orange enough to turn white snow into the colour of the sand. */
const DUSK_SNOW = "#a6c4ff";
const WOOD = { top: "#b9824a", side: "#8f5f35" };
const GROOVE = { wide: 0.2, dark: "#9a7542", light: "#f4dfae" };
/** The net: `top` is the radius of the skipping rope, thick enough to read edge on. */
const NET = {
  rope: "#c98d52",
  top: 0.12,
  depth: 1.1,
  towel: "#fffaf0",
  stripe: "#7c90a6",
  /** How far out the hem of a draped towel hangs: the camera looks along the net. */
  lift: 0.42,
};
/** How far back the posts stand from the middle. */
const POST = COURT.halfWidth + 0.3;

export interface Sandbox {
  update(dt: number): void;
  dispose(): void;
}

/** A model of the sandbox. */
type Toy = "bucket" | "cat" | "daisy" | "dump_truck" | "flip_flop" | "sandcastle" | "toy_spade";

/** Where the things lie on the lawn: model, x, z, turn, size. All clear of the court. */
const TOYS: ReadonlyArray<readonly [Toy, number, number, number, number]> = [
  ["cat", -5, -10.3, Math.PI / 2, 0.65],
  ["sandcastle", 4.5, -10, -0.2, 1],
  ["bucket", 9.5, -9.2, 0.6, 1.3],
  ["dump_truck", -13, -1.5, 1.25, 1],
  ["flip_flop", 12.5, -2, -1.3, 1.1],
  ["flip_flop", 12.7, 0.6, -1, 1.1],
  ["daisy", -12.8, -8, 0, 1.3],
  ["daisy", -13.8, -6.5, 1, 1],
  ["daisy", -12.6, 2.5, 2, 1.2],
  ["daisy", 12.8, -6, 3, 1.3],
  ["daisy", 13.9, -4.5, 4, 1],
  ["daisy", -10, -10.5, 5, 1.1],
  ["daisy", 12, -9.5, 6, 1.2],
  ["daisy", 0.5, -10.5, 7, 1],
];

/** Small seeded generator: the decoration is the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

export function createScene(scene: Scene, conditions: Conditions): Sandbox {
  const light = lightOf(conditions);
  const { weather } = conditions;
  const snow = weather === "snow";
  /** The lawn, and what lies on the frame when it snows. */
  const lawn = snow && conditions.time === "evening" ? DUSK_SNOW : GRASS[weather];
  const random = seeded(7919);
  const group = new Group();
  scene.add(group);
  scene.background = new Color(light.background);

  const { sun, sky } = createLights({
    sun: { color: light.sun.color, strength: light.sun.strength },
    sky: light.sky,
  });
  // From the camera's side of the court, so that the faces one sees are lit.
  const [fx, fy, fz] = light.sun.from;
  // High enough that no shadow is long enough to be taken for a thing on the court.
  sun.position.set(fx, Math.max(fy, 0.8), -fz).setLength(30);
  Object.assign(sun.shadow.camera, {
    left: -17,
    right: 17,
    top: 17,
    bottom: -17,
    near: 5,
    far: 60,
  });
  group.add(sun, sun.target, sky);

  const painted = toyMaterial({ vertexColors: true, side: DoubleSide });
  const add = (geometry: BufferGeometry, cast = false, material: Material = painted): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  add(groundShape(conditions, lawn, random));
  add(frameShape(snow ? lawn : null), true);
  add(netShape(), true);
  for (const z of [-POST, POST]) {
    const bucket = add(mergeModel(MODELS.get("bucket")), true);
    bucket.position.set(0, 0, z);
    bucket.scale.setScalar(0.8);
    const spade = add(mergeModel(MODELS.get("toy_spade")), true);
    spade.position.set(0, 0.2, z);
    spade.rotation.y = Math.PI / 2;
  }
  for (const [toy, x, z, turn, size] of TOYS) {
    const mesh = add(mergeModel(MODELS.get(toy)), true);
    mesh.position.set(x, LAWN, z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
  }
  group.add(tufts(lawn, painted.clone(), random));

  if (light.lamps > 0) {
    lanterns(group, light.lamps);
  }

  const fall = falling(conditions, random);
  if (fall) {
    group.add(fall.mesh);
  }

  return {
    update(dt) {
      fall?.update(dt);
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (isMesh(o)) {
          o.geometry.dispose();
          o.material.dispose();
        }
        if (isInstanced(o)) {
          o.dispose();
        }
      });
      sun.dispose();
    },
  };
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => "isMesh" in o;
const isInstanced = (o: Object3D): o is InstancedMesh => "isInstancedMesh" in o;

type Box = readonly [x: number, z: number, wide: number, deep: number];

/** A flat rectangle at height `y`, its middle at `x`, `z`. */
function flat(shapes: Shapes, [x, z, wide, deep]: Box, y: number, color: string): void {
  const [a, b] = [x - wide / 2, x + wide / 2];
  const [c, d] = [z - deep / 2, z + deep / 2];
  shapes.quad([a, y, c], [b, y, c], [b, y, d], [a, y, d], color);
}

/** A board from `bottom` to `top`: its lid and its four sides. */
function block(shapes: Shapes, box: Box, bottom: number, top: number): void {
  const [x, z, wide, deep] = box;
  flat(shapes, box, top, WOOD.top);
  const [a, b] = [x - wide / 2, x + wide / 2];
  const [c, d] = [z - deep / 2, z + deep / 2];
  for (const [px, pz, qx, qz] of [
    [a, c, b, c],
    [b, c, b, d],
    [b, d, a, d],
    [a, d, a, c],
  ]) {
    shapes.quad([px, top, pz], [qx, top, qz], [qx, bottom, qz], [px, bottom, pz], WOOD.side);
  }
}

/** The lawn, the sand in the box and the court drawn into it. */
function groundShape({ weather }: Conditions, lawn: string, random: () => number): BufferGeometry {
  const shapes = new Shapes();
  flat(shapes, [0, 0, 160, 120], LAWN, lawn);
  const sand = weather === "rain" ? SAND.wet : SAND.dry;
  flat(shapes, [0, (BOX.front - BOX.back) / 2, 2 * BOX.x, BOX.front + BOX.back], 0, sand);
  // Grains and little clods, so that it reads as sand.
  const shade = weather === "rain" ? 0.75 : 1;
  const grain = SAND.grain.map((c) => `#${new Color(c).multiplyScalar(shade).getHexString()}`);
  for (let i = 0; i < 900; i++) {
    const x = (random() - 0.5) * 2 * BOX.x;
    const z = random() * (BOX.front + BOX.back) - BOX.back;
    const r = 0.03 + random() * 0.07;
    flat(shapes, [x, z, 2 * r, 2 * r], 0.004, grain[i % grain.length]);
  }
  // A groove is a dark furrow with the sand it threw up beside it. The outer edge of a line is the
  // edge of the court: a ball on it is in.
  const { halfLength: l, halfWidth: w } = COURT;
  const n = GROOVE.wide;
  const lines: Array<Box> = [
    [0, -w + n / 2, 2 * l, n],
    [0, w - n / 2, 2 * l, n],
    [-l + n / 2, 0, n, 2 * w],
    [l - n / 2, 0, n, 2 * w],
    [0, 0, n, 2 * w],
    // The attack lines, only to judge distance by.
    [-ATTACK.line, 0, n, 2 * w],
    [ATTACK.line, 0, n, 2 * w],
  ];
  for (const [x, z, wide, deep] of lines) {
    const along = wide > deep;
    const rim: Box = [x + (along ? 0 : n * 0.7), z + (along ? n * 0.7 : 0), wide, deep];
    flat(shapes, rim, 0.008, GROOVE.light);
    flat(shapes, [x, z, wide, deep], 0.012, GROOVE.dark);
  }
  return shapes.build();
}

/** The wooden frame, with a seat across each back corner; `snow` is the colour of what lies on it. */
function frameShape(snow: string | null): BufferGeometry {
  const shapes = new Shapes();
  const { x, back, front, wide, high } = BOX;
  const long = 2 * (x + wide);
  const [mid, deep] = [(front - back) / 2, front + back];
  const boards: Array<[Box, number]> = [
    [[0, -back - wide / 2, long, wide], high.back],
    [[0, front + wide / 2, long, wide], high.front],
    [[-x - wide / 2, mid, wide, deep], high.side],
    [[x + wide / 2, mid, wide, deep], high.side],
    [[-x, -back, 2, 2], high.back + 0.12],
    [[x, -back, 2, 2], high.back + 0.12],
  ];
  for (const [box, top] of boards) {
    block(shapes, box, LAWN, top);
    if (snow) {
      const [bx, bz, w, d] = box;
      flat(shapes, [bx, bz, w - 0.3, d - 0.3], top + 0.02, snow);
    }
  }
  return shapes.build();
}

/** The net: a skipping rope from spade to spade with tea towels hung over it. */
function netShape(): BufferGeometry {
  const shapes = new Shapes();
  const high = COURT.netHeight;
  const half = NET.top;
  const rope: Box = [0, 0, 2 * half, 2 * POST];
  flat(shapes, rope, high, NET.rope);
  for (const sx of [-half, half]) {
    shapes.quad(
      [sx, high, -POST],
      [sx, high, POST],
      [sx, high - 2 * half, POST],
      [sx, high - 2 * half, -POST],
      NET.rope,
    );
  }
  const towels = 3;
  const gap = 0.7;
  const wide = (2 * POST - 0.4) / towels;
  const [top, bottom] = [high - 2 * half, high - NET.depth];
  /** How far along a towel each band of it reaches, and its colour: a stripe near either end. */
  const bands: Array<[number, string]> = [
    [0.08, NET.towel],
    [0.15, NET.stripe],
    [0.85, NET.towel],
    [0.92, NET.stripe],
    [1, NET.towel],
  ];
  for (let t = 0; t < towels; t++) {
    const start = -POST + 0.2 + t * wide + gap / 2;
    let done = 0;
    for (const [share, color] of bands) {
      const [a, b] = [start + (wide - gap) * done, start + (wide - gap) * share];
      // Draped over the rope, so that it hangs on both sides of it.
      for (const x of [-NET.lift, NET.lift]) {
        shapes.quad([0, top, a], [0, top, b], [x, bottom, b], [x, bottom, a], color);
      }
      done = share;
    }
    // A peg at each end of the towel.
    for (const at of [start + 0.12, start + wide - gap - 0.12]) {
      flat(shapes, [0, at, 0.34, 0.12], high + 0.1, WOOD.top);
      shapes.quad(
        [0.17, high + 0.1, at - 0.06],
        [0.17, high + 0.1, at + 0.06],
        [0.17, high - 0.35, at + 0.06],
        [0.17, high - 0.35, at - 0.06],
        WOOD.side,
      );
    }
  }
  return shapes.build();
}

/** Tufts of grass on the lawn round the box. */
function tufts(color: string, material: Material, random: () => number): InstancedMesh {
  const blade = new ConeGeometry(0.2, 0.3, 4).translate(0, 0.15, 0);
  const rgb = new Color(color).multiplyScalar(0.92);
  const paint = new Float32Array(blade.getAttribute("position").count * 3);
  for (let i = 0; i < paint.length; i += 3) {
    paint.set([rgb.r, rgb.g, rgb.b], i);
  }
  blade.setAttribute("color", new BufferAttribute(paint, 3));
  const count = 180;
  const mesh = new InstancedMesh(blade, material, count);
  const at = new Object3D();
  const inX = BOX.x + BOX.wide + 0.3;
  const [behind, before] = [-BOX.back - BOX.wide - 0.3, BOX.front + BOX.wide + 0.3];
  for (let i = 0; i < count;) {
    const [x, z] = [(random() - 0.5) * 44, (random() - 0.5) * 34];
    if (Math.abs(x) < inX && z > behind && z < before) {
      continue;
    }
    at.position.set(x, LAWN, z);
    at.rotation.y = random() * Math.PI;
    at.scale.setScalar(0.6 + random() * 0.8);
    at.updateMatrix();
    mesh.setMatrixAt(i++, at.matrix);
  }
  mesh.receiveShadow = true;
  return mesh;
}

/** Paper lanterns on sticks at the corners, and their warm light on the court. */
function lanterns(group: Group, strength: number): void {
  // A lantern gives off its own light, so it is not lit.
  const shape = mergeModel(MODELS.get("paper_lantern"));
  const lit = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const stick = new CylinderGeometry(0.08, 0.08, 1.6, 6);
  const wood = toyMaterial({ color: WOOD.side });
  const x = BOX.x + BOX.wide / 2;
  const back = -BOX.back - BOX.wide / 2;
  for (const [sx, sz] of [
    [-x, back],
    [x, back],
    [-x, 3.5],
    [x, 3.5],
  ]) {
    const post = new Mesh(stick, wood);
    post.position.set(sx, BOX.high.side + 0.8, sz);
    const lantern = new Mesh(shape, lit);
    lantern.position.set(sx, BOX.high.side + 1.5, sz);
    lantern.scale.setScalar(1.5);
    group.add(post, lantern);
  }
  for (const sx of [-x, x]) {
    const lamp = new PointLight("#ffb050", strength / 5, 40);
    lamp.position.set(sx, 4, back);
    group.add(lamp);
  }
}

/** Rain or snow coming down on it all; null in dry weather. */
function falling({ weather }: Conditions, random: () => number) {
  if (weather !== "rain" && weather !== "snow") {
    return null;
  }
  const rain = weather === "rain";
  const count = rain ? 180 : 160;
  const speed = rain ? 22 : 2.2;
  const top = 12;
  const mesh = new InstancedMesh(
    rain ? new BoxGeometry(0.035, 0.6, 0.035) : new OctahedronGeometry(0.07),
    new MeshBasicMaterial({
      color: rain ? "#dcf2f8" : "#fdfaf2",
      transparent: rain,
      opacity: rain ? 0.55 : 1,
      depthWrite: !rain,
    }),
    count,
  );
  mesh.frustumCulled = false;
  const drops = Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 34,
    y: random() * top,
    z: (random() - 0.5) * 24,
    sway: random() * 2 * Math.PI,
  }));
  const at = new Object3D();
  let clock = 0;
  const update = (dt: number) => {
    clock += dt;
    drops.forEach((d, i) => {
      d.y = (d.y - speed * dt + top) % top;
      const drift = rain ? 0 : Math.sin(clock + d.sway) * 0.5;
      at.position.set(d.x + drift, d.y, d.z);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, update };
}
