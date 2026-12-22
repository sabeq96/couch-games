import {
  BoxGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
} from "three";
import type { Material, Scene, BufferGeometry } from "three";
import { toyMaterial } from "../look.ts";
import type { Conditions } from "../home/conditions.ts";
import { mergeModel } from "../home/model.ts";
import { mushroomsAt } from "./arena.ts";
import type { Mushroom } from "./arena.ts";
import { COUNTER, THICK } from "./counter.ts";
import { createTins } from "./tinView.ts";
import { RADIUS, SLICE, onFloor } from "./floor.ts";
import { createKitchen } from "./kitchen.ts";
import { createLid } from "./lidView.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { pizzaPiece, standShape } from "./pizza.ts";
import { SUMO } from "./sumo.ts";

export interface Stage {
  update(events: Array<SumoEvent>, dt: number): void;
  dispose(): void;
}

/** A piece of the stage that follows the match. */
export interface Part {
  update(events: Array<SumoEvent>, dt: number): void;
  /** Frees what is not in the scene at the moment. */
  dispose?(): void;
}

/** How far the slice has been pulled from its place; what stood on it goes along. */
export interface Pull {
  x: number;
  /** It is out of the picture. */
  gone: boolean;
}

const MUSHROOMS = 6; // most in any layout
const HIT = 0.45; // s a mushroom shakes after a hit
/** m/s² the slice is pulled with, and how far it goes before it is out of sight. */
const PULL = { speed: 28, away: 42 };
/** The bread bin the cat lies on: its middle, and how high its top is above the counter. */
const BIN = { x: 25.5, z: -3.5, height: 9.2 };
/** Blue enamel and narrow: warm and wide it looked like a ledge to step onto. */
const ENAMEL = { body: "#6c8fb4", door: "#53769c", trim: "#f4ead0" };
/** Where the cat lies, where it takes hold of the crust, and how big it is. */
const CAT = { rest: [27, -5], hold: [20.5, -3], turn: -1.15, size: 1.4 };
const EMBER = "#ff2a00";

/** Small seeded generator: the kitchen only decorates, and is the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

export function createStage(scene: Scene, match: SumoMatch, conditions: Conditions): Stage {
  const group = new Group();
  scene.add(group);
  const kitchen = createKitchen(scene, group, conditions, seeded(20_261));
  // Just the counter round the pizza as the sun sees it.
  Object.assign(kitchen.sun.shadow.camera, {
    left: -40,
    right: 40,
    top: 40,
    bottom: -40,
    near: 4,
    far: 90,
  });

  const pull: Pull = { x: 0, gone: false };
  addProps(group);
  const parts = [
    createPizza(group, match, pull),
    createMushrooms(group, match, pull),
    createLid(group, match, pull),
    createTins(group, match, pull),
  ];

  return {
    update(events, dt) {
      kitchen.update(dt);
      for (const part of parts) {
        part.update(events, dt);
      }
    },
    dispose() {
      for (const part of parts) {
        part.dispose?.();
      }
      kitchen.dispose();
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
    },
  };
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => "isMesh" in o;
const isInstanced = (o: Object3D): o is InstancedMesh => "isInstancedMesh" in o;

// --- The counter ----------------------------------------------------------------------------------

/** Where the kitchen things lie: model, x, z, size, turn. All clear of the pizza. */
const PROPS = [
  ["flour_bag", -24.5, -9.5, 1.15, 0.45],
  ["lemonade", -25.5, -1, 1.4, 0],
  ["rolling_pin", -26, 8.5, 0.95, 1.15],
  ["tomato", 22, 9.5, 0.75, 0],
  ["tomato", 25.5, 7.5, 0.65, 2],
  ["sauce_bottle", 17.5, -19, 1.5, 0.4],
  ["herb_pot", 24, -18, 1.7, 0],
] as const;

