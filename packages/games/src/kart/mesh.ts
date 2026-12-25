import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from "three";
import type {
  Color,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
} from "three";
import { roadHeight } from "./terrain.ts";
import { offset } from "./track.ts";

export type WorldMaterial =
  | MeshStandardMaterial
  | MeshLambertMaterial
  | MeshBasicMaterial
  | ShaderMaterial;
export type WorldMesh = Mesh<BufferGeometry, WorldMaterial>;

/** Layers that say whose shadow is drawn when: once for the race, or in every frame. */
export const SHADOW = { still: 2, moving: 3 };

export type P3 = [number, number, number];
/** The two surface coordinates (m) a surface shader draws with; what they mean is up to it. */
export type Lane = readonly [number, number];

/** Pulled toward the camera so the ground below never shows through from afar. */
export const OVER_GROUND = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -4,
};

/** Three-space point `lateral` m right of the centre line at `along`, `y` m above the road. */
export function side(along: number, lateral: number, y: number): P3 {
  const { pos } = offset(along, lateral);
  return [pos.x, roadHeight(along) + y, pos.y];
}

/** Vertex-coloured triangles collected for one mesh. */
export class Tris {
  readonly positions: Array<number> = [];
  readonly colors: Array<number> = [];
  readonly lanes: Array<number> = [];

  tri(a: P3, b: P3, c: P3, col: Color, lanes: ReadonlyArray<Lane> = []): void {
    this.positions.push(...a, ...b, ...c);
    for (let v = 0; v < 3; v++) {
      this.colors.push(col.r, col.g, col.b);
    }
    this.lanes.push(...lanes.flat());
  }

  /** Quad a-b-c-d, with a lane per corner for a surface shader. */
  quad(a: P3, b: P3, c: P3, d: P3, col: Color, lanes?: readonly [Lane, Lane, Lane, Lane]): void {
    this.tri(a, b, c, col, lanes && [lanes[0], lanes[1], lanes[2]]);
    this.tri(a, c, d, col, lanes && [lanes[0], lanes[2], lanes[3]]);
  }

  mesh<M extends WorldMaterial>(material: M, cast = false): Mesh<BufferGeometry, M> {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    if (this.lanes.length > 0) {
      geo.setAttribute("lane", new Float32BufferAttribute(this.lanes, 2));
    }
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    mesh.layers.enable(SHADOW.still);
    return mesh;
  }

  /** An upright box: its middle (x, z), `long` along `heading` and `wide` across, `low` to `high`. */
  box(
    x: number,
    z: number,
    long: number,
    wide: number,
    low: number,
    high: number,
    col: Color,
    heading = 0,
  ): void {
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const corner = (a: number, b: number, y: number): P3 => [
      x + (c * a * long) / 2 - (s * b * wide) / 2,
      y,
      z + (s * a * long) / 2 + (c * b * wide) / 2,
    ];
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    ring.forEach(([a, b], i) => {
      const [d, e] = ring[(i + 1) % 4];
      this.quad(corner(a, b, low), corner(a, b, high), corner(d, e, high), corner(d, e, low), col);
    });
    this.quad(
      corner(-1, -1, high),
      corner(-1, 1, high),
      corner(1, 1, high),
      corner(1, -1, high),
      col,
    );
  }
}

/** Where one copy of a thing stands: Three (x, y, z), facing rule heading `heading`, nose up `pitch`. */
export function stand(x: number, y: number, z: number, heading = 0, scale = 1, pitch = 0): Matrix4 {
  // Forward is local +x, so heading h is a rotation of −h about y.
  const turn = new Quaternion().setFromEuler(new Euler(0, -heading, pitch, "YZX"));
  return new Matrix4().compose(new Vector3(x, y, z), turn, new Vector3(scale, scale, scale));
}

/** m along a side of the squares that copies are sorted into. */
const CELL = 70;

/**
 * Copies of one shape, casting their shadows with the still world's. One draw call for each square
 * of the yard that has any, so that a view leaves out the squares it does not see. With `sight`, a
 * square further than that many m away is left out too (see `nearOnly`).
 */
export function copies<M extends WorldMaterial>(
  geometry: BufferGeometry,
  material: M,
  at: ReadonlyArray<Matrix4>,
  cast = true,
  sight = Infinity,
): Array<InstancedMesh<BufferGeometry, M>> {
  const cells = new Map<string, Array<Matrix4>>();
  for (const m of at) {
    const key = `${Math.floor(m.elements[12] / CELL)} ${Math.floor(m.elements[14] / CELL)}`;
    cells.set(key, [...(cells.get(key) ?? []), m]);
  }
  return [...cells.values()].map((cell) => {
    const mesh = new InstancedMesh(geometry, material, cell.length);
    cell.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    mesh.layers.enable(SHADOW.still);
    mesh.computeBoundingSphere();
    mesh.userData.sight = sight;
    return mesh;
  });
}

/** Shows only the copies that can be made out from `eye`; all of them for null. */
export function nearOnly(meshes: ReadonlyArray<InstancedMesh>, eye: Vector3 | null): void {
  for (const mesh of meshes) {
    const { center, radius } = mesh.boundingSphere!;
    mesh.visible = !eye || eye.distanceTo(center) - radius < mesh.userData.sight;
  }
}
