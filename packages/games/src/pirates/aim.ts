import {
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { drawnAt, shotEnd, shotHeight } from "./drawn.ts";
import type { PirateMatch } from "./match.ts";
import { PIRATES, fireAngle } from "./ship.ts";

/** Dots along the way of the cork: m between them, m/s they run, and their size from ship to end. */
const DOT = { gap: 1.05, speed: 3, from: 0.11, to: 0.2 };
const MOST = Math.ceil(PIRATES.shot.range / DOT.gap) + 1;
/** The mark where it ends, m: on the water, and round a ship it would hit. */
const MARK = { water: 0.75, ship: 2.1, arcs: 4 };
const RIM = 0.08; // m of white round everything, to be seen on any water
const ORDER = 12; // over everything, the white below the colour

/** A ring in pieces, 1 m wide, `more` m thicker on every side. */
function pieces(more: number): BufferGeometry {
  const part = (2 * Math.PI) / MARK.arcs;
  return mergeGeometries(
    Array.from(
      { length: MARK.arcs },
      (_, i) =>
        new RingGeometry(
          0.8 - more,
          1 + more,
          12,
          1,
          i * part + 0.25 - more,
          part - 0.5 + 2 * more,
        ),
    ),
  ).rotateX(-Math.PI / 2);
}

/** While a ship aims: the way its cork would fly, as running dots, and a mark on what it would hit. */
export function createAim(scene: Scene, match: PirateMatch, colors: Record<string, string>) {
  const material = new MeshBasicMaterial({
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });
  const count = match.ships.length;
  const white = new Color("#ffffff");
  const build = (geometry: BufferGeometry, each: number, order: number, colored: boolean) => {
    const mesh = new InstancedMesh(geometry, material, count * each);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    for (let i = 0; i < count * each; i++) {
      const own = new Color(colors[match.ships[Math.floor(i / each)].id]);
      mesh.setColorAt(i, colored ? own : white);
    }
    scene.add(mesh);
    return mesh;
  };
  const ball = new SphereGeometry(1, 12, 8);
  const [ring, wide] = [pieces(0), pieces(RIM)];
  const dots = [build(ball, MOST, ORDER, false), build(ball, MOST, ORDER + 1, true)];
  const marks = [build(wide, 1, ORDER, false), build(ring, 1, ORDER + 1, true)];

  const one = new Object3D();
  const at = { x: 0, y: 0, heading: 0, height: 0 };
  let time = 0;
  const put = (mesh: InstancedMesh, i: number, size: number) => {
    one.scale.setScalar(size);
    one.updateMatrix();
    mesh.setMatrixAt(i, one.matrix);
  };
  return {
    update(dt: number) {
      time += dt;
      match.ships.forEach((ship, s) => {
        const angle = ship.aiming ? fireAngle(ship, match.nearest(ship)) : 0;
        const end = ship.aiming ? shotEnd(match, ship, angle) : null;
        const ready = ship.reload === 0;
        const [x, y] = [Math.cos(angle), Math.sin(angle)];
        drawnAt(match, ship, at);
        one.rotation.set(0, 0, 0);
        for (let i = 0; i < MOST; i++) {
          const far = i * DOT.gap + ((time * DOT.speed) % DOT.gap);
          const shown = end !== null && far < end.far;
          const flown = far / PIRATES.shot.range;
          const out = PIRATES.radius + far;
          one.position.set(at.x + x * out, at.height + shotHeight(flown), at.y + y * out);
          // Grows out of the ship; small while there is no cork to fire.
          const size = Math.min(1, far * 2) * (DOT.from + (DOT.to - DOT.from) * flown);
          const drawn = shown ? size * (ready ? 1 : 0.5) : 0;
          put(dots[0], s * MOST + i, drawn && drawn + RIM);
          put(dots[1], s * MOST + i, drawn);
        }
        const size = end?.ship ? MARK.ship + 0.12 * Math.sin(time * 9) : MARK.water;
        if (end?.ship) {
          drawnAt(match, end.ship, at);
          one.position.set(at.x, at.height + 0.15, at.y);
        } else if (end) {
          const out = PIRATES.radius + end.far;
          one.position.set(at.x + x * out, 0.15, at.y + y * out);
        }
        one.rotation.y = time * 1.5;
        marks.forEach((mesh) => put(mesh, s, end && ready ? size : 0));
      });
      [...dots, ...marks].forEach((m) => (m.instanceMatrix.needsUpdate = true));
    },
    dispose() {
      [ball, ring, wide].forEach((g) => g.dispose());
      material.dispose();
      [...dots, ...marks].forEach((m) => m.dispose());
    },
  };
}
