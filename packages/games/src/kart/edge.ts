import { Color, DoubleSide } from "three";
import { PALETTE } from "@couch/theme";
import { toyMaterial } from "../look.ts";
import { landGrid } from "./ground.ts";
import type { P3, WorldMesh } from "./mesh.ts";
import { Tris } from "./mesh.ts";
import type { Air } from "./shader.ts";
import { RIM, shade } from "./shader.ts";

const BOTTOM = -16; // m, where the sides of the board end
const TURN = 6; // steps of a rounded corner

/** The rim's profile: m out from the ground, m above it (or null at the bottom), then its colour. */
const PROFILE: ReadonlyArray<readonly [out: number, up: number | null, color: string]> = [
  [0, -1, PALETTE.timber], // inner face
  [0, 3, PALETTE.cream], // bevel
  [1.4, 4.4, PALETTE.cream], // top
  [6.6, 4.4, PALETTE.cream], // bevel
  [8, 3, PALETTE.bark], // outer side
  [8, null, PALETTE.bark],
];

/**
 * The edge of the world: a chunky wooden tray round the ground, so the race reads as a playset
 * standing in the sky. One mesh, only drawn.
 */
export function buildEdge(air: Air): WorldMesh {
  const { geometry } = landGrid();
  const { widthSegments: nx, heightSegments: ny } = geometry.parameters;
  const pos = geometry.getAttribute("position");
  const colors = PROFILE.map(([, , c]) => new Color(c));

  /** The ground's outline: the vertices of one side, and the way out from it. */
  const sides: Array<{ at: Array<number>; out: number }> = [
    { at: Array.from({ length: nx + 1 }, (_, i) => i), out: -Math.PI / 2 },
    { at: Array.from({ length: ny + 1 }, (_, i) => i * (nx + 1) + nx), out: 0 },
    { at: Array.from({ length: nx + 1 }, (_, i) => ny * (nx + 1) + nx - i), out: Math.PI / 2 },
    { at: Array.from({ length: ny + 1 }, (_, i) => (ny - i) * (nx + 1)), out: Math.PI },
  ];

  /** Cross-sections of the rim, all the way round. */
  const sections: Array<Array<P3>> = [];
  const section = (vertex: number, angle: number) => {
    const [x, y, z] = [pos.getX(vertex), pos.getY(vertex), pos.getZ(vertex)];
    sections.push(
      PROFILE.map(([out, up]) => [
        x + Math.cos(angle) * out,
        up === null ? BOTTOM : y + up,
        z + Math.sin(angle) * out,
      ]),
    );
  };
  for (const { at, out } of sides) {
    // Turn in from the side before, round the corner they share.
    for (let i = 0; i < TURN; i++) {
      section(at[0], out - (Math.PI / 2) * (1 - i / TURN));
    }
    at.forEach((v) => section(v, out));
  }

  const t = new Tris();
  sections.forEach((a, i) => {
    const b = sections[(i + 1) % sections.length];
    for (let k = 0; k + 1 < PROFILE.length; k++) {
      t.quad(a[k], b[k], b[k + 1], a[k + 1], colors[k]);
    }
  });
  const material = toyMaterial({ vertexColors: true, side: DoubleSide });
  return t.mesh(shade(material, air, "edge", { light: RIM }));
}
