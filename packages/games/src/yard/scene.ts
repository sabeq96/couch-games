// The yard round a game: light, lawn, fence, house, plants, garden lanterns and the weather. Its
// models are loaded by the game, see models.ts.
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
} from "three";
import type { DirectionalLight, Scene } from "three";
import { createLights, toyMaterial } from "../look.ts";
import type { Parts } from "../stl.ts";
import type { Conditions } from "./conditions.ts";
import { lightOf } from "./light.ts";
import { mergeModel } from "./model.ts";
import type { YardModel } from "./models.ts";

export interface Yard {
  /** The sun; the game sets what its shadow covers. */
  sun: DirectionalLight;
  update(dt: number): void;
  dispose(): void;
}

type Spot = readonly [x: number, z: number, turn: number, size: number];

/** m from the middle: the fence behind and beside the play, and the house behind the fence. */
const FENCE = { x: 44, back: -40, front: 20, post: 2.4 };
/** Near enough for the players' camera to see it whole. */
const HOUSE: Spot = [33, -31, -0.55, 1.15];
const PLANTS: Record<"bush" | "flowers" | "round", ReadonlyArray<Spot>> = {
  bush: [
    [-39, -31, 0.3, 2.6],
    [-33, -36, 2, 1.8],
    [41, -20, 1, 2.2],
    [-41, 2, 4, 2.2],
    [39, 6, 5, 2],
  ],
  flowers: [
    [-20, -36, 0, 2.4],
    [-12, -37, 1.5, 2],
    [2, -36, 3, 2.2],
    [-39, -14, 2, 2.2],
    [37, -10, 4, 2.4],
  ],
  round: [
    [-34, -48, 1, 3],
    [-6, -50, 2, 2.4],
    [48, -36, 0, 2.6],
  ],
};
const SNEAKER: Spot = [-34, -20, 0.7, 1.1];
/** Where the paper lanterns hang along the fence. */
const LANTERNS: ReadonlyArray<readonly [x: number, z: number]> = [
  [-29, -38],
  [-9, -38],
  [11, -38],
  [-42, -12],
  [42, -12],
];
/** Where the fall of the weather happens. */
const AIR = { x: 42, back: -38, front: 20, top: 24 };

const hidden = (random: () => number, from: number, to: number) => from + random() * (to - from);

/**
 * Builds the yard into `scene`. `ground` = the height of the lawn under what the game is played
 * on, `get` = a loaded model of the game's set, `random` places what only decorates.
 */
