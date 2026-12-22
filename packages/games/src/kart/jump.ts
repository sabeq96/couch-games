import { Color, DoubleSide } from "three";
import { PALETTE } from "@couch/theme";
import type { Lane, P3, WorldMesh } from "./mesh.ts";
import { OVER_GROUND, SHADOW, Tris, side } from "./mesh.ts";
import { PIT_DEPTH, RAMP, rampHeight } from "./pose.ts";
import type { Surfaces } from "./surface.ts";
import { groundHeight } from "./terrain.ts";
import { FENCE, GORGE, JUMPS, offset } from "./track.ts";

const RIM = 3; // m of ground patched around the gorge, covering the ground cut there
const RAMP_WIDTH = FENCE.offset - 0.2; // m either side of the centre line
const WALL_STEP = 2; // m of cliff per quad

const DECK = new Color(PALETTE.timber);
const PANEL = new Color(PALETTE.bark);

/** Ground point at a track-relative place, `y` m above the terrain. */
function onGround(along: number, lateral: number, y: number): P3 {
  const { pos } = offset(along, lateral);
  return [pos.x, groundHeight(pos.x, pos.y) + y, pos.y];
}

/**
 * The jump: a curved ramp to the lip, and beyond it a gorge that cuts through the land on both
 * sides of the road, with cliffs, a glowing or flowing floor and the ground patched up to its edge.
 */
export function buildJumps(
  paint: (x: number, y: number, lateral: number, out: Color) => Color,
  rock: Color,
  surfaces: Surfaces,
): Array<WorldMesh> {
  const rim = new Tris();
  const deck = new Tris();
  const panels = new Tris();
  const cliffs = new Tris();
  const floor = new Tris();

  /** Ground over [a0, a1] × [l0, l1] in 1 m cells, coloured like the terrain. */
  const patch = (a0: number, a1: number, l0: number, l1: number) => {
    for (let a = a0; a < a1; a++) {
      for (let l = l0; l < l1; l++) {
        const [na, nl] = [Math.min(a + 1, a1), Math.min(l + 1, l1)];
        const p = onGround(a, l, 0.02);
        const lanes: [Lane, Lane, Lane, Lane] = [
          [Math.abs(l), 0],
          [Math.abs(l), 0],
          [Math.abs(nl), 0],
          [Math.abs(nl), 0],
        ];
        const color = paint(p[0], p[2], l, new Color());
        const [q, r, s] = [onGround(na, l, 0.02), onGround(na, nl, 0.02), onGround(a, nl, 0.02)];
        rim.quad(p, q, r, s, color, lanes);
      }
    }
  };
  /** Cliff from the ground down to the floor between two (along, lateral) corners. */
  const cliff = (a0: number, l0: number, a1: number, l1: number) => {
    const length = Math.hypot(a1 - a0, l1 - l0);
    const n = Math.ceil(length / WALL_STEP);
    for (let i = 0; i < n; i++) {
      const [s, t] = [i / n, (i + 1) / n];
      const [as, ls] = [a0 + (a1 - a0) * s, l0 + (l1 - l0) * s];
      const [at, lt] = [a0 + (a1 - a0) * t, l0 + (l1 - l0) * t];
      cliffs.quad(
        onGround(as, ls, 0.02),
        onGround(at, lt, 0.02),
        side(at, lt, -PIT_DEPTH),
        side(as, ls, -PIT_DEPTH),
        rock,
        [
          [s * length, 0],
          [t * length, 0],
          [t * length, PIT_DEPTH],
          [s * length, PIT_DEPTH],
        ],
      );
    }
  };

  const W = GORGE.half;
  for (const j of JUMPS) {
    const [a0, a1] = [j.along, j.along + j.gap];
    patch(a0 - RIM, a0, -W - RIM, W + RIM);
    patch(a1, a1 + RIM, -W - RIM, W + RIM);
    patch(a0, a1, -W - RIM, -W);
    patch(a0, a1, W, W + RIM);
    cliff(a0, -W, a0, W);
    cliff(a1, -W, a1, W);
    cliff(a0, -W, a1, -W);
    cliff(a0, W, a1, W);
    const y = -PIT_DEPTH;
    floor.quad(side(a0, -W, y), side(a0, W, y), side(a1, W, y), side(a1, -W, y), rock);

    const w = RAMP_WIDTH;
    const from = a0 - RAMP.length;
    for (let m = 0; m < RAMP.length; m++) {
      const [h0, h1] = [rampHeight(from + m) + 0.03, rampHeight(from + m + 1) + 0.03];
      const corners = [
        side(from + m, -w, h0),
        side(from + m, w, h0),
        side(from + m + 1, w, h1),
        side(from + m + 1, -w, h1),
      ] as const;
      deck.quad(...corners, DECK, [
        [-w, m],
        [w, m],
        [w, m + 1],
        [-w, m + 1],
      ]);
      for (const l of [-w, w]) {
        panels.quad(
          side(from + m, l, h0),
          side(from + m + 1, l, h1),
          side(from + m + 1, l, 0),
          side(from + m, l, 0),
          PANEL,
          [
            [m, 0],
            [m + 1, 0],
            [m + 1, h1],
            [m, h0],
          ],
        );
      }
    }
    const h = RAMP.height + 0.03;
    panels.quad(side(a0, -w, h), side(a0, w, h), side(a0, w, 0), side(a0, -w, 0), PANEL, [
      [0, 0],
      [2 * w, 0],
      [2 * w, h],
      [0, h],
    ]);
  }

  const ramp = deck.mesh(surfaces.ramp());
  ramp.castShadow = true;
  ramp.layers.enable(SHADOW.still);
  return [
    ramp,
    panels.mesh(surfaces.panel()),
    rim.mesh(surfaces.ground({ side: DoubleSide, ...OVER_GROUND })),
    cliffs.mesh(surfaces.cliff()),
    floor.mesh(surfaces.floor()),
  ];
}
