import { Group, Mesh, MeshStandardMaterial } from "three";
import type { BufferGeometry, Scene } from "three";
import { CHEST_SCALE, chestAt, drawnAt } from "./drawn.ts";
import type { PirateEvent, PirateMatch } from "./match.ts";
import { MODELS, join, loadModel } from "./models.ts";
import type { Asset } from "./models.ts";
import type { ChestKind } from "./chests.ts";
import { PIRATES, angleDelta } from "./ship.ts";

/** The parts in the colour of the player. */
const COLORED = ["mainsail", "foresail", "flag", "trim", "castle_rail", "fender"];
const CHEST: Record<ChestKind, Asset> = {
  small: "small_chest",
  medium: "medium_chest",
  big: "big_chest",
};
/** Ships are drawn a little bigger than their models. */
const SIZE = 1.15;
const DRAFT = 0.2; // m of the hull below the water
const SINKING = 1.3; // s it takes to go down, before it is gone
/** rad it leans at most in a turn, and per rad/s of turning. */
const LEAN = { most: 0.28, turn: 0.09 };
const RAM_LIFT = 0.16; // rad the bow comes up in a ram

const add = (group: Group, geometry: BufferGeometry, material: MeshStandardMaterial) => {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
};

/** The ships and the chests. */
export function createShips(scene: Scene, match: PirateMatch, colors: Record<string, string>) {
  const wood = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  const cloth = match.ships.map(
    ({ id }) => new MeshStandardMaterial({ color: colors[id], roughness: 0.7 }),
  );
  const geometries: Array<BufferGeometry> = [];
  const ships = match.ships.map((ship) => {
    const group = new Group();
    group.rotation.order = "YZX"; // heads, then pitches, then leans
    scene.add(group);
    return { group, heading: ship.heading, lean: 0, lift: 0, squash: 0 };
  });
  const chests = match.chests.map(() => {
    const group = new Group();
    scene.add(group);
    return group;
  });

  let gone = false;
  const load = async () => {
    const [ship, ...boxes] = await Promise.all([
      loadModel("ship"),
      ...match.chests.map(({ kind }) => loadModel(CHEST[kind])),
    ]);
    if (gone) {
      return;
    }
    const plain = Object.keys(MODELS.ship).filter((part) => !COLORED.includes(part));
    // Its bow points along +x, like heading 0.
    const hull = join(ship, plain).rotateY(Math.PI / 2);
    const sails = join(ship, COLORED).rotateY(Math.PI / 2);
    geometries.push(hull, sails);
    ships.forEach(({ group }, i) => {
      add(group, hull, wood);
      add(group, sails, cloth[i]);
    });
    boxes.forEach((parts, i) => {
      const size = CHEST_SCALE[match.chests[i].kind];
      const box = join(parts).scale(size, size, size);
      geometries.push(box);
      add(chests[i], box, wood);
    });
  };
  load().catch(console.error);

  const at = { x: 0, y: 0, heading: 0, height: 0 };
  let time = 0;
  return {
    update(events: Array<PirateEvent>, dt: number) {
      time += dt;
      for (const e of events) {
        if (e.type === "hit" || e.type === "bounce") {
          const id = e.type === "hit" ? e.to : e.id;
          ships[match.ships.findIndex((s) => s.id === id)].squash = 1;
        }
      }
      match.ships.forEach((ship, i) => {
        const drawn = ships[i];
        const { group } = drawn;
        drawnAt(match, ship, at);
        if (dt > 0) {
          const turning = angleDelta(drawn.heading, at.heading) / dt;
          const want = Math.max(-LEAN.most, Math.min(LEAN.most, turning * LEAN.turn));
          drawn.lean += (want - drawn.lean) * (1 - Math.exp(-6 * dt));
          const lift = ship.ramming ? RAM_LIFT : 0;
          drawn.lift += (lift - drawn.lift) * (1 - Math.exp(-9 * dt));
          drawn.squash *= Math.exp(-5 * dt);
        }
        drawn.heading = at.heading;
        const bob = Math.sin(time * 2.1 + i * 1.7);
        const down = ship.sunk > 0 ? (PIRATES.return - ship.sunk) / SINKING : 0;
        const air = at.height > 0 ? Math.sin((ship.air / PIRATES.whale.air) * 2 * Math.PI) : 0;
        group.visible = down < 1;
        group.position.set(at.x, at.height - DRAFT + 0.05 * bob - 3.4 * down ** 2, at.y);
        group.rotation.set(
          drawn.lean + 0.04 * Math.sin(time * 1.6 + i),
          -at.heading,
          0.03 * bob + drawn.lift - 1.1 * Math.min(1, down * 1.6) - 0.35 * air,
        );
        const squash = 0.16 * drawn.squash * Math.cos(drawn.squash * 9);
        group.scale.set(1 + squash, 1 - squash, 1 + squash).multiplyScalar(SIZE);
      });
      match.chests.forEach((chest, i) => {
        chestAt(match, chest, at);
        const loose = chest.holder === null;
        const bob = loose && chest.landing === 0 ? 0.08 * Math.sin(time * 2.6 + i * 2) : 0;
        chests[i].position.set(at.x, at.height + bob, at.y);
        chests[i].rotation.set(
          loose ? 0.09 * Math.sin(time * 1.9 + i) : 0,
          loose ? 0.4 * Math.sin(time * 0.7 + i) - chest.landing * 9 : -at.heading,
          0,
        );
      });
    },
    dispose() {
      gone = true;
      geometries.forEach((g) => g.dispose());
      [wood, ...cloth].forEach((m) => m.dispose());
    },
  };
}
