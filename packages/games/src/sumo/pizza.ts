// The shapes under the fight: the pizza in two pieces and the stand it sits on.
import type { BufferGeometry } from "three";
import { RADIUS, SLICE } from "./floor.ts";
import { COUNTER, PLATE, THICK } from "./counter.ts";
import { Shapes, at } from "../home/shapes.ts";
import type { Point, Rim } from "../home/shapes.ts";

/** Where the cheese ends and the crust begins. */
const CHEESE = 14;
/** How low the crust reaches on the outside. */
const BRINK = -0.75;
/** The crust from the cheese outward and down: it rolls off, with no lip to hold anyone in. */
const CRUST: ReadonlyArray<Rim> = [
  [CHEESE, 0],
  [14.45, 0.02],
  [14.8, -0.14],
  [RADIUS + 0.05, -0.38],
  [RADIUS, BRINK],
];
/** The layers seen on a cut side or from the front, from the top down. */
const LAYERS = [
  { to: BRINK, color: "#f2dc9c" },
  { to: -1, color: "#c0533a" },
  { to: -THICK, color: "#d9a86a" },
];
const PIZZA = { cheese: "#f6e3ab", sauce: "#cf6a48", crust: "#c48445", brink: "#8a5326" };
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
export function pizzaPiece(slice: boolean): BufferGeometry {
  const from = slice ? -SLICE : SLICE;
  const to = slice ? SLICE : 2 * Math.PI - SLICE;
  const shapes = new Shapes();
  shapes.band(from, to, [0, 0], [CHEESE, 0], PIZZA.cheese);
  for (let i = 0; i + 1 < CRUST.length; i++) {
    shapes.band(from, to, CRUST[i], CRUST[i + 1], i < 2 ? PIZZA.crust : PIZZA.brink);
  }
  let top = BRINK;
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

/** The metal stand under the pizza: a narrow plate, a stem and a foot on the counter. */
export function standShape(): BufferGeometry {
  const shapes = new Shapes();
  const all = 2 * Math.PI;
  // Dark, so that nobody takes it for floor when the slice is gone.
  const [steel, shade] = ["#2b2f3b", "#1d202a"];
  const { radius, top } = PLATE;
  shapes.band(0, all, [0, top], [radius, top], steel);
  shapes.band(0, all, [radius, top], [radius - 0.3, top - 0.5], shade);
  shapes.band(0, all, [radius - 0.3, top - 0.5], [1, top - 1.2], steel);
  shapes.band(0, all, [1, top - 1.2], [1, COUNTER + 1], shade);
  shapes.band(0, all, [1, COUNTER + 1], [6, COUNTER + 0.3], steel);
  shapes.band(0, all, [6, COUNTER + 0.3], [6.2, COUNTER], shade);
  return shapes.build();
}
