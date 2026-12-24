// What is read at a glance over the pieces: health, walls, and where units are being sent.
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, CircleGeometry } from "three";
import type { Camera, Scene } from "three";
import { FLIPSIDE } from "./config.ts";
import type { FlipsideMatch } from "./match.ts";
import { between } from "./pieces.ts";
import { groundAt } from "./tiles.ts";

const DOTS = 7;

const flat = (color: string) => new MeshBasicMaterial({ color, depthTest: false });

export function createMarks(scene: Scene, match: FlipsideMatch, colors: Record<string, string>) {
  const root = new Group();
  scene.add(root);
  const plane = new PlaneGeometry(1, 1);
  const dark = flat("#3b2418");
  const fills = Object.fromEntries(Object.entries(colors).map(([id, c]) => [id, flat(c)]));
  const stone = flat("#f4ead0");
  const bars: Array<{ group: Group; fill: Mesh; back: Mesh }> = [];
  let used = 0;

  /** A bar at a place, `share` full, facing the camera. */
  const bar = (
    x: number,
    y: number,
    z: number,
    wide: number,
    share: number,
    camera: Camera,
    material: MeshBasicMaterial,
    high = 0.3,
  ) => {
    let b = bars[used];
    if (!b) {
      const group = new Group();
      const back = new Mesh(plane, dark);
      const fill = new Mesh(plane, material);
      back.renderOrder = 10;
      fill.renderOrder = 11;
      group.add(back, fill);
      root.add(group);
      b = { group, fill, back };
      bars.push(b);
    }
    used++;
    b.group.visible = true;
    b.group.position.set(x, y, z);
    b.group.quaternion.copy(camera.quaternion);
    b.back.scale.set(wide + 0.2, high + 0.2, 1);
    b.fill.material = material;
    b.fill.scale.set(Math.max(0.01, wide * share), high, 1);
    b.fill.position.x = (-wide * (1 - share)) / 2;
  };

  const ring = new RingGeometry(0.9, 1.2, 28).rotateX(-Math.PI / 2);
  const dot = new CircleGeometry(0.2, 12).rotateX(-Math.PI / 2);
  const aims = match.kings.map(({ id }) => {
    const group = new Group();
    const material = new MeshBasicMaterial({ color: colors[id], depthTest: false });
    const goal = new Mesh(ring, material);
    const dots = Array.from({ length: DOTS }, () => new Mesh(dot, material));
    group.add(goal, ...dots);
    group.renderOrder = 9;
    root.add(group);
    return { group, goal, dots, material };
  });

  return {
    update(camera: Camera) {
      used = 0;
      const k = match.fraction;
      for (const unit of match.units) {
        const share = unit.health / FLIPSIDE.unit.health;
        if (share < 0.99) {
          const at = between(unit, k);
          const y = groundAt(match.board.at(at), at) + 2.3;
          bar(at.x, y, at.y, 0.9, Math.max(0, share), camera, fills[unit.owner], 0.16);
        }
      }
      for (const c of match.caravans) {
        if (c.back === 0 && c.health < FLIPSIDE.caravan.health - 0.5) {
          const at = between(c, k);
          bar(at.x, 2, at.y + 1.4, 2, c.health / FLIPSIDE.caravan.health, camera, fills[c.side]);
        }
      }
      for (const { tile, walls } of match.castles) {
        const i = walls[0] > 0 ? 0 : 1;
        const share = walls[i] / FLIPSIDE.castle.walls[i];
        if (walls[1] > 0 && (i === 1 || share < 0.99)) {
          bar(tile.at.x, 4.6, tile.at.y, 3.6, share, camera, stone);
        }
      }
      for (let i = used; i < bars.length; i++) {
        bars[i].group.visible = false;
      }
      match.kings.forEach((king, i) => {
        const { group, goal, dots } = aims[i];
        group.visible = king.aim !== null;
        if (king.aim) {
          const at = between(king, k);
          const [dx, dy] = [king.aim.x * FLIPSIDE.send, king.aim.y * FLIPSIDE.send];
          goal.position.set(at.x + dx, 0.6, at.y + dy);
          dots.forEach((d, n) => {
            const f = (n + 1) / (DOTS + 1);
            d.position.set(at.x + dx * f, 0.6, at.y + dy * f);
          });
        }
      });
    },
    dispose() {
      scene.remove(root);
      [plane, ring, dot].forEach((g) => g.dispose());
      [dark, stone, ...Object.values(fills), ...aims.map((a) => a.material)].forEach((m) =>
        m.dispose(),
      );
    },
  };
}
