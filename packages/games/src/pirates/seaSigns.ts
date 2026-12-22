import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import type { Scene } from "three";
import type { PirateMatch } from "./match.ts";
import { LAYOUTS, WAVE_WAY, crossing } from "./sea.ts";
import { PIRATES } from "./ship.ts";
import type { Vec2 } from "./ship.ts";

const ARROWS = { gap: 3.2, size: 0.9 };
const BUBBLES = 14;
/** m above the water, in the order they cover each other. */
const LEVEL = { lane: 0.03, arrow: 0.05, whale: 0.07, foam: 0.09 };

/** An arrowhead lying on the water, pointing to +x. */
function arrowhead(size: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const points = [
    -0.6, 0, -1, 0.6, 0, 0, 0.1, 0, 0, -0.6, 0, 1, -1.1, 0, -1, -1.1, 0, 1, -0.4, 0, 0,
  ];
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(points.map((p) => p * size)), 3),
  );
  geometry.setIndex([4, 6, 1, 4, 1, 0, 6, 5, 3, 6, 3, 2]);
  return geometry;
}

/** The place `along` m down the lane, and where it heads. */
function onLane(points: ReadonlyArray<Vec2>, along: number): Vec2 & { angle: number } {
  let left = along;
  for (let i = 1; ; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length || i === points.length - 1) {
      const k = left / length;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle };
    }
    left -= length;
  }
}

/** Shows what the sea is about to do: the current, where a wave will come from, the whale's shadow. */
export function createSeaSigns(scene: Scene, match: PirateMatch) {
  const { points, width } = LAYOUTS[match.layout].current;
  const flat = new MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.5,
    side: DoubleSide,
    depthWrite: false,
  });
  const faint = flat.clone();
  faint.opacity = 0.13;
  const foam = flat.clone();
  const shadow = flat.clone();
  shadow.color.set("#06243a");
  const group = new Group();
  scene.add(group);

  const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const length = points
    .slice(1)
    .reduce((sum, b, i) => sum + Math.hypot(b.x - points[i].x, b.y - points[i].y), 0);
  const count = Math.floor(length / ARROWS.gap);
  const pointer = arrowhead(ARROWS.size);
  const arrows = new InstancedMesh(pointer, flat, count);
  arrows.frustumCulled = false;
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const lane = new Mesh(strip, faint);
    lane.position.set((a.x + b.x) / 2, LEVEL.lane, (a.y + b.y) / 2);
    lane.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    lane.scale.set(Math.hypot(b.x - a.x, b.y - a.y), 1, width);
    group.add(lane);
  });

  const waveArrows = new InstancedMesh(arrowhead(1.6), foam, 5);
  waveArrows.frustumCulled = false;

  const disc = new CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  const below = new Mesh(disc, shadow);
  const ball = new SphereGeometry(1, 10, 8);
  const bubbles = new InstancedMesh(
    ball,
    new MeshStandardMaterial({ color: "#e8fbff", roughness: 0.2 }),
    BUBBLES,
  );
  bubbles.frustumCulled = false;
  group.add(arrows, waveArrows, below, bubbles);

  let time = 0;
  const one = new Object3D();
  const set = (mesh: InstancedMesh, i: number) => {
    one.updateMatrix();
    mesh.setMatrixAt(i, one.matrix);
  };
  return {
    update(dt: number) {
      time += dt;
      const { wave, whale } = match;
      one.rotation.set(0, 0, 0);
      one.scale.setScalar(1);
      for (let i = 0; i < count; i++) {
        const at = onLane(points, ((i * length) / count + time * PIRATES.current.speed) % length);
        one.position.set(at.x, LEVEL.arrow, at.y);
        one.rotation.y = -at.angle;
        set(arrows, i);
      }
      arrows.instanceMatrix.needsUpdate = true;

      const coming = wave !== null && wave.warning > 0;
      waveArrows.visible = coming;
      if (coming) {
        const way = WAVE_WAY[wave.from];
        const beat = 0.5 + 0.5 * Math.sin(time * 9);
        foam.opacity = 0.35 + 0.45 * beat;
        const side = crossing(wave.from === "left" || wave.from === "right" ? "top" : "left");
        for (let i = 0; i < waveArrows.count; i++) {
          const along = ((i + 0.5) / waveArrows.count - 0.5) * side;
          const at = 5.5 + beat - crossing(wave.from) / 2;
          one.position.set(
            way.x * at + Math.abs(way.y) * along,
            LEVEL.foam,
            way.y * at + Math.abs(way.x) * along,
          );
          one.rotation.y = -Math.atan2(way.y, way.x);
          set(waveArrows, i);
        }
        waveArrows.instanceMatrix.needsUpdate = true;
      }

      below.visible = bubbles.visible = whale !== null;
      if (whale) {
        const near = 1 - whale.warning / PIRATES.whale.warning;
        shadow.opacity = 0.25 + 0.45 * near;
        below.position.set(whale.pos.x, LEVEL.whale, whale.pos.y);
        below.scale.setScalar(PIRATES.whale.radius * (0.55 + 0.45 * near));
        for (let i = 0; i < BUBBLES; i++) {
          const angle = i * 2.4;
          const far = PIRATES.whale.radius * Math.sqrt((i + 0.5) / BUBBLES);
          const k = (time * 1.6 + i * 0.37) % 1;
          one.position.set(
            whale.pos.x + Math.cos(angle) * far,
            0.5 * k,
            whale.pos.y + Math.sin(angle) * far,
          );
          one.scale.setScalar(0.34 * Math.sin(k * Math.PI) * (0.5 + near / 2) + 0.01);
          set(bubbles, i);
        }
        bubbles.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      [strip, pointer, disc, ball, waveArrows.geometry].forEach((g) => g.dispose());
      [flat, faint, foam, shadow, bubbles.material].flat().forEach((m) => m.dispose());
      [arrows, waveArrows, bubbles].forEach((m) => m.dispose());
    },
  };
}
