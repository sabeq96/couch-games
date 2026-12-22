// The shapes under the fight: the pizza in two pieces, its stone and the table with its cloth.
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { RADIUS, SLICE } from "./floor.ts";
import { LAWN, STONE, TABLE, THICK } from "./table.ts";

type Point = readonly [x: number, y: number, z: number];
/** A corner of a shape turned round the middle: how far out and how high. */
type Rim = readonly [r: number, y: number];

/** Collects coloured triangles; its material draws both sides, so their winding does not matter. */
class Shapes {
  private position: Array<number> = [];
  private color: Array<number> = [];
  private readonly c = new Color();

  triangle(a: Point, b: Point, c: Point, color: string): void {
    const { r, g, b: blue } = this.c.set(color);
    for (const p of [a, b, c]) {
      this.position.push(...p);
      this.color.push(r, g, blue);
    }
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: string): void {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }

  /** The band between two rim corners, from one angle to the other. */
  band(from: number, to: number, a: Rim, b: Rim, color: string): void {
    const steps = Math.max(1, Math.ceil((to - from) / 0.05));
    for (let i = 0; i < steps; i++) {
      const [p, q] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
      this.quad(at(a, p), at(b, p), at(b, q), at(a, q), color);
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.color, 3));
    g.computeVertexNormals(); // not indexed, so these are the faces' own
    return g;
  }
}

const at = ([r, y]: Rim, angle: number): Point => [Math.cos(angle) * r, y, Math.sin(angle) * r];

/** Where the cheese ends and the crust begins. */
const CHEESE = 14;
/** The crust from the cheese outward and down; low on top, as people walk right to the edge. */
const CRUST: ReadonlyArray<Rim> = [
  [CHEESE, 0],
  [14.35, 0.14],
  [14.8, 0.12],
  [RADIUS + 0.05, -0.1],
  [RADIUS, -0.55],
];
/** The layers seen on a cut side or from the front, from the top down. */
const LAYERS = [
  { to: -0.55, color: "#f2dc9c" },
  { to: -0.8, color: "#c0533a" },
  { to: -THICK, color: "#d9a86a" },
];
const PIZZA = { cheese: "#f6e3ab", sauce: "#cf6a48", crust: "#c48445", frost: "#eef2f6" };
/** Patches of sauce: angle, how far out, how big. None lies across a cut. */
const PATCHES: ReadonlyArray<readonly [angle: number, out: number, size: number]> = [
  [0, 5, 2.4],
  [0.3, 11, 2],
  [-0.4, 10.5, 1.6],
  [1.45, 9, 2.8],
  [2.2, 4.5, 2.2],
  [2.5, 11.5, 2],
  [3.3, 8.5, 2.6],
  [4, 4, 1.8],
  [4.3, 11, 2.4],
  [5, 8, 2],
];

/** One of the two pieces the pizza is cut into: the slice, or everything else. */
export function pizzaPiece(slice: boolean, snow: boolean): BufferGeometry {
  const from = slice ? -SLICE : SLICE;
  const to = slice ? SLICE : 2 * Math.PI - SLICE;
  const shapes = new Shapes();
  shapes.band(from, to, [0, 0], [CHEESE, 0], PIZZA.cheese);
  for (let i = 0; i + 1 < CRUST.length; i++) {
    shapes.band(from, to, CRUST[i], CRUST[i + 1], snow && i < 3 ? PIZZA.frost : PIZZA.crust);
  }
  let top = -0.55;
  for (const [i, layer] of LAYERS.entries()) {
    if (i > 0) {
      shapes.band(from, to, [RADIUS, top], [RADIUS, layer.to], layer.color);
      top = layer.to;
    }
  }
  // The two cut sides.
  for (const angle of [from, to]) {
    let high = 0;
    for (const layer of LAYERS) {
      const [a, b] = [at([0, high], angle), at([RADIUS, high], angle)];
      const [c, d] = [at([RADIUS, layer.to], angle), at([0, layer.to], angle)];
      shapes.quad(a, b, c, d, layer.color);
      high = layer.to;
    }
  }
  for (const [angle, out, size] of PATCHES) {
    const turn = angle < 2 * Math.PI - SLICE ? angle : angle - 2 * Math.PI;
    if (turn >= -SLICE && turn <= SLICE === slice) {
      patch(shapes, angle, out, size);
    }
  }
  return shapes.build();
}

/** A flat, roundish blob of sauce on the cheese. */
function patch(shapes: Shapes, angle: number, out: number, size: number): void {
  const [x, z] = [Math.cos(angle) * out, Math.sin(angle) * out];
  const edge = (i: number): Point => {
    const a = (i / 18) * 2 * Math.PI;
    const r = size * (1 + 0.16 * Math.sin(3 * a + angle * 5) + 0.09 * Math.sin(5 * a + out));
    return [x + Math.cos(a) * r, 0.015, z + Math.sin(a) * r];
  };
  for (let i = 0; i < 18; i++) {
    shapes.triangle([x, 0.015, z], edge(i), edge(i + 1), PIZZA.sauce);
  }
}

/** The pizza stone, the table's cloth, and its leg down to the lawn. */
export function tableShape(snow: boolean): BufferGeometry {
  const shapes = new Shapes();
  const all = 2 * Math.PI;
  // Dark, so the gap left by the slice reads as a drop, not as more floor.
  const stone = "#6d625c";
  shapes.band(0, all, [0, STONE.top], [STONE.radius - 0.3, STONE.top], stone);
  shapes.band(0, all, [STONE.radius - 0.3, STONE.top], [STONE.radius, STONE.top - 0.3], stone);
  shapes.band(0, all, [STONE.radius, STONE.top - 0.3], [STONE.radius, STONE.bottom], stone);

  const cloth = snow ? "#e6eef4" : "#b9d4e4";
  const trim = snow ? "#b9cddd" : "#7fa9c6";
  const { radius, top } = TABLE;
  shapes.band(0, all, [0, top], [radius - 2.6, top], cloth);
  shapes.band(0, all, [radius - 2.6, top], [radius - 1.4, top], trim);
  shapes.band(0, all, [radius - 1.4, top], [radius, top], cloth);
  shapes.band(0, all, [radius, top], [radius + 0.8, top - 2.6], cloth);
  shapes.band(0, all, [radius + 0.8, top - 2.6], [radius + 0.9, top - 3.2], trim);
  const wood = "#8a5a30";
  shapes.band(0, all, [3, top - 0.5], [3, LAWN + 0.8], wood);
  shapes.band(0, all, [3, LAWN + 0.8], [8, LAWN], wood);
  return shapes.build();
}