export function createYard(
  scene: Scene,
  conditions: Conditions,
  get: (model: YardModel) => Parts,
  ground: number,
  random: () => number,
): Yard {
  const light = lightOf(conditions);
  const group = new Group();
  scene.add(group);
  /** Everything made here that has to be freed. */
  const owned: Array<{ dispose(): void }> = [];
  scene.background = new Color(light.background);

  const { sun, sky } = createLights({
    sun: { color: light.sun.color, strength: light.sun.strength },
    sky: light.sky,
  });
  sun.position.set(...light.sun.from).setLength(40);
  group.add(sun, sun.target, sky);

  const keep = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const snow = conditions.weather === "snow";
  const painted = keep(toyMaterial({ vertexColors: true }));
  const grass = keep(lawnShape(light.lawn));
  const green = new Mesh(grass, painted);
  green.position.y = ground;
  green.receiveShadow = true;
  group.add(green);

  /** Copies of one model at spots on the lawn. */
  const stand = (model: YardModel, spots: ReadonlyArray<Spot>, colors = {}): void => {
    const shape = keep(mergeModel(get(model), colors));
    const mesh = keep(new InstancedMesh(shape, painted, spots.length));
    const at = new Object3D();
    spots.forEach(([x, z, turn, size], i) => {
      at.position.set(x, ground, z);
      at.rotation.y = turn;
      at.scale.setScalar(size);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const frost = snow ? { leaf: "#dcecf0" } : {};
  stand("bush", PLANTS.bush, frost);
  stand("flowers", PLANTS.flowers);
  stand("round", PLANTS.round, frost);
  stand("house", [HOUSE], snow ? { tint2: "#eef4fb" } : {});
  stand("sneaker", [SNEAKER]);
  const posts: Array<Spot> = [];
  for (let x = -FENCE.x; x <= FENCE.x; x += FENCE.post) {
    posts.push([x, FENCE.back, Math.PI / 2, 1.1]);
  }
  for (let z = FENCE.back + FENCE.post; z <= FENCE.front; z += FENCE.post) {
    posts.push([-FENCE.x, z, 0, 1.1], [FENCE.x, z, 0, 1.1]);
  }
  stand("fence", posts, snow ? { tint: "#c9a888" } : {});

  if (light.lamps > 0) {
    // A lantern gives off its own light, so it is not lit.
    const shape = keep(mergeModel(get("paper_lantern")));
    const lit = keep(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    for (const [x, z] of LANTERNS) {
      const lantern = new Mesh(shape, lit);
      lantern.position.set(x, ground + 4.5, z);
      lantern.scale.setScalar(2.4);
      group.add(lantern);
    }
    // Their warm light reaches the table from the back corners.
    for (const x of [-22, 22]) {
      const lamp = new PointLight("#ffb050", light.lamps, 60);
      lamp.position.set(x, 8, -20);
      group.add(lamp);
    }
  }

  const fall = weather(conditions, ground, random);
  if (fall) {
    group.add(fall.mesh);
    keep(fall.mesh);
    keep(fall.mesh.geometry);
    keep(fall.material);
  }

  return {
    sun,
    update(dt) {
      fall?.update(dt);
    },
    dispose() {
      scene.remove(group);
      for (const thing of owned) {
        thing.dispose();
      }
      sun.dispose();
    },
  };
}

/** A lawn mown in wide stripes. */
function lawnShape(color: string): BufferGeometry {
  const wide = 8;
  const light = new Color(color);
  const dark = light.clone().multiplyScalar(0.92);
  const position: Array<number> = [];
  const colors: Array<number> = [];
  for (let i = -16; i < 16; i++) {
    const [a, b] = [i * wide, (i + 1) * wide];
    const c = i % 2 === 0 ? light : dark;
    for (const [x, z] of [
      [a, -110],
      [a, 70],
      [b, 70],
      [a, -110],
      [b, 70],
      [b, -110],
    ]) {
      position.push(x, 0, z);
      colors.push(c.r, c.g, c.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Rain or snow coming down; null in dry weather. */
function weather({ weather }: Conditions, ground: number, random: () => number) {
  if (weather !== "rain" && weather !== "snow") {
    return null;
  }
  const rain = weather === "rain";
  const count = rain ? 260 : 340;
  const speed = rain ? 28 : 2.6;
  const material = new MeshBasicMaterial({
    color: rain ? "#dcf2f8" : "#fdfaf2",
    transparent: rain,
    opacity: rain ? 0.6 : 1,
    depthWrite: !rain,
  });
  const mesh = new InstancedMesh(
    rain ? new BoxGeometry(0.07, 0.9, 0.07) : new OctahedronGeometry(0.16),
    material,
    count,
  );
  mesh.frustumCulled = false;
  const drops = Array.from({ length: count }, () => ({
    x: hidden(random, -AIR.x, AIR.x),
    y: hidden(random, ground, AIR.top),
    z: hidden(random, AIR.back, AIR.front),
    sway: random() * 2 * Math.PI,
  }));
  const at = new Object3D();
  let clock = 0;
  const update = (dt: number) => {
    clock += dt;
    drops.forEach((d, i) => {
      d.y -= speed * dt;
      if (d.y < ground) {
        d.y += AIR.top - ground;
      }
      const drift = rain ? 0 : Math.sin(clock + d.sway) * 0.9;
      at.position.set(d.x + drift, d.y, d.z);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, material, update };
}
