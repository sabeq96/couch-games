// The kitchen round the pizza: the counter it stands on, the tiled wall with its window, the light
// and the weather seen outside.
import {
  BoxGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
} from "three";
import type { BufferGeometry, DirectionalLight, Group, Scene } from "three";
import { createLights, toyMaterial } from "../look.ts";
import type { Conditions, Time, Weather } from "../home/conditions.ts";
import { lightOf } from "../home/light.ts";
import { COUNTER } from "./counter.ts";
import { Shapes } from "../home/shapes.ts";

export interface Kitchen {
  /** The sun through the window; the stage sets what its shadow covers. */
  sun: DirectionalLight;
  update(dt: number): void;
  dispose(): void;
}

/** How far behind the middle of the pizza the wall stands. */
export const WALL = -24;
/** The window in the wall: where its middle is and how big it is, m. */
export const WINDOW = { x: -28, y: -7, width: 17, height: 8.4 };

/** Dark, so that the pizza's edge is plain against it from any side. */
const STONE = { base: "#343948", specks: ["#3e4456", "#2b2f3d"] };
/** The counter darkens to this under the pizza and the wall toward its foot: a long way down. */
const DEEP = { color: "#0e1018", inner: 14, outer: 30, wall: 14, most: 0.75 };
const TILES = { width: 5, height: 2.4, gap: 0.2, grout: "#c4dcd4", colors: ["#6fa8a0", "#7ab3aa"] };
const FRAME = "#f4ead0";

/** The sky outside, from the bottom of the window up, and the sun or moon in it. */
const SKY: Record<Time, { low: string; high: string; orb: string; garden: string }> = {
  day: { low: "#cdeef7", high: "#74c0ec", orb: "#fff3a8", garden: "#6f9e4a" },
  evening: { low: "#ffd28a", high: "#d9708a", orb: "#fff0b0", garden: "#5c6b42" },
  night: { low: "#44579e", high: "#1b275e", orb: "#f4f1d8", garden: "#232f4a" },
};
/** How much cloud covers the sky. */
const CLOUD: Record<Weather, number> = { clear: 0, overcast: 0.7, rain: 0.8, snow: 0.6 };

/** Builds it into `group`, whose owner frees what is in it. */
export function createKitchen(
  scene: Scene,
  group: Group,
  conditions: Conditions,
  random: () => number,
): Kitchen {
  const light = lightOf(conditions);
  scene.background = new Color(light.background);

  const { sun, sky } = createLights({
    sun: { color: light.sun.color, strength: light.sun.strength },
    sky: light.sky,
  });
  sun.position.set(...light.sun.from).setLength(40);
  group.add(sun, sun.target, sky);

  const painted = toyMaterial({ vertexColors: true, side: DoubleSide });
  const counter = new Mesh(counterShape(random), painted);
  const wall = new Mesh(wallShape(random), painted.clone());
  counter.receiveShadow = wall.receiveShadow = true;
  group.add(counter, wall);

  // What is outside gives off its own light, so it is not lit.
  const outside = new Mesh(
    viewShape(conditions),
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }),
  );
  const frame = new Mesh(frameShape(), toyMaterial({ color: FRAME }));
  frame.castShadow = frame.receiveShadow = true;
  group.add(outside, frame);
  for (const part of frameBars()) {
    const bar = new Mesh(part, frame.material);
    bar.castShadow = bar.receiveShadow = true;
    group.add(bar);
  }

  if (light.lamps > 0) {
    // Warm lamps under the cupboards, above the top of the picture.
    for (const x of [-22, 22]) {
      const lamp = new PointLight("#ffb050", light.lamps, 60);
      lamp.position.set(x, 6, -16);
      group.add(lamp);
    }
  }

  const fall = weather(conditions, random);
  if (fall) {
    group.add(fall.mesh);
  }

  return {
    sun,
    update(dt) {
      fall?.update(dt);
    },
    dispose() {
      sun.dispose();
    },
  };
}

const darkened = (color: string, share: number): string =>
  `#${new Color(color).lerp(new Color(DEEP.color), share).getHexString()}`;

/** How dark the counter is this far from under the middle of the pizza. */
const depth = (r: number): number =>
  DEEP.most * Math.min(1, Math.max(0, (DEEP.outer - r) / (DEEP.outer - DEEP.inner)));

/** Speckled stone, from the wall to well in front of the pizza. */
function counterShape(random: () => number): BufferGeometry {
  const shapes = new Shapes();
  const y = COUNTER;
  shapes.quad([-90, y, WALL], [90, y, WALL], [90, y, 70], [-90, y, 70], STONE.base);
  // Fine rings, so that no step shows that could be taken for a floor.
  const rings = 24;
  for (let i = 0; i < rings; i++) {
    const [a, b] = [(DEEP.outer * i) / rings, (DEEP.outer * (i + 1)) / rings];
    const color = darkened(STONE.base, depth((a + b) / 2));
    shapes.band(0, 2 * Math.PI, [a, y + 0.01], [b, y + 0.01], color);
  }
  for (let i = 0; i < 500; i++) {
    const [x, z] = [-55 + random() * 110, WALL + random() * 55];
    const r = 0.12 + random() * 0.25;
    const color = darkened(STONE.specks[i % STONE.specks.length], depth(Math.hypot(x, z)));
    const h = y + 0.02;
    shapes.quad([x - r, h, z], [x, h, z - r], [x + r, h, z], [x, h, z + r], color);
  }
  return shapes.build();
}

/** How dark the wall is at this height. */
const wallShade = (y: number): number => DEEP.most * Math.max(0, 1 - (y - COUNTER) / DEEP.wall);