/** The stand under the pizza and what has been left on the counter. */
function addProps(group: Group): void {
  const painted = toyMaterial({ vertexColors: true });
  const stand = new Mesh(standShape(), toyMaterial({ vertexColors: true, side: DoubleSide }));
  stand.castShadow = stand.receiveShadow = true;
  const bin = new Mesh(mergeModel(MODELS.get("bread_bin"), ENAMEL), painted);
  bin.position.set(BIN.x, COUNTER, BIN.z);
  bin.scale.set(0.75, 1, 0.85);
  bin.castShadow = bin.receiveShadow = true;
  group.add(stand, bin);
  for (const [model, x, z, size, turn] of PROPS) {
    const mesh = new Mesh(mergeModel(MODELS.get(model)), painted);
    mesh.position.set(x, COUNTER, z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// --- Pizza and cat --------------------------------------------------------------------------------

/** Unseen, only there to cast a shadow: from the top itself the pizza would shade itself. */
function underside(from: number, wide: number): Mesh {
  const mesh = new Mesh(
    new CircleGeometry(RADIUS, 48, from, wide).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }),
  );
  mesh.position.y = -THICK;
  mesh.castShadow = true;
  return mesh;
}

function createPizza(group: Group, match: SumoMatch, pull: Pull): Part {
  const paint = toyMaterial({ vertexColors: true, side: DoubleSide });
  const rest = new Mesh(pizzaPiece(false), paint);
  const slice = new Mesh(pizzaPiece(true), paint.clone());
  rest.receiveShadow = slice.receiveShadow = true;
  // Its shadow on the counter shows how far down that is.
  rest.add(underside(SLICE, 2 * Math.PI - 2 * SLICE));
  slice.add(underside(-SLICE, 2 * SLICE));
  group.add(rest, slice);

  const cat = new Mesh(mergeModel(MODELS.get("cat")), toyMaterial({ vertexColors: true }));
  cat.castShadow = cat.receiveShadow = true;
  cat.scale.setScalar(CAT.size);
  cat.rotation.y = CAT.turn;
  group.add(cat);

  // The two cut lines: they grow from the rim to the middle as the time runs out.
  const glow = new MeshBasicMaterial({ color: EMBER, transparent: true, depthWrite: false });
  const lines = [-SLICE, SLICE].map((angle) => {
    const line = new Mesh(new BoxGeometry(1, 0.08, 0.9).translate(-0.5, 0, 0), glow);
    line.position.set(Math.cos(angle) * RADIUS, 0.22, Math.sin(angle) * RADIUS);
    line.rotation.y = -angle;
    line.visible = false;
    group.add(line);
    return line;
  });

  // And the whole of what is going is stained, so nobody has to guess the side.
  const stain = new MeshBasicMaterial({ color: EMBER, transparent: true, depthWrite: false });
  const area = new Mesh(
    new CircleGeometry(RADIUS, 32, -SLICE, 2 * SLICE).rotateX(-Math.PI / 2),
    stain,
  );
  area.position.y = 0.2;
  area.visible = false;
  group.add(area);

  let creep = 0;
  let gone = 0;
  return {
    update(_events, dt) {
      const { dropAt, warning } = SUMO.platform;
      const left = Math.max(0, dropAt - match.time);
      const share = match.cracking ? Math.min(1, 1 - left / warning) : 0;
      for (const line of lines) {
        line.visible = match.cracking;
        line.scale.x = Math.max(0.01, share * RADIUS);
      }
      glow.opacity = 0.85 + 0.15 * Math.sin(left * 9);
      area.visible = match.cracking;
      stain.opacity = 0.12 + 0.2 * share + 0.06 * Math.sin(left * 9);

      // The cat takes hold while the lines glow, then pulls.
      if (match.cracking || match.sliced) {
        creep = Math.min(1, creep + dt / (warning * 0.8));
      }
      if (match.sliced) {
        gone += dt;
      }
      const far = Math.min(PULL.away, (PULL.speed / 2) * gone * gone);
      pull.x = far;
      pull.gone = far >= PULL.away;
      slice.position.set(pull.x, 0, 0);
      const step = creep * creep * (3 - 2 * creep);
      const [x, z] = [0, 1].map((i) => CAT.rest[i] + (CAT.hold[i] - CAT.rest[i]) * step);
      cat.position.set(x + pull.x, COUNTER + BIN.height, z);
      slice.visible = cat.visible = !pull.gone;
    },
  };
}

// --- Mushrooms ------------------------------------------------------------------------------------

function createMushrooms(group: Group, match: SumoMatch, pull: Pull): Part {
  const mesh = new InstancedMesh(
    mergeModel(MODELS.get("mushroom")),
    toyMaterial({ vertexColors: true }),
    MUSHROOMS,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  // The match forgets a mushroom on the slice; here it still has to go with it.
  const slots = Array.from({ length: MUSHROOMS }, () => ({
    x: 0,
    z: 0,
    taken: false,
    hit: HIT,
    used: false,
  }));
  const spot = new Object3D();
  const none = new Matrix4().makeScale(0, 0, 0);
  slots.forEach((slot, i) => {
    const mushroom: Mushroom | undefined = match.mushrooms[i];
    if (mushroom) {
      Object.assign(slot, { used: true, x: mushroom.pos.x, z: mushroom.pos.y });
    }
  });

  return {
    update(events, dt) {
      for (const e of events) {
        if (e.type === "mushroom") {
          // By place: the event's index counts the mushrooms that stood at that moment.
          let nearest = slots[0];
          let least = Infinity;
          for (const slot of slots) {
            const d = Math.hypot(slot.x - e.pos.x, slot.z - e.pos.y);
            if (slot.used && !slot.taken && d < least) {
              least = d;
              nearest = slot;
            }
          }
          nearest.hit = 0;
        }
      }
      // Slots keep the order of the layout. Only the carousel moves.
      const drawn =
        match.layout === "carousel"
          ? mushroomsAt("carousel", Math.min(match.drawnTime, SUMO.platform.dropAt))
          : null;
      slots.forEach((slot, i) => {
        if (slot.used && !slot.taken && drawn) {
          slot.x = drawn[i].pos.x;
          slot.z = drawn[i].pos.y;
        }
        slot.taken ||=
          match.sliced && !onFloor({ x: slot.x, y: slot.z }, true, SUMO.mushroom.radius);
        if (!slot.used || (slot.taken && pull.gone)) {
          mesh.setMatrixAt(i, none);
          return;
        }
        slot.hit = Math.min(HIT, slot.hit + dt);
        const beat = Math.sin(slot.hit * 32) * (1 - slot.hit / HIT) * 0.35;
        spot.position.set(slot.x + (slot.taken ? pull.x : 0), 0, slot.z);
        spot.scale.set(1 + beat * 0.5, 1 - beat, 1 + beat * 0.5);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
