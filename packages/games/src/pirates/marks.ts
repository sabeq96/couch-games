import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { Camera, Scene } from "three";
import type { PirateMatch } from "./match.ts";
import { PIRATES } from "./ship.ts";
import { stackHeight } from "./drawn.ts";
import type { Drawn } from "./drawn.ts";
import type { Ship } from "./ship.ts";

const PIP = { width: 1.1, height: 0.5, gap: 0.2, up: 4.4, room: 1.6 };
const WIDTH = PIRATES.health * (PIP.width + PIP.gap) - PIP.gap;

const flat = (color: string, opacity = 1) =>
  new MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });

const add = (group: Group, geometry: PlaneGeometry, material: MeshBasicMaterial, order: number) => {
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = order;
  group.add(mesh);
  return mesh;
};

/** What floats over the ships: health and the ram bar. */
export function createMarks(scene: Scene, match: PirateMatch) {
  const materials = {
    full: flat("#7dff6b"),
    empty: flat("#1a2233", 0.75),
    bar: flat("#ffcf3f"),
  };
  const pip = new PlaneGeometry(PIP.width, PIP.height);
  const bar = new PlaneGeometry(1, 0.24).translate(0.5, 0, 0);

  const each = match.ships.map(() => {
    const over = new Group();
    const pips = Array.from({ length: PIRATES.health }, (_, i) => {
      const mesh = add(over, pip, materials.full, 11);
      mesh.position.x = i * (PIP.width + PIP.gap) - (WIDTH - PIP.width) / 2;
      return mesh;
    });
    const back = add(over, bar, materials.empty, 10);
    back.scale.x = WIDTH;
    back.position.set(-WIDTH / 2, -0.5, 0);
    const ram = add(over, bar, materials.bar, 11);
    ram.position.copy(back.position);
    scene.add(over);
    return { over, pips, ram };
  });

  return {
    /** Moves the marks of `ship`, which is drawn at `at`. */
    place(ship: Ship, at: Drawn, camera: Camera) {
      const { over, pips, ram } = each[match.ships.indexOf(ship)];
      over.visible = ship.sunk === 0;
      over.position.set(
        at.x,
        PIP.up + at.height + Math.max(0, stackHeight(match, ship.id) - PIP.room),
        at.y,
      );
      over.quaternion.copy(camera.quaternion);
      pips.forEach((mesh, i) => {
        mesh.material = i < ship.health ? materials.full : materials.empty;
      });
      ram.scale.x = Math.max(0.001, ship.ram * WIDTH);
    },
    dispose() {
      [pip, bar].forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
  };
}
