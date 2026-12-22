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
import type { Conditions } from "../yard/conditions.ts";
import { mergeModel } from "../yard/model.ts";
import { createYard } from "../yard/scene.ts";
import { mushroomsAt } from "./arena.ts";
import type { Mushroom } from "./arena.ts";
import { createTins } from "./tinView.ts";
import { RADIUS, SLICE, onFloor } from "./floor.ts";
import { createLid } from "./lidView.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { pizzaPiece, tableShape } from "./pizza.ts";
import { SUMO } from "./sumo.ts";
import { LAWN, TABLE } from "./table.ts";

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
  y: number;
  /** It is out of the picture. */
  gone: boolean;
}

const MUSHROOMS = 6; // most in any layout
const HIT = 0.45; // s a mushroom shakes after a hit
/** m/s² the slice is pulled with, and how far it goes before it is out of sight. */
const PULL = { speed: 28, away: 42 };
/** Where the cat lies, where it takes hold of the crust, and how big it is. */
const CAT = { rest: [25, -5], hold: [20, -3], turn: -1.15, size: 1.4 };
const EMBER = "#ff2a00";

/** Small seeded generator: the yard only decorates, and is the same every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

export function createStage(scene: Scene, match: SumoMatch, conditions: Conditions): Stage {
  const snow = conditions.weather === "snow";
  const yard = createYard(scene, conditions, (m) => MODELS.get(m), LAWN, seeded(20_261));
  // Just the table as the sun sees it.
  Object.assign(yard.sun.shadow.camera, {
    left: -27,
    right: 27,
    top: 27,
    bottom: -27,
    near: 8,
    far: 80,
  });
  const group = new Group();
  scene.add(group);

  const pull: Pull = { x: 0, y: 0, gone: false };
  addTable(group, snow);
  const parts = [
    createPizza(group, match, pull, snow),
    createMushrooms(group, match, pull),
    createLid(group, match, pull),
    createTins(group, match, pull),
  ];

  return {
    update(events, dt) {
      yard.update(dt);
      for (const part of parts) {
        part.update(events, dt);
      }
    },
    dispose() {
      for (const part of parts) {
        part.dispose?.();
      }
      yard.dispose();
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

// --- The table ------------------------------------------------------------------------------------

/** The table, its stone and what has been left on it, clear of the fight. */
function addTable(group: Group, snow: boolean): void {
  const painted = toyMaterial({ vertexColors: true });
  const table = new Mesh(tableShape(snow), toyMaterial({ vertexColors: true, side: DoubleSide }));
  table.receiveShadow = true;
  group.add(table);
  const stand = (
    model: "herb_pot" | "sauce_bottle" | "lemonade",
    [x, z]: readonly [number, number],
    size: number,
    turn = 0,
  ) => {
    const mesh = new Mesh(mergeModel(MODELS.get(model)), painted);
    mesh.position.set(x, TABLE.top, z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  stand("lemonade", [-21, -7], 1.1);
  stand("sauce_bottle", [-13.5, -17.5], 1.1, 0.4);
  stand("herb_pot", [10, -19.5], 1.2);
  stand("herb_pot", [17, -14.5], 0.9, 2);
  stand("herb_pot", [-21.5, 6], 0.9, 4);
}

// --- Pizza and cat --------------------------------------------------------------------------------

function createPizza(group: Group, match: SumoMatch, pull: Pull, snow: boolean): Part {
  const paint = toyMaterial({ vertexColors: true, side: DoubleSide });
  const rest = new Mesh(pizzaPiece(false, snow), paint);
  const slice = new Mesh(pizzaPiece(true, snow), paint.clone());
  rest.receiveShadow = slice.receiveShadow = true;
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
      // Past the table it sinks out of sight.
      pull.y = -Math.max(0, far - 9) * 0.45;
      pull.gone = far >= PULL.away;
      slice.position.set(pull.x, pull.y, 0);
      const step = creep * creep * (3 - 2 * creep);
      const [x, z] = [0, 1].map((i) => CAT.rest[i] + (CAT.hold[i] - CAT.rest[i]) * step);
      cat.position.set(x + pull.x, TABLE.top + pull.y, z);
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
        const along = slot.taken ? pull : { x: 0, y: 0 };
        spot.position.set(slot.x + along.x, along.y, slot.z);
        spot.scale.set(1 + beat * 0.5, 1 - beat, 1 + beat * 0.5);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
