import { BufferGeometry, Float32BufferAttribute, Mesh } from "three";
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

  mesh<M extends WorldMaterial>(material: M): Mesh<BufferGeometry, M> {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    if (this.lanes.length > 0) {
      geo.setAttribute("lane", new Float32BufferAttribute(this.lanes, 2));
    }
    geo.computeVertexNormals();
    const mesh = new Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}
