import {
  BoxGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import type { Camera, Scene } from "three";
import type { PirateMatch } from "./match.ts";
import { PIRATES, fireAngle } from "./ship.ts";
import type { Drawn } from "./drawn.ts";
import type { Ship } from "./ship.ts";

const PIP = { size: 0.42, gap: 0.12, up: 4.6 };
const WIDTH = PIRATES.health * (PIP.size + PIP.gap) - PIP.gap;
const ON_WATER = 0.12; // m above the water, over the waves

const flat = (color: string, opacity = 1) =>
  new MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });

const add = (
  group: Group,
  geometry: PlaneGeometry | BoxGeometry | CircleGeometry,
  material: MeshBasicMaterial,
  order: number,
) => {
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = order;
  group.add(mesh);
  return mesh;
};

/** What floats over the ships (health and ram bar) and lies on the water while one aims. */
export function createMarks(scene: Scene, match: PirateMatch) {
  const materials = {
    full: flat("#7dff6b"),
    empty: flat("#1a2233", 0.75),
    bar: flat("#ffcf3f"),
    zone: flat("#ffffff", 0.22),
    line: flat("#ffffff", 0.95),
  };
  materials.zone.side = materials.line.side = DoubleSide;
  const { arc, range } = PIRATES.shot;
  const reach = range + PIRATES.radius;
  // Lies on the water; turning it by an angle on the TV turns it by minus that angle around y.
  const zone = new CircleGeometry(reach, 24, -arc / 2, arc).rotateX(-Math.PI / 2);
  const line = new BoxGeometry(reach, 0.02, 0.28).translate(reach / 2, 0, 0);
  const pip = new PlaneGeometry(PIP.size, PIP.size);
  const bar = new PlaneGeometry(1, 0.2).translate(0.5, 0, 0);

  const each = match.ships.map(() => {
    const over = new Group();
    const pips = Array.from({ length: PIRATES.health }, (_, i) => {
      const mesh = add(over, pip, materials.full, 11);
      mesh.position.x = i * (PIP.size + PIP.gap) - (WIDTH - PIP.size) / 2;
      return mesh;
    });
    const back = add(over, bar, materials.empty, 10);
    back.scale.x = WIDTH;
    back.position.set(-WIDTH / 2, -0.42, 0);
    const ram = add(over, bar, materials.bar, 11);
    ram.position.copy(back.position);
    const aim = new Group();
    aim.position.y = ON_WATER;
    const zones = [-1, 1].map((side) => {
      const mesh = add(aim, zone, materials.zone, 1);
      mesh.rotation.y = (-side * Math.PI) / 2;
      return mesh;
    });
    const pointer = add(aim, line, materials.line, 2);
    scene.add(over, aim);
    return { over, pips, ram, aim, zones, pointer };
  });

  return {
    /** Moves the marks of `ship`, which is drawn at `at`. */
    place(ship: Ship, at: Drawn, camera: Camera) {
      const { over, pips, ram, aim, pointer } = each[match.ships.indexOf(ship)];
      over.visible = ship.sunk === 0;
      over.position.set(at.x, PIP.up + at.height, at.y);
      over.quaternion.copy(camera.quaternion);
      pips.forEach((mesh, i) => {
        mesh.material = i < ship.health ? materials.full : materials.empty;
      });
      ram.scale.x = Math.max(0.001, ship.ram * WIDTH);
      aim.visible = ship.aiming;
      if (ship.aiming) {
        aim.position.set(at.x, ON_WATER, at.y);
        aim.rotation.y = -at.heading;
        pointer.rotation.y = -(fireAngle(ship, match.nearest(ship)) - ship.heading);
        pointer.scale.z = ship.reload > 0 ? 0.35 : 1; // thin until it can fire
      }
    },
    dispose() {
      [zone, line, pip, bar].forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
  };
}