/** Tiles laid like bricks on their grout. */
function wallShape(random: () => number): BufferGeometry {
  const shapes = new Shapes();
  const top = 20;
  const { width, height, gap, grout, colors } = TILES;
  const z = WALL + 0.05;
  for (let row = 0, y = COUNTER; y < top; row++, y += height) {
    const dark = wallShade(y + height / 2);
    const back = darkened(grout, dark);
    shapes.quad(
      [-90, y, WALL],
      [90, y, WALL],
      [90, y + height, WALL],
      [-90, y + height, WALL],
      back,
    );
    for (let x = -90 + (row % 2) * (width / 2); x < 90; x += width) {
      const [a, b] = [x + gap, x + width];
      const [low, high] = [y + gap, y + height];
      const color = darkened(colors[random() < 0.75 ? 0 : 1], dark);
      shapes.quad([a, low, z], [b, low, z], [b, high, z], [a, high, z], color);
    }
  }
  return shapes.build();
}

/** The sky, the sun or moon and a hedge, as flat shapes just in front of the wall. */
function viewShape({ time, weather }: Conditions): BufferGeometry {
  const shapes = new Shapes();
  const { x, y, width, height } = WINDOW;
  const [left, right] = [x - width / 2, x + width / 2];
  const low = y - height / 2;
  const cloud = CLOUD[weather];
  const grey = time === "night" ? "#4a5170" : "#b9c4ce";
  const veiled = (color: string): string =>
    `#${new Color(color).lerp(new Color(grey), cloud).getHexString()}`;
  const { orb, garden } = SKY[time];
  const z = WALL + 0.1;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const color = new Color(SKY[time].low).lerp(new Color(SKY[time].high), i / (bands - 1));
    const [a, b] = [low + (height * i) / bands, low + (height * (i + 1)) / bands];
    shapes.quad(
      [left, a, z],
      [right, a, z],
      [right, b, z],
      [left, b, z],
      veiled(`#${color.getHexString()}`),
    );
  }
  const disc = (cx: number, cy: number, r: number, depth: number, color: string) => {
    for (let i = 0; i < 20; i++) {
      const [p, q] = [(i / 20) * 2 * Math.PI, ((i + 1) / 20) * 2 * Math.PI];
      shapes.triangle(
        [cx, cy, depth],
        [cx + Math.cos(p) * r, Math.max(low, cy + Math.sin(p) * r), depth],
        [cx + Math.cos(q) * r, Math.max(low, cy + Math.sin(q) * r), depth],
        color,
      );
    }
  };
  if (cloud === 0) {
    disc(x + 4.5, y + (time === "evening" ? -0.5 : 2.2), 1.5, z + 0.02, orb);
  }
  if (time === "night" && cloud === 0) {
    for (const [dx, dy] of [
      [-6, 3],
      [-3, 1.5],
      [-1, 3.5],
      [1.5, 2.5],
      [7, 0.5],
      [-7, 0.5],
    ]) {
      disc(x + dx, y + dy, 0.18, z + 0.02, orb);
    }
  }
  const hedge = weather === "snow" ? "#e6eef6" : garden;
  for (const [dx, r] of [
    [-7, 2.4],
    [-3.5, 3],
    [0.5, 2.2],
    [4, 2.8],
    [7.5, 2],
  ]) {
    disc(x + dx * 0.95, low, r, z + 0.04, hedge);
  }
  return shapes.build();
}

/** The sill. */
function frameShape(): BufferGeometry {
  const { x, y, width, height } = WINDOW;
  return new BoxGeometry(width + 3, 0.7, 2.2).translate(x, y - height / 2 - 0.35, WALL + 1.1);
}

/** The window's frame and the cross in it. */
function frameBars(): Array<BufferGeometry> {
  const { x, y, width, height } = WINDOW;
  const bar = (w: number, h: number, dx: number, dy: number, deep = 0.9) =>
    new BoxGeometry(w, h, deep).translate(x + dx, y + dy, WALL + deep / 2);
  return [
    bar(width + 2, 1, 0, height / 2 + 0.5),
    bar(1, height, -width / 2 - 0.5, 0),
    bar(1, height, width / 2 + 0.5, 0),
    bar(0.45, height, 0, 0, 0.6),
    bar(width, 0.45, 0, 0.8, 0.6),
  ];
}

/** Rain or snow falling past the window; null in dry weather. */
function weather({ weather }: Conditions, random: () => number) {
  if (weather !== "rain" && weather !== "snow") {
    return null;
  }
  const rain = weather === "rain";
  const count = rain ? 60 : 50;
  const speed = rain ? 16 : 1.8;
  const { x, y, width, height } = WINDOW;
  const mesh = new InstancedMesh(
    rain ? new BoxGeometry(0.1, 1.1, 0.05) : new OctahedronGeometry(0.22),
    new MeshBasicMaterial({ color: rain ? "#e4f4fc" : "#ffffff", toneMapped: false }),
    count,
  );
  mesh.frustumCulled = false;
  const drops = Array.from({ length: count }, () => ({
    x: x + (random() - 0.5) * (width - 1),
    y: random(),
    sway: random() * 2 * Math.PI,
  }));
  const at = new Object3D();
  let clock = 0;
  const update = (dt: number) => {
    clock += dt;
    drops.forEach((d, i) => {
      d.y = (d.y - (speed * dt) / height + 1) % 1;
      const drift = rain ? 0 : Math.sin(clock + d.sway) * 0.4;
      // Kept inside the frame.
      at.position.set(d.x + drift, y - height / 2 + 0.6 + d.y * (height - 1.2), WALL + 0.25);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, update };
}
