// Shapes built in code: the pizza, its stand and the kitchen round them.
import { BufferGeometry, Color, Float32BufferAttribute } from "three";

export type Point = readonly [x: number, y: number, z: number];
/** A corner of a shape turned round the middle: how far out and how high. */
export type Rim = readonly [r: number, y: number];

/** Collects coloured triangles; its material draws both sides, so their winding does not matter. */
export class Shapes {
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

export const at = ([r, y]: Rim, angle: number): Point => [
  Math.cos(angle) * r,
  y,
  Math.sin(angle) * r,
];
